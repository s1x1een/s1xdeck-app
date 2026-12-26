using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;

namespace S1xDeck;

/// Client for obs-websocket v5 (built into OBS since version 28).
static partial class Obs
{
    /// Scene: where it lies, a scene or a group. Root: the scene around that.
    record Item(string Scene, int Id, bool On, string Root);

    static readonly string settings = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
        @"obs-studio\plugin_config\obs-websocket\config.json");

    static readonly ConcurrentDictionary<string, TaskCompletionSource<JsonNode?>> waiting = new();
    static readonly SemaphoreSlim sending = new(1), changed = new(0);
    static ClientWebSocket? ws;
    static volatile bool setup, ready; // ready: connected and let in
    static string hint = "";
    static volatile TaskCompletionSource<bool> started = new();
    static Dictionary<string, List<Item>> items = [];
    // Where a source was visible before we hid it, so "on" does not reveal it in other scenes.
    static readonly Dictionary<string, List<Item>> hidden = [];

    public static object State { get; private set; } = new { connected = false, hint = "Suche OBS …" };
    public static event Action? Changed;
    public static Dictionary<string, int> Levels { get; private set; } = [];
    static DateTime? liveSince, recordSince;
    public static int? RecordSeconds => recordSince is { } t ? (int)(DateTime.UtcNow - t).TotalSeconds : null;
    /// Percent of the pictures that never reached the platform, because the internet was too slow. Null: not live.
    public static double? Lost { get; private set; }
    public static int? LiveSeconds => liveSince is { } t ? (int)(DateTime.UtcNow - t).TotalSeconds : null;

    /// For Warn: when OBS disappeared while live, whether pictures are being lost right now, whether it is connecting again, and whether all microphones are muted in OBS.
    public static DateTime? Vanished { get; private set; }
    public static bool Losing { get; private set; }
    public static bool Reconnecting { get; private set; }
    public static bool MicsOff { get; private set; }
    public static bool Ready => ready;
    static (double Skipped, double Total)? sent;

    public static async Task Loop()
    {
        while (true)
        {
            try { hint = await Session(); }
            catch (Exception e) { hint = e is WebSocketException or IOException ? "OBS läuft gerade nicht." : e.Message; }
            // Closed on purpose, OBS says so first. Gone in the middle of a stream is something one has to know.
            if (liveSince != null) Vanished = DateTime.UtcNow;
            (ws, ready) = (null, false);
            foreach (var w in waiting.Values) w.TrySetException(new Exception("OBS ist nicht verbunden."));
            waiting.Clear();
            (liveSince, recordSince, Lost, Losing, Reconnecting, MicsOff, sent) = (null, null, null, false, false, false, null);
            Levels = [];
            Publish(new { connected = false, hint, setup = hint == enable });
            await Task.Delay(3000);
            if (Vanished < DateTime.UtcNow.AddMinutes(-2)) Vanished = null; // whoever has not seen it by now does not need it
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
        var identify = new JsonObject { ["rpcVersion"] = 1, ["eventSubscriptions"] = 4 | 8 | 16 | 32 | 64 | 128 | 1024 }; // scenes, inputs, transitions, filters, outputs, scene items, studio mode
        if (hello["authentication"] is { } auth)
            identify["authentication"] = Sha(Sha((string?)conf["server_password"] + (string?)auth["salt"]) + (string?)auth["challenge"]);
        await Send(socket, new JsonObject { ["op"] = 1, ["d"] = identify });
        if (await Read(socket) is not { } ok || (int?)ok["op"] != 2) return "OBS lehnt das WebSocket-Passwort ab. OBS neu starten.";
        (ready, filters, Vanished) = (true, null, null);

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
                    if (((string?)d["eventType"] ?? "") is var what && (what.Contains("Filter") || what is "InputCreated" or "InputRemoved" or "InputNameChanged" or "SceneCreated" or "SceneRemoved" or "SceneNameChanged" or "CurrentSceneCollectionChanged")) filters = null;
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
            {
                // Before 1.5 the address held the key of the deck.
                if ((string?)(await Try("GetInputSettings", new() { ["inputName"] = name }))?["inputSettings"]?["url"] is { } url && url.StartsWith($"http://127.0.0.1:{Server.Port}/") && url.Contains("?t="))
                    await Request("SetInputSettings", new() { ["inputName"] = name, ["inputSettings"] = new JsonObject { ["url"] = url.Split('?')[0] } });
                await Try("PressInputPropertiesButton", new() { ["inputName"] = name, ["propertyName"] = "refreshnocache" });
            }
        }
        catch (Exception e) { Store.Log("OBS: " + e.Message); }
        while (!stop.IsCancellationRequested)
        {
            try
            {
                if (!await changed.WaitAsync(liveSince == null ? -1 : 4000, stop)) { Stream(await Try("GetStreamStatus")); continue; }
                await Task.Delay(40, stop); // one refresh for a burst of events
                while (changed.Wait(0)) { }
                await Refresh();
            }
            catch (OperationCanceledException) { }
            catch (Exception e) { Store.Log("OBS: " + e.Message); }
        }
    }

    /// Filters of every scene and source: name → on. Read anew only when one changed, because it takes a question for each.
    static Dictionary<string, Dictionary<string, bool>>? filters;
    static async Task<Dictionary<string, Dictionary<string, bool>>> Filters(IEnumerable<string> sources)
    {
        var all = new Dictionary<string, Dictionary<string, bool>>();
        foreach (var s in sources)
            if ((await Try("GetSourceFilterList", new() { ["sourceName"] = s }))?["filters"] is JsonArray { Count: > 0 } list) all[s] = list.DistinctBy(f => (string)f!["filterName"]!).ToDictionary(f => (string)f!["filterName"]!, f => (bool?)f!["filterEnabled"] ?? true);
        return all;
    }

    static string? lastScene;
    static async Task Refresh()
    {
        var list = (await Request("GetSceneList"))!;
        var scenes = list["scenes"]!.AsArray().Select(s => (string)s!["sceneName"]!).Reverse().ToList();
        var found = new Dictionary<string, List<Item>>();
        async Task Collect(string scene, string request, string root)
        {
            foreach (var i in (await Request(request, new() { ["sceneName"] = scene }))!["sceneItems"]!.AsArray())
            {
                var name = (string)i!["sourceName"]!;
                if (!found.TryGetValue(name, out var all)) found[name] = all = [];
                all.Add(new(scene, (int)i["sceneItemId"]!, (bool)i["sceneItemEnabled"]!, root));
                if ((bool?)i["isGroup"] == true && all.Count == 1) await Collect(name, "GetGroupSceneItemList", root);
            }
        }
        foreach (var s in scenes) await Collect(s, "GetSceneItemList", s);
        scenes.Remove(ForDiscord);

        var audio = new Dictionary<string, bool>();
        var mics = new List<string>();
        var levels = new Dictionary<string, int>();
        var cams = new List<Camera>();
        var inputs = new List<string>();
        foreach (var i in (await Request("GetInputList"))!["inputs"]!.AsArray())
        {
            var name = (string)i!["inputName"]!;
            inputs.Add(name);
            var kind = (string?)i["unversionedInputKind"] ?? "";
            if (cameraKinds.TryGetValue(kind, out var setting))
                cams.Add(new(name, kind, (await Try("GetInputSettings", new() { ["inputName"] = name }))?["inputSettings"]?[setting]?.ToString() ?? ""));
            // Inputs without audio answer with an error.
            if (await Try("GetInputMute", new() { ["inputName"] = name }) is not { } m) continue;
            audio[name] = !(bool)m["inputMuted"]!;
            if (kind is "wasapi_input_capture" or "pulse_input_capture" or "asio_input_capture") mics.Add(name);
            if (await Try("GetInputVolume", new() { ["inputName"] = name }) is { } v) levels["obs:" + name] = Percent((double)v["inputVolumeDb"]!);
        }
        MicsOff = mics.Count > 0 && mics.All(n => !audio[n]);
        Levels = levels;
        cameras = cams;
        if (cams.Count == 0) plugged = null;
        else plugged ??= await Plugged(cams[0]);
        Stream(await Try("GetStreamStatus"));
        var record = await Try("GetRecordStatus");
        recordSince = Since(record);
        items = found;
        var onAir = (string?)list["currentProgramSceneName"];
        if (onAir != null && onAir != lastScene) { if (lastScene != null) Auto.Happened("scene", 1, onAir); lastScene = onAir; }
        Camera? shown = null, discord = null;
        string? how = null;
        foreach (var c in cams)
            foreach (var i in found.GetValueOrDefault(c.Source, []).Where(i => i.On))
                if (i.Root == ForDiscord) discord ??= c;
                else if (i.Root == onAir && shown == null) (shown, how) = (c, (string?)Big(new(i.Scene, i.Id, true, 0, c))?["how"] ?? "small");
        filters ??= await Filters(scenes.Concat(inputs));
        var ways = await Try("GetSceneTransitionList");
        Publish(new
        {
            connected = true, filters, studio = (bool?)(await Try("GetStudioModeEnabled"))?["studioModeEnabled"] ?? false,
            transition = (string?)ways?["currentSceneTransitionName"], transitions = (ways?["transitions"] as JsonArray ?? []).Select(t => (string?)t!["transitionName"]),
            scene = onAir,
            scenes,
            source = found.Where(f => f.Value.Any(i => i.Root != ForDiscord)).ToDictionary(f => f.Key, f => f.Value.Any(i => i.On && i.Root != ForDiscord)),
            cam = Known(shown), view = how ?? "off", dcamdev = Known(discord), hasCam = cams.Count > 0, camSources = cams.Select(c => c.Source),
            mute = audio,
            stream = liveSince != null,
            record = recordSince != null,
            vcam = await Active("GetVirtualCamStatus"),
        });
    }

    static DateTime? Since(JsonNode? output) => (bool?)output?["outputActive"] == true ? DateTime.UtcNow - TimeSpan.FromMilliseconds((double?)output["outputDuration"] ?? 0) : null;
    static void Stream(JsonNode? s)
    {
        var before = liveSince;
        liveSince = Since(s);
        if ((before == null) != (liveSince == null) && s != null) Auto.Happened(liveSince != null ? "live" : "offline", 1, "");
        Reconnecting = liveSince != null && (bool?)s!["outputReconnecting"] == true;
        // Not over the whole stream but since the last look, about four seconds ago.
        (double Skipped, double Total)? now = liveSince == null ? null : ((double?)s!["outputSkippedFrames"] ?? 0, (double?)s["outputTotalFrames"] ?? 0);
        if (now is { } n && sent is { } b && n.Total - b.Total >= 30) { Losing = (n.Skipped - b.Skipped) / (n.Total - b.Total) > .05; sent = now; }
        else if (now == null || sent == null || now.Value.Total < sent.Value.Total) (sent, Losing) = (now, false);
        Lost = liveSince == null ? null : 100 * ((double?)s!["outputSkippedFrames"] ?? 0) / Math.Max(1, (double?)s["outputTotalFrames"] ?? 0);
    }

    static async Task<bool> Active(string request) => (bool?)(await Try(request))?["outputActive"] == true;

    /// mode: "on", "off" or "toggle". "on" for mute means audible.
    public static async Task Run(string type, string name, string mode)
    {
        switch (type)
        {
            case "scene" when mode == "preview":
                if ((bool?)(await Request("GetStudioModeEnabled"))?["studioModeEnabled"] != true) await Request("SetStudioModeEnabled", new() { ["studioModeEnabled"] = true });
                await Request("SetCurrentPreviewScene", new() { ["sceneName"] = name });
                break;
            case "transition": await Request("SetCurrentSceneTransition", new() { ["transitionName"] = name }); break;
            case "studio" when mode == "swap": await Request("TriggerStudioModeTransition"); break;
            case "studio":
                var studio = (bool?)(await Request("GetStudioModeEnabled"))?["studioModeEnabled"] == true;
                await Request("SetStudioModeEnabled", new() { ["studioModeEnabled"] = mode == "toggle" ? !studio : mode == "on" });
                break;
            // name: "source\nfilter", because both may hold any other sign
            case "filter":
                var (source, filter) = name.Split('\n') is [var s, var f] ? (s, f) : throw new Exception("Wähl im Knopf zuerst einen Filter aus.");
                var has = (bool?)(await Request("GetSourceFilter", new() { ["sourceName"] = source, ["filterName"] = filter }))?["filterEnabled"] == true;
                await Request("SetSourceFilterEnabled", new() { ["sourceName"] = source, ["filterName"] = filter, ["filterEnabled"] = mode == "toggle" ? !has : mode == "on" });
                break;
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
                if (all.Any(i => i.Root != ForDiscord)) all = all.FindAll(i => i.Root != ForDiscord); // Discord has its own buttons
                var on = mode == "toggle" ? !all.Any(i => i.On) : mode == "on";
                if (!on && all.Any(i => i.On)) hidden[name] = all.FindAll(i => i.On);
                var targets = on && hidden.Remove(name, out var before)
                    ? all.FindAll(i => before.Any(b => b.Scene == i.Scene && b.Id == i.Id)) : all;
                foreach (var i in targets.Count > 0 ? targets : all)
                    await Request("SetSceneItemEnabled", new() { ["sceneName"] = i.Scene, ["sceneItemId"] = i.Id, ["sceneItemEnabled"] = on });
                break;
            case "cam" when name == "toggle": // everywhere, like any other source
                var one = cameras.Find(c => items.GetValueOrDefault(c.Source, []).Any(i => i.On && i.Root != ForDiscord)) ?? cameras.Find(c => c.Device == lastCamera) ?? cameras.FirstOrDefault()
                    ?? throw new Exception("In OBS ist noch keine Kamera. Tippe kurz auf den Knopf und wähl eine aus.");
                lastCamera = one.Device;
                await Run("source", one.Source, "toggle");
                break;
            case "cam": await Show(name, ""); break;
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

    static async Task<JsonNode?> Request(string type, JsonObject? data = null, int seconds = 5)
    {
        var socket = ws ?? throw new Exception("OBS ist nicht verbunden.");
        var id = Guid.NewGuid().ToString();
        var answer = waiting[id] = new(TaskCreationOptions.RunContinuationsAsynchronously);
        try
        {
            await Send(socket, new JsonObject { ["op"] = 6, ["d"] = new JsonObject { ["requestType"] = type, ["requestId"] = id, ["requestData"] = data } });
            return await answer.Task.WaitAsync(TimeSpan.FromSeconds(seconds));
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
