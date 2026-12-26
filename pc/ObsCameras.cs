using System.Diagnostics;
using System.Text.Json.Nodes;
using Microsoft.Win32;

namespace S1xDeck;

/// The cameras in OBS. Each one is a source of its own and stays open, so a change is immediate: in the scene on air, and in a scene of its own for Discord.
static partial class Obs
{
    /// The virtual camera shows this scene: nothing but one camera, whatever is on air.
    const string ForDiscord = "s1xdeck Discord";

    record Camera(string Source, string Kind, string Device);
    /// One camera in one scene.
    record Shot(string Scene, int Id, bool On, int Index, Camera Cam) { public string Key => $"{Scene}/{Id}"; }

    /// Something worth telling, once.
    public static string? News;
    static List<Camera> cameras = [];
    // The setting that holds the device: Windows, Linux. Tests have no camera and take colors.
    static readonly bool colors = Environment.GetEnvironmentVariable("S1XDECK_CAMERAS")?.Contains('=') == true;
    static readonly Dictionary<string, string> cameraKinds = colors
        ? new() { ["color_source"] = "color" } : new() { ["dshow_input"] = "video_device_id", ["v4l2_input"] = "device_id" };
    // Asking OBS for this list makes Windows search all cameras, so not at every refresh.
    static Dictionary<string, string>? plugged;
    static readonly SemaphoreSlim busy = new(1);
    static string lastCamera = "";

    public static void LookForCameras() { plugged = null; changed.Release(); }

    /// Every camera, once: those Windows knows, then what only OBS sees. also: what OBS calls it, buttons from before have that.
    public static List<(string Id, string Name, string Also)> AllCameras()
    {
        var obs = plugged ?? [];
        var mine = Cameras.All.Select(c => (c.Id, c.Name, Also: Cameras.InObs(c.Id, obs) ?? "")).ToList();
        return [.. mine, .. obs.Where(o => mine.All(m => m.Also != o.Key)).Select(o => (o.Key, o.Value, o.Key))];
    }
    static string? Known(Camera? c) => c == null ? null : AllCameras().Find(a => a.Id == c.Device || a.Also == c.Device) is { Id: { } id } ? id : c.Device;

    /// Asking OBS for this list makes Windows search all cameras.
    static async Task<Dictionary<string, string>?> Plugged(Camera from) => colors ? Cameras.All.ToDictionary(c => c.Id, c => c.Name) : (await Try("GetInputPropertiesListPropertyItems", new() { ["inputName"] = from.Source, ["propertyName"] = cameraKinds[from.Kind] }))?["propertyItems"]?.AsArray()
        .Where(p => p!["itemValue"] is JsonValue v && v.TryGetValue<string>(out var id) && id != "" && !((string)p["itemName"]!).StartsWith("OBS Virtual"))
        .DistinctBy(p => (string)p!["itemValue"]!).ToDictionary(p => (string)p!["itemValue"]!, p => (string)p!["itemName"]!);

    static JsonObject Opens(Camera c) => new() { [cameraKinds[c.Kind]] = colors ? long.Parse(c.Device) : c.Device };

    static async Task<string> OnAir() => (string)(await Request("GetSceneList"))!["currentProgramSceneName"]!;

    static async Task<List<Shot>> In(string scene)
    {
        var shots = new List<Shot>();
        async Task Look(string from, string request)
        {
            foreach (var i in (await Request(request, new() { ["sceneName"] = from }))!["sceneItems"]!.AsArray())
                if (cameras.Find(c => c.Source == (string?)i!["sourceName"]) is { } cam) shots.Add(new(from, (int)i!["sceneItemId"]!, (bool)i["sceneItemEnabled"]!, (int?)i["sceneItemIndex"] ?? 0, cam));
                else if ((bool?)i!["isGroup"] == true) await Look((string)i["sourceName"]!, "GetGroupSceneItemList");
        }
        await Look(scene, "GetSceneItemList");
        return shots;
    }

    static Task Enable(Shot s, bool on) => Request("SetSceneItemEnabled", new() { ["sceneName"] = s.Scene, ["sceneItemId"] = s.Id, ["sceneItemEnabled"] = on });
    static async Task Only(List<Shot> all, Shot one)
    {
        await Enable(one, true); // first, or there is a black moment
        foreach (var s in all) if (s.On && s.Key != one.Key) await Enable(s, false);
        lastCamera = one.Cam.Device;
    }

    static string Next(Camera? now)
    {
        var all = AllCameras().ConvertAll(c => c.Id);
        if (all.Count == 0) throw new Exception("Windows findet gerade keine Kamera.");
        if (all.Count == 1 && now != null) throw new Exception("Windows findet nur eine Kamera.");
        return all[(all.IndexOf(Known(now) ?? "") + 1) % all.Count];
    }

    /// The source for this camera, as Windows or OBS calls it. Made if there is none, with the filters of the one before, such as a cut out background.
    static async Task<Camera> SourceOf(string id, Camera? like)
    {
        if (cameras.Count > 0) plugged ??= await Plugged(cameras[0]);
        string? Device() => cameras.Any(c => c.Device == id) ? id : Cameras.InObs(id, plugged ?? []);
        if (Device() is { } there && cameras.Find(c => c.Device == there) is { } mine) return mine;
        var kinds = (await Request("GetInputKindList"))!["inputKinds"]!.AsArray().Select(k => (string)k!).ToList();
        // OBS lists a newer kind of the same source as "…_v2".
        string? Newest(string k) => kinds.LastOrDefault(o => o == k || o.StartsWith(k + "_v"));
        var kind = cameraKinds.Keys.FirstOrDefault(k => Newest(k) != null) ?? throw new Exception("Dieses OBS kann keine Kameras.");
        var taken = (await Request("GetInputList"))!["inputs"]!.AsArray().Select(i => (string)i!["inputName"]!).ToHashSet();
        string name = "Kamera: " + (AllCameras().Find(c => c.Id == id).Name ?? id), free = name;
        for (var i = 2; taken.Contains(free); i++) free = $"{name} ({i})";
        await Room();
        await Request("CreateInput", new() { ["sceneName"] = ForDiscord, ["inputName"] = free, ["inputKind"] = Newest(kind), ["inputSettings"] = new JsonObject(), ["sceneItemEnabled"] = false });
        var made = new Camera(free, kind, "");
        try
        {
            plugged = await Plugged(made);
            made = made with { Device = Device() ?? throw new Exception("OBS findet diese Kamera nicht. Vielleicht benutzt sie gerade ein anderes Programm, oder sie ist nicht eingesteckt.") };
            await Request("SetInputSettings", new() { ["inputName"] = free, ["inputSettings"] = Opens(made) });
        }
        catch { await Try("RemoveInput", new() { ["inputName"] = free }); plugged = null; throw; }
        foreach (var f in like == null ? [] : (await Try("GetSourceFilterList", new() { ["sourceName"] = like.Source }))?["filters"]?.AsArray() ?? [])
            await Try("CreateSourceFilter", new() { ["sourceName"] = free, ["filterName"] = (string?)f!["filterName"], ["filterKind"] = (string?)f["filterKind"], ["filterSettings"] = f["filterSettings"]?.DeepClone() });
        cameras = [.. cameras, made];
        return made;
    }

    // ---------- places in the picture ----------

    static readonly string[] placed = ["positionX", "positionY", "rotation", "scaleX", "scaleY", "alignment", "boundsType", "boundsAlignment", "boundsWidth", "boundsHeight", "cropLeft", "cropRight", "cropTop", "cropBottom"];

    static async Task<JsonObject> Where(string scene, int item) => (await Request("GetSceneItemTransform", new() { ["sceneName"] = scene, ["sceneItemId"] = item }))!["sceneItemTransform"]!.AsObject();
    static Task Move(string scene, int item, JsonNode to)
    {
        var t = new JsonObject(placed.Where(k => to[k] != null && !(k is "boundsWidth" or "boundsHeight" && (double)to[k]! < 1)).Select(k => new KeyValuePair<string, JsonNode?>(k, to[k]!.DeepClone())));
        return Request("SetSceneItemTransform", new() { ["sceneName"] = scene, ["sceneItemId"] = item, ["sceneItemTransform"] = t });
    }

    /// Into this part of the picture, given in pixels. fill: cuts off what does not fit, else everything stays visible.
    static JsonObject Box(double x, double y, double width, double height, bool fill, JsonNode source)
    {
        var (w, h) = ((double?)source["sourceWidth"] ?? 0, (double?)source["sourceHeight"] ?? 0);
        var cut = fill && w > 0 && h > 0;
        var side = cut ? (int)Math.Max(0, (w - h * width / height) / 2) : 0;
        var top = cut ? (int)Math.Max(0, (h - w * height / width) / 2) : 0;
        return new()
        {
            ["positionX"] = x, ["positionY"] = y, ["rotation"] = 0, ["alignment"] = 1 | 4 /* its upper left corner */, ["boundsType"] = "OBS_BOUNDS_SCALE_INNER", ["boundsAlignment"] = 0,
            ["boundsWidth"] = width, ["boundsHeight"] = height, ["cropLeft"] = side, ["cropRight"] = side, ["cropTop"] = top, ["cropBottom"] = top,
        };
    }

    static async Task<(double Width, double Height)> Canvas() { var v = (await Request("GetVideoSettings"))!; return ((double)v["baseWidth"]!, (double)v["baseHeight"]!); }

    /// This camera as an item of the scene. New ones take the place of the one before, else the lower right corner.
    static async Task<Shot> Put(string scene, List<Shot> shots, Camera cam, Shot? like)
    {
        if (shots.Find(s => s.Cam.Source == cam.Source && s.Scene == scene) is { } there) return there;
        var id = (int)(await Request("CreateSceneItem", new() { ["sceneName"] = scene, ["sourceName"] = cam.Source, ["sceneItemEnabled"] = false }))!["sceneItemId"]!;
        var (width, height) = await Canvas();
        var to = new JsonObject
        {
            ["positionX"] = width * .98, ["positionY"] = height * .965, ["alignment"] = 2 | 8 /* its lower right corner */,
            ["boundsType"] = "OBS_BOUNDS_SCALE_INNER", ["boundsAlignment"] = 2 | 8, ["boundsWidth"] = width * .3, ["boundsHeight"] = height * .3,
        };
        // shortcut: a camera inside a group has its place in that group, so the new one goes to the corner. Copy the group's place if anyone groups cameras.
        if (like != null && like.Scene == scene)
        {
            var t = Big(like)?["was"] ?? await Where(scene, like.Id);
            var (w, h) = ((double?)t["boundsWidth"] ?? 0, (double?)t["boundsHeight"] ?? 0);
            if ((string?)t["boundsType"] == "OBS_BOUNDS_NONE" || w < 1 || h < 1) (w, h) = ((double?)t["width"] ?? 0, (double?)t["height"] ?? 0);
            if (w >= 1 && h >= 1)
                to = new() { ["positionX"] = (double)t["positionX"]!, ["positionY"] = (double)t["positionY"]!, ["rotation"] = (double?)t["rotation"] ?? 0, ["alignment"] = (int?)t["alignment"] ?? 5, ["boundsType"] = "OBS_BOUNDS_SCALE_INNER", ["boundsAlignment"] = 0, ["boundsWidth"] = w, ["boundsHeight"] = h };
            await Try("SetSceneItemIndex", new() { ["sceneName"] = scene, ["sceneItemId"] = id, ["sceneItemIndex"] = like.Index + 1 });
        }
        await Move(scene, id, to);
        return new(scene, id, false, 0, cam);
    }

    // ---------- in the stream ----------

    // Cameras that are big right now, with the place they go back to. Stored, or closing s1xdeck would leave them big.
    // { how, was: place of the camera, hide: it was not to be seen, item + itemWas: what made room beside it }
    static JsonObject? Big(Shot s) => Store.Cur.Big?[s.Key]?.AsObject();
    static void Remember(Shot s, JsonObject? big) => Store.Set(c =>
    {
        var all = c.Big?.DeepClone().AsObject() ?? [];
        all.Remove(s.Key);
        if (big != null) all[s.Key] = big;
        return c with { Big = all };
    });

    static async Task Back(Shot s)
    {
        if (Big(s) is not { } b) return;
        if ((bool?)b["hide"] == true) await Enable(s, false);
        await Move(s.Scene, s.Id, b["was"]!);
        if ((int?)b["item"] is { } other && await Try("GetSceneItemTransform", new() { ["sceneName"] = s.Scene, ["sceneItemId"] = other }) != null) await Move(s.Scene, other, b["itemWas"]!);
        Remember(s, null);
    }

    /// how: "" as it is, "small", "full", "reaction" (big beside the picture), "off". The same again goes back to small. id: a camera, "next", "now".
    public static async Task Show(string id, string how)
    {
        if (!ready) throw new Exception("Die Kamera wechselt über OBS, und OBS läuft gerade nicht. Starte OBS und wähl sie noch einmal.");
        await busy.WaitAsync();
        try
        {
            var scene = await OnAir();
            var shots = await In(scene);
            var now = shots.Find(s => s.On);
            var big = now == null ? null : Big(now);
            if (how == "off") { if (now != null) { lastCamera = now.Cam.Device; await Back(now); await Enable(now, false); } return; }
            var last = cameras.Find(c => c.Device == lastCamera) ?? shots.FirstOrDefault()?.Cam;
            if (id is "" or "now") id = now?.Cam.Device ?? last?.Device ?? Next(null);
            else if (id == "next") id = Next(now?.Cam ?? last);
            // Someone who is on the scene "Pause" does not want to be seen by surprise.
            if (how is "" or "small" && shots.Count == 0 && items.Any(i => i.Value.Any(x => x.Root != ForDiscord) && cameras.Any(c => c.Source == i.Key)))
                throw new Exception($"In der Szene „{scene}“ ist keine Kamera. Nimm „Fullcam“, oder wechsle zuerst zu einer Szene mit Kamera.");
            var cam = await SourceOf(id, now?.Cam ?? last);
            var same = now?.Cam.Source == cam.Source;
            if (same && big != null && (how == "small" || how == (string?)big["how"])) { await Back(now!); return; }
            if (how == "") how = (string?)big?["how"] ?? "small"; // another camera, at the same size
            var hide = now == null && how != "small" || (bool?)big?["hide"] == true;
            if (big != null) await Back(now!);
            var shot = await Put(scene, shots, cam, now ?? shots.FirstOrDefault());
            if (how != "small") await Enlarge(shot, how, hide);
            await Only(shots, shot);
            if (shots.Count == 0 && how == "small") News = "Die Kamera liegt jetzt in deiner OBS-Szene unten rechts. Dort kannst du sie verschieben und größer ziehen.";
        }
        finally { busy.Release(); changed.Release(); }
    }

    static async Task Enlarge(Shot s, string how, bool hide)
    {
        var was = await Where(s.Scene, s.Id);
        var (width, height) = await Canvas();
        var b = new JsonObject { ["how"] = how, ["was"] = was.DeepClone(), ["hide"] = hide };
        if (how == "full") { Remember(s, b); await Move(s.Scene, s.Id, Box(0, 0, width, height, true, was)); return; }
        // Reaction: what is watched on the left, the camera beside it from top to bottom.
        const double part = .66;
        JsonNode? most = null; double size = 0; var item = 0;
        foreach (var i in (await Request("GetSceneItemList", new() { ["sceneName"] = s.Scene }))!["sceneItems"]!.AsArray())
        {
            if ((bool?)i!["sceneItemEnabled"] != true || cameras.Any(c => c.Source == (string?)i["sourceName"]) || ((string?)i["sourceName"])?.StartsWith("s1xdeck ") == true) continue;
            var t = await Where(s.Scene, (int)i["sceneItemId"]!);
            if ((double)t["width"]! * (double)t["height"]! is var area && area > size) (most, size, item) = (t, area, (int)i["sceneItemId"]!);
        }
        if (most != null) (b["item"], b["itemWas"]) = (item, most.DeepClone());
        Remember(s, b);
        if (most != null) await Move(s.Scene, item, Box(0, 0, width * part, height, false, most));
        await Move(s.Scene, s.Id, Box(width * part, 0, width * (1 - part), height, true, was));
    }

    // ---------- in Discord ----------

    /// Discord lets nobody choose its camera. So it gets the virtual camera of OBS once, and the change happens behind it.
    public static async Task ToDiscord(string id)
    {
        await Running();
        await busy.WaitAsync();
        try
        {
            var first = !await Aimed(); // before anything changes and OBS writes its file
            await Room();
            var now = (await In(ForDiscord)).Find(s => s.On);
            if (id is "" or "next") id = Next(now?.Cam);
            var cam = await SourceOf(id, cameras.FirstOrDefault());
            if (first) await Aim();
            var shots = await In(ForDiscord);
            var shot = await Put(ForDiscord, shots, cam, null);
            var (width, height) = await Canvas();
            var at = await Where(ForDiscord, shot.Id);
            await Move(ForDiscord, shot.Id, Box(0, 0, width, height, false, at));
            await Only(shots, shot);
            if (!await Active("GetVirtualCamStatus"))
                try { await Request("StartVirtualCam"); }
                catch (Exception e) when (ready) { throw new Exception("Die virtuelle Kamera von OBS startet nicht. Installiere OBS noch einmal drüber, dabei bleibt alles erhalten.", e); }
            if (first) News = "Fast fertig: Wähl jetzt in Discord einmal unter Einstellungen → Sprache & Video die Kamera „OBS Virtual Camera“. Ab dann wechselt dieser Knopf.";
            else if (!await Picture(shot)) News = $"OBS bekommt kein Bild von „{AllCameras().Find(c => c.Id == Known(cam)).Name}“. Meist hält sie ein anderes Programm fest, oft Discord selbst: Wähl dort „OBS Virtual Camera“ und drück noch einmal.";
        }
        finally { busy.Release(); changed.Release(); }
    }

    /// A camera that another program holds gives no picture. Asked again, it opens as soon as it is free.
    static async Task<bool> Picture(Shot s)
    {
        for (var i = 0; i < 16; i++)
        {
            if (((double?)(await Where(s.Scene, s.Id))["sourceWidth"] ?? 0) > 0) return true;
            if (i == 7) await Request("SetInputSettings", new() { ["inputName"] = s.Cam.Source, ["inputSettings"] = Opens(s.Cam) });
            await Task.Delay(250);
        }
        return false;
    }

    static async Task Room()
    {
        if (!(await Request("GetSceneList"))!["scenes"]!.AsArray().Any(s => (string?)s!["sceneName"] == ForDiscord)) await Request("CreateScene", new() { ["sceneName"] = ForDiscord });
    }

    static bool ObsOpen => Process.GetProcessesByName("obs64").Length > 0;

    /// Starts OBS if it is closed, small beside the clock.
    static async Task Running()
    {
        if (ready) return;
        if (!ObsOpen)
        {
            var folder = Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\OBS Studio", "", null) as string ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "obs-studio");
            var exe = Path.Combine(folder, @"bin\64bit\obs64.exe");
            if (!File.Exists(exe)) throw new Exception("Die Kamera in Discord wechselt über OBS, und OBS ist hier nicht installiert (kostenlos auf obsproject.com).");
            if (File.Exists(settings) && JsonNode.Parse(await File.ReadAllTextAsync(settings)) is { } conf && (bool?)conf["server_enabled"] != true)
            {
                conf["server_enabled"] = true;
                await File.WriteAllTextAsync(settings, conf.ToJsonString());
            }
            Process.Start(new ProcessStartInfo(exe, "--minimize-to-tray") { WorkingDirectory = Path.GetDirectoryName(exe) })?.Dispose();
        }
        for (var i = 0; i < 100 && !ready; i++) await Task.Delay(300);
        if (!ready) throw new Exception(hint == "" ? "OBS antwortet nicht." : hint);
    }

    // What the virtual camera shows stands only in the file of the scene collection. OBS reads it when it loads the collection.
    static readonly string collections = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"obs-studio\basic\scenes");

    /// OBS replaces the file whenever something changes, so for a moment it is not there or cannot be read.
    static async Task<(string Path, JsonNode All)?> FileOf(string collection)
    {
        for (var i = 0; i < 10; i++, await Task.Delay(100))
            foreach (var f in Directory.Exists(collections) ? Directory.GetFiles(collections, "*.json") : [])
                try
                {
                    using var text = new StreamReader(new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)); // must not keep OBS from writing
                    if (JsonNode.Parse(await text.ReadToEndAsync()) is { } all && (string?)all["name"] == collection) return (f, all);
                }
                catch (Exception e) when (e is IOException or UnauthorizedAccessException or System.Text.Json.JsonException) { }
        return null;
    }

    static async Task<bool> Aimed() => (await FileOf((string)(await Request("GetSceneCollectionList"))!["currentSceneCollectionName"]!))?.All["virtual-camera"] is { } v && (int?)(v["type2"] ?? v["type"]) == 1 && (string?)v["scene"] == ForDiscord;

    /// Points the virtual camera at our scene: leaves the collection for a moment, changes its file, comes back.
    static async Task Aim()
    {
        if (await Active("GetStreamStatus") || await Active("GetRecordStatus")) throw new Exception("Das wird beim ersten Mal kurz eingerichtet, und das geht nicht, während du live bist oder aufnimmst. Drück den Knopf danach noch einmal, ab dann klappt es auch live.");
        var list = (await Request("GetSceneCollectionList"))!;
        var now = (string)list["currentSceneCollectionName"]!;
        const string other = "s1xdeck (kurz)";
        var spare = list["sceneCollections"]!.AsArray().Select(c => (string)c!).FirstOrDefault(c => c != now);
        if (await Active("GetVirtualCamStatus")) { await Request("StopVirtualCam"); await Task.Delay(500); }
        try
        {
            if (spare == null) await Request("CreateSceneCollection", new() { ["sceneCollectionName"] = other }, 20);
            else await Request("SetCurrentSceneCollection", new() { ["sceneCollectionName"] = spare }, 20);
            var (file, all) = await FileOf(now) ?? throw new Exception("Die Szenen von OBS sind nicht zu finden.");
            File.Copy(file, file + ".vor-s1xdeck", overwrite: true);
            all["virtual-camera"] = new JsonObject { ["type2"] = 1, ["type"] = 1, ["scene"] = ForDiscord }; // type: OBS before version 30
            await File.WriteAllTextAsync(file + ".neu", all.ToJsonString());
            File.Move(file + ".neu", file, overwrite: true);
        }
        finally { await Request("SetCurrentSceneCollection", new() { ["sceneCollectionName"] = now }, 20); }
        if (spare == null || spare == other) try { if (await FileOf(other) is { } left) File.Delete(left.Path); } catch (IOException) { }
        await Task.Delay(300);
    }
}
