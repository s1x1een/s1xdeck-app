using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;

namespace S1xDeck;

/// Client for obs-websocket v5 (built into OBS since version 28).
static class Obs
{
    record Item(string Scene, int Id, bool On);

    static readonly string settings = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
        @"obs-studio\plugin_config\obs-websocket\config.json");

    static readonly ConcurrentDictionary<string, TaskCompletionSource<JsonNode?>> waiting = new();
    static readonly SemaphoreSlim sending = new(1), changed = new(0);
    static ClientWebSocket? ws;
    static volatile bool setup;
    static volatile TaskCompletionSource<bool> started = new();
    static Dictionary<string, List<Item>> items = [];
    record Camera(string Source, string Kind, string Device);
    /// Something worth telling, once.
    public static string? News;
    static List<Camera> cameras = [];
    // The setting that holds the device: Windows, Linux.
    static readonly Dictionary<string, string> cameraKinds = new() { ["dshow_input"] = "video_device_id", ["v4l2_input"] = "device_id" };
    // Asking OBS for this list makes Windows search all cameras, so not at every refresh.
    static Dictionary<string, string>? plugged;
    // Where a source was visible before we hid it, so "on" does not reveal it in other scenes.
    static readonly Dictionary<string, List<Item>> hidden = [];

    public static object State { get; private set; } = new { connected = false, hint = "Suche OBS …" };
    public static event Action? Changed;
    public static Dictionary<string, int> Levels { get; private set; } = [];
    static DateTime? liveSince;
    public static int? LiveSeconds => liveSince is { } t ? (int)(DateTime.UtcNow - t).TotalSeconds : null;

    public static void LookForCameras() { plugged = null; changed.Release(); }

    public static async Task Loop()
    {
        while (true)
        {
            string hint;
            try { hint = await Session(); }
            catch (Exception e) { hint = e is WebSocketException or IOException ? "OBS läuft gerade nicht." : e.Message; }
            ws = null;
            foreach (var w in waiting.Values) w.TrySetException(new Exception("OBS ist nicht verbunden."));
            waiting.Clear();
            liveSince = null;
            Levels = [];
            Publish(new { connected = false, hint, setup = hint == enable });
            await Task.Delay(3000);
        }
    }

    static void Publish(object state) { State = state; Changed?.Invoke(); }

    const string enable = "In OBS ist die Fernsteuerung aus. Lass s1xdeck sie einschalten, oder mach es selbst: Werkzeuge → WebSocket-Servereinstellungen → „WebSocket-Server aktivieren“.";

    /// The user wants us to switch on the remote control in the settings of OBS.
    public static void Setup() => setup = true;

    static async Task<string> Session()
    {
        if (!File.Exists(settings)) return "OBS ab Version 30.2 nicht gefunden. Falls installiert: aktualisieren und einmal starten.";
        var conf = JsonNode.Parse(await File.ReadAllTextAsync(settings))!;
        if ((bool?)conf["server_enabled"] != true)
        {
            if (!setup) return enable;
            // OBS writes this file itself when it closes.
            if (Process.GetProcessesByName("obs64").Length > 0) return "Schließ OBS jetzt einmal ganz. Ich schalte dann die Fernsteuerung ein.";
            conf["server_enabled"] = true;
            await File.WriteAllTextAsync(settings, conf.ToJsonString());
            return "Fertig eingestellt. Starte OBS wieder.";
        }

        using var socket = new ClientWebSocket();
        await socket.ConnectAsync(new Uri($"ws://127.0.0.1:{(int?)conf["server_port"] ?? 4455}"), default);
        ws = socket;

        var hello = (await Read(socket))!["d"]!;
        var identify = new JsonObject { ["rpcVersion"] = 1, ["eventSubscriptions"] = 4 | 8 | 64 | 128 }; // scenes, inputs, outputs, scene items
        if (hello["authentication"] is { } auth)
            identify["authentication"] = Sha(Sha((string?)conf["server_password"] + (string?)auth["salt"]) + (string?)auth["challenge"]);
        await Send(socket, new JsonObject { ["op"] = 1, ["d"] = identify });
        if (await Read(socket) is not { } ok || (int?)ok["op"] != 2) return "OBS lehnt das WebSocket-Passwort ab. OBS neu starten.";

        using var stop = new CancellationTokenSource();
        plugged = null;
        var refresher = RefreshLoop(stop.Token);
        changed.Release();
        try
        {
            while (await Read(socket) is { } msg)
            {
                var d = msg["d"]!;
                if ((int?)msg["op"] == 5)
                {
                    if ((string?)d["eventType"] == "StreamStateChanged" && (string?)d["eventData"]?["outputState"] is { } s && s.EndsWith("ED"))
                        started.TrySetResult(s.EndsWith("_STARTED"));
                    changed.Release();
                }
                else if ((int?)msg["op"] == 7 && waiting.TryRemove((string)d["requestId"]!, out var w))
                {
                    if ((bool)d["requestStatus"]!["result"]!) w.TrySetResult(d["responseData"]);
                    else w.TrySetException(new Exception("OBS: " + ((string?)d["requestStatus"]!["comment"] ?? "abgelehnt")));
                }
            }
        }
        finally { stop.Cancel(); }
        return "OBS wurde geschlossen.";
    }

    static async Task RefreshLoop(CancellationToken stop)
    {
        // Started before s1xdeck, OBS found no overlay and would show nothing until someone loads it again.
        try
        {
            foreach (var name in (await Request("GetInputList", new() { ["inputKind"] = "browser_source" }))!["inputs"]!.AsArray().Select(i => (string)i!["inputName"]!).Where(n => n.StartsWith("s1xdeck ")))
                await Request("PressInputPropertiesButton", new() { ["inputName"] = name, ["propertyName"] = "refreshnocache" });
        }
        catch (Exception e) { Store.Log("OBS: " + e.Message); }
        while (!stop.IsCancellationRequested)
        {
            try
            {
                await changed.WaitAsync(stop);
                await Task.Delay(40, stop); // one refresh for a burst of events
                while (changed.Wait(0)) { }
                await Refresh();
            }
            catch (OperationCanceledException) { }
            catch (Exception e) { Store.Log("OBS: " + e.Message); }
        }
    }

    static async Task Refresh()
    {
        var list = (await Request("GetSceneList"))!;
        var scenes = list["scenes"]!.AsArray().Select(s => (string)s!["sceneName"]!).Reverse().ToList();
        var found = new Dictionary<string, List<Item>>();
        async Task Collect(string scene, string request)
        {
            foreach (var i in (await Request(request, new() { ["sceneName"] = scene }))!["sceneItems"]!.AsArray())
            {
                var name = (string)i!["sourceName"]!;
                if (!found.TryGetValue(name, out var all)) found[name] = all = [];
                all.Add(new(scene, (int)i["sceneItemId"]!, (bool)i["sceneItemEnabled"]!));
                if ((bool?)i["isGroup"] == true && all.Count == 1) await Collect(name, "GetGroupSceneItemList");
            }
        }
        foreach (var s in scenes) await Collect(s, "GetSceneItemList");

        var audio = new Dictionary<string, bool>();
        var levels = new Dictionary<string, int>();
        var cams = new List<Camera>();
        foreach (var i in (await Request("GetInputList"))!["inputs"]!.AsArray())
        {
            var name = (string)i!["inputName"]!;
            var kind = (string?)i["unversionedInputKind"] ?? "";
            if (cameraKinds.TryGetValue(kind, out var setting))
                cams.Add(new(name, kind, (string?)(await Try("GetInputSettings", new() { ["inputName"] = name }))?["inputSettings"]?[setting] ?? ""));
            // Inputs without audio answer with an error.
            if (await Try("GetInputMute", new() { ["inputName"] = name }) is not { } m) continue;
            audio[name] = !(bool)m["inputMuted"]!;
            if (await Try("GetInputVolume", new() { ["inputName"] = name }) is { } v) levels["obs:" + name] = Percent((double)v["inputVolumeDb"]!);
        }
        Levels = levels;
        cameras = cams;
        if (cams.Count == 0) plugged = null;
        else plugged ??= await Plugged(cams[0]);
        var stream = await Try("GetStreamStatus");
        liveSince = (bool?)stream?["outputActive"] == true ? DateTime.UtcNow - TimeSpan.FromMilliseconds((double)stream["outputDuration"]!) : null;
        items = found;
        Publish(new
        {
            connected = true,
            scene = (string?)list["currentProgramSceneName"],
            scenes,
            source = found.ToDictionary(f => f.Key, f => f.Value.Any(i => i.On)),
            cam = Showing()?.Device, cams = (plugged ?? []).Select(p => new { id = p.Key, name = p.Value }), hasCam = cams.Count > 0, camSources = cams.Select(c => c.Source),
            mute = audio,
            stream = liveSince != null,
            record = await Active("GetRecordStatus"),
            vcam = await Active("GetVirtualCamStatus"),
        });
    }

    static async Task<bool> Active(string request) => (bool?)(await Try(request))?["outputActive"] == true;

    /// mode: "on", "off" or "toggle". "on" for mute means audible.
    public static async Task Run(string type, string name, string mode)
    {
        switch (type)
        {
            case "scene":
                await Request("SetCurrentProgramScene", new() { ["sceneName"] = name });
                break;
            case "mute":
                if (mode == "toggle") await Request("ToggleInputMute", new() { ["inputName"] = name });
                else await Request("SetInputMute", new() { ["inputName"] = name, ["inputMuted"] = mode == "off" });
                break;
            case "source":
                if (ws == null) throw new Exception("OBS ist nicht verbunden.");
                if (!items.TryGetValue(name, out var all)) throw new Exception($"„{name}“ gibt es in OBS nicht.");
                var on = mode == "toggle" ? !all.Any(i => i.On) : mode == "on";
                if (!on && all.Any(i => i.On)) hidden[name] = all.FindAll(i => i.On);
                var targets = on && hidden.Remove(name, out var before)
                    ? all.FindAll(i => before.Any(b => b.Scene == i.Scene && b.Id == i.Id)) : all;
                foreach (var i in targets.Count > 0 ? targets : all)
                    await Request("SetSceneItemEnabled", new() { ["sceneName"] = i.Scene, ["sceneItemId"] = i.Id, ["sceneItemEnabled"] = on });
                break;
            case "cam": await SwitchCamera(name); break;
            case "replay":
                if (await Active("GetReplayBufferStatus")) { await Request("SaveReplayBuffer"); break; }
                try { await Request("StartReplayBuffer"); }
                catch (Exception e) when (ws != null) { throw new Exception("In OBS unter Einstellungen → Ausgabe den Replay-Puffer aktivieren.", e); }
                throw new Exception("Der Replay-Puffer war aus und läuft jetzt. Ab dem nächsten Tippen wird gespeichert.");
            case "stream" or "record" or "vcam":
                var what = type switch { "stream" => "Stream", "record" => "Record", _ => "VirtualCam" };
                var running = await Active($"Get{what}Status");
                var start = mode == "toggle" ? !running : mode == "on";
                if (start == running) break; // "Live beenden" also stops a recording, but there may be none
                started = new(TaskCreationOptions.RunContinuationsAsynchronously);
                await Request((start ? "Start" : "Stop") + what);
                if (start && type == "stream") await WentLive();
                break;
            default: throw new Exception("Unbekannte Aktion: " + type);
        }
    }

    /// The camera one can see now, else the first.
    static Camera? Showing() => cameras.Find(c => Visible(c.Source)) ?? cameras.FirstOrDefault();
    static bool Visible(string source) => items.TryGetValue(source, out var all) && all.Any(i => i.On);

    /// Asking OBS for this list makes Windows search all cameras.
    static async Task<Dictionary<string, string>?> Plugged(Camera from) => (await Try("GetInputPropertiesListPropertyItems", new() { ["inputName"] = from.Source, ["propertyName"] = cameraKinds[from.Kind] }))?["propertyItems"]?.AsArray()
        .Where(p => p!["itemValue"] is JsonValue v && v.TryGetValue<string>(out var id) && id != "" && !((string)p["itemName"]!).StartsWith("OBS Virtual"))
        .DistinctBy(p => (string)p!["itemValue"]!).ToDictionary(p => (string)p!["itemValue"]!, p => (string)p!["itemName"]!);

    /// device: that camera, as Windows or OBS calls it, "" for the next one, "toggle" to switch the one in use on or off.
    static async Task SwitchCamera(string device)
    {
        if (ws == null) throw new Exception("Die Kamera wechselt über OBS, und OBS läuft gerade nicht. Starte OBS und wähl sie noch einmal.");
        var now = Showing();
        if (device == "toggle") { await Run("source", (now ?? throw new Exception("In OBS ist noch keine Kamera. Tippe kurz auf den Knopf und wähl eine aus.")).Source, "toggle"); return; }
        var added = now == null;
        if (now == null)
        {
            if (device == "") throw new Exception("In OBS ist noch keine Kamera. Tippe kurz auf den Knopf und wähl eine aus.");
            now = await AddCamera();
        }
        try
        {
            if (added || plugged == null) plugged = await Plugged(now);
            var all = (plugged ?? []).Keys.ToList();
            if (device == "")
            {
                if (all.Count < 2) throw new Exception("OBS findet nur eine Kamera.");
                device = all[(all.IndexOf(now.Device) + 1) % all.Count];
            }
            else device = Cameras.InObs(device, plugged ?? []) ?? throw new Exception("OBS findet diese Kamera nicht. Vielleicht benutzt sie gerade ein anderes Programm, oder sie ist nicht eingesteckt.");
        }
        catch when (added) { await Try("RemoveInput", new() { ["inputName"] = now.Source }); plugged = null; throw; }
        if (device == now.Device) { if (!Visible(now.Source)) await Run("source", now.Source, "on"); return; }
        // A camera only serves one source. If the other has its own, show that one instead.
        if (cameras.Find(c => c.Device == device) is { } other)
        {
            await Run("source", other.Source, "on");
            if (Visible(now.Source)) await Run("source", now.Source, "off");
        }
        else await Request("SetInputSettings", new() { ["inputName"] = now.Source, ["inputSettings"] = new JsonObject { [cameraKinds[now.Kind]] = device } });
        if (added) News = "Die Kamera liegt jetzt in deiner OBS-Szene unten rechts. Dort kannst du sie verschieben und größer ziehen.";
        else if (!Visible(cameras.Find(c => c.Device == device)?.Source ?? now.Source)) await Run("source", now.Source, "on"); // chosen means: this one, now
        changed.Release(); // OBS sends no event for new settings
    }

    /// The first camera of this OBS, small in the lower right corner of the current scene.
    static async Task<Camera> AddCamera()
    {
        const string name = "s1xdeck Kamera";
        var kinds = (await Request("GetInputKindList", new() { ["unversioned"] = true }))!["inputKinds"]!.AsArray().Select(k => (string)k!).ToList();
        var kind = cameraKinds.Keys.FirstOrDefault(kinds.Contains) ?? throw new Exception("Dieses OBS kann keine Kameras.");
        var scene = (string)(await Request("GetSceneList"))!["currentProgramSceneName"]!;
        var item = (int)(await Request("CreateInput", new() { ["sceneName"] = scene, ["inputName"] = name, ["inputKind"] = kind, ["inputSettings"] = new JsonObject(), ["sceneItemEnabled"] = true }))!["sceneItemId"]!;
        var video = await Request("GetVideoSettings");
        var (width, height) = ((double)video!["baseWidth"]!, (double)video["baseHeight"]!);
        await Request("SetSceneItemTransform", new() { ["sceneName"] = scene, ["sceneItemId"] = item, ["sceneItemTransform"] = new JsonObject
        {
            ["positionX"] = width * .98, ["positionY"] = height * .965, ["alignment"] = 2 | 8 /* its lower right corner */,
            ["boundsType"] = "OBS_BOUNDS_SCALE_INNER", ["boundsAlignment"] = 2 | 8, ["boundsWidth"] = width * .3, ["boundsHeight"] = height * .3,
        } });
        return new(name, kind, "");
    }

    /// Puts the chat into the current scene as a browser source, bottom left. Again: it gets the new address and moves nothing.
    /// width and height are the size of the page. x, y and tall say where it goes and how high it gets there, in parts of the picture.
    public static async Task AddOverlay(string name, string url, int width, int height, double x, double y, double tall)
    {
        if (ws == null) throw new Exception("OBS ist nicht verbunden.");
        var scene = (string)(await Request("GetSceneList"))!["currentProgramSceneName"]!;
        var video = await Request("GetVideoSettings");
        var (fullWidth, fullHeight) = ((int)video!["baseWidth"]!, (int)video["baseHeight"]!);
        var settings = new JsonObject { ["url"] = url, ["width"] = width, ["height"] = height };
        if ((await Request("GetInputList"))!["inputs"]!.AsArray().Any(i => (string?)i!["inputName"] == name))
        {
            await Request("SetInputSettings", new() { ["inputName"] = name, ["inputSettings"] = settings });
            if ((await Request("GetSceneItemList", new() { ["sceneName"] = scene }))!["sceneItems"]!.AsArray().Any(i => (string?)i!["sourceName"] == name)) return;
            await Request("CreateSceneItem", new() { ["sceneName"] = scene, ["sourceName"] = name });
            return;
        }
        var made = await Request("CreateInput", new() { ["sceneName"] = scene, ["inputName"] = name, ["inputKind"] = "browser_source", ["inputSettings"] = settings });
        var scale = tall * fullHeight / height;
        await Request("SetSceneItemTransform", new() { ["sceneName"] = scene, ["sceneItemId"] = (int)made!["sceneItemId"]!, ["sceneItemTransform"] = new JsonObject { ["positionX"] = fullWidth * x, ["positionY"] = fullHeight * y, ["scaleX"] = scale, ["scaleY"] = scale } });
    }

    /// OBS says yes at once and fails later, with a message only the PC shows.
    static async Task WentLive()
    {
        bool live;
        try { live = await started.Task.WaitAsync(TimeSpan.FromSeconds(20)); }
        catch (TimeoutException) { live = await Active("GetStreamStatus"); }
        if (!live) throw new Exception("OBS konnte nicht live gehen. Meist fehlt der Kanal: in OBS Einstellungen → Stream → „Konto verbinden“ (oder den Stream-Schlüssel neu eintragen).");
    }

    public static async Task SetLevel(string name, int percent)
    {
        await Request("SetInputVolume", new() { ["inputName"] = name, ["inputVolumeDb"] = Decibel(percent) });
    }

    // The curve of the fader in OBS (OBS_FADER_LOG), so both show the same position.
    static int Percent(double db) => db >= 0 ? 100 : db <= -96 ? 0 : (int)Math.Round(Math.Log(102 / (6 - db)) / Math.Log(17) * 100);
    static double Decibel(int percent) => percent <= 0 ? -100 : percent >= 100 ? 0 : 6 - 102 * Math.Pow(17, -percent / 100.0);

    static async Task<JsonNode?> Try(string type, JsonObject? data = null)
    {
        try { return await Request(type, data); }
        catch (Exception) when (ws != null) { return null; }
    }

    static async Task<JsonNode?> Request(string type, JsonObject? data = null)
    {
        var socket = ws ?? throw new Exception("OBS ist nicht verbunden.");
        var id = Guid.NewGuid().ToString();
        var answer = waiting[id] = new(TaskCreationOptions.RunContinuationsAsynchronously);
        try
        {
            await Send(socket, new JsonObject { ["op"] = 6, ["d"] = new JsonObject { ["requestType"] = type, ["requestId"] = id, ["requestData"] = data } });
            return await answer.Task.WaitAsync(TimeSpan.FromSeconds(5));
        }
        finally { waiting.TryRemove(id, out _); }
    }

    static async Task Send(ClientWebSocket socket, JsonObject msg)
    {
        await sending.WaitAsync();
        try { await socket.SendAsync(Encoding.UTF8.GetBytes(msg.ToJsonString()), WebSocketMessageType.Text, true, default); }
        finally { sending.Release(); }
    }

    static async Task<JsonNode?> Read(ClientWebSocket socket)
    {
        var buffer = new byte[16384];
        using var all = new MemoryStream();
        while (true)
        {
            var part = await socket.ReceiveAsync(buffer, default);
            if (part.MessageType == WebSocketMessageType.Close) return null;
            all.Write(buffer, 0, part.Count);
            if (part.EndOfMessage) return JsonNode.Parse(all.ToArray());
        }
    }

    static string Sha(string s) => Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes(s)));
}
