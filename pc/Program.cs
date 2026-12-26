using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text.Json.Nodes;
using Microsoft.Win32;
using NAudio.CoreAudioApi;

namespace S1xDeck;

static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        if (args is ["--usb-setup", var index]) Environment.Exit(Net.Apply(index.Split(',').Select(int.Parse)));
        Application.SetColorMode(SystemColorMode.Dark); // menus and title bars fit the rest
        if (args is ["--uninstall", ..]) { Setup.Uninstall(quiet: args.Contains("--quiet")); return; }
        if (args is ["--install", var lang]) { Setup.Install(lang); return; } // without a window, for tests and administrators
        if (args.Length == 0 && !Setup.Installed) { Setup.Ask(); return; }
        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Store.Load();
        var elevated = args.Contains("--admin");
        using var single = Single(wait: elevated || args.Contains("--restarted")) ?? (StopOlder() ? Single(wait: true) : null);
        if (single == null) { Server.TellRunning(); OpenWindow(); return; }
        if (Store.Cur.Admin && !elevated && !Environment.IsPrivilegedProcess && Elevate("--admin " + string.Join(' ', args)) != null) return;

        if (args.Contains("--driver") && Pc.DriverMissing) Pc.InstallDriver();

        _ = window.Handle;
        try { Task.Run(Server.Start).GetAwaiter().GetResult(); }
        catch (IOException e)
        {
            Store.Log(e.ToString());
            MessageBox.Show(Text($"Port {Server.Port} ist schon belegt. Schließe das andere Programm und starte s1xdeck neu.", $"Port {Server.Port} is already in use. Close the other program and start s1xdeck again."), "s1xdeck");
            return;
        }

        if (Autostart) Autostart = true; // the exe may have moved since

        var menu = RightClick.Menu();
        using var tray = new NotifyIcon
        {
            Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!), Text = "s1xdeck", ContextMenuStrip = menu, Visible = true,
        };
        tray.DoubleClick += (_, _) => OpenWindow();
        if (!args.Contains("--tray")) OpenWindow();
        _ = new Hotkeys();
        _ = new Taskbar(menu);
        _ = new Lyrics();
        _ = new ScreenBar();
        _ = new UpdateWindow();
        _ = GiveBackMemory();
        Application.Run();
        tray.Visible = false;
        Cable.Stop();
        // Everything is saved by now. An ordinary end waits for connections, drivers and browser windows, sometimes forever.
        Process.GetCurrentProcess().Kill();
    }

    public static string Text(string german, string english) => Store.Cur?.Lang == "en" ? english : german;

    static readonly Control window = new(); // never shown, brings work onto the thread that owns the windows
    public static Task<T> OnWindow<T>(Func<Task<T>> work)
    {
        var done = new TaskCompletionSource<T>(TaskCreationOptions.RunContinuationsAsynchronously);
        window.BeginInvoke(async () =>
        {
            try { done.SetResult(await work()); }
            catch (OperationCanceledException) { done.SetCanceled(); }
            catch (Exception e) { done.SetException(e); }
        });
        return done.Task;
    }

    /// Starting up fills memory that is hardly used again, and so does every look around later. Windows may have it back for games.
    static async Task GiveBackMemory()
    {
        for (var pause = TimeSpan.FromSeconds(20); ; pause = TimeSpan.FromMinutes(10))
        {
            await Task.Delay(pause).ConfigureAwait(false);
            GC.Collect(2, GCCollectionMode.Aggressive, true, true);
            using var me = Process.GetCurrentProcess();
            K32EmptyWorkingSet(me.Handle);
        }
    }
    [DllImport("kernel32.dll")] static extern bool K32EmptyWorkingSet(nint process);

    /// A newer exe takes over from the one still running in the tray.
    static bool StopOlder()
    {
        foreach (var p in Process.GetProcesses())
            if (p.Id != Environment.ProcessId && p.ProcessName.StartsWith("s1xdeck", StringComparison.OrdinalIgnoreCase))
                try
                {
                    if (Version.Parse(p.MainModule!.FileVersionInfo.FileVersion!) >= typeof(Program).Assembly.GetName().Version) continue;
                    p.Kill();
                    return p.WaitForExit(5000);
                }
                catch (Win32Exception) // it runs as admin
                {
                    MessageBox.Show(Text("Das alte s1xdeck läuft noch. Beende es zuerst: unten rechts neben der Uhr Rechtsklick auf das Symbol → Beenden. Dann starte dieses hier noch einmal.",
                        "The old s1xdeck is still running. Close it first: right-click its icon next to the clock → Quit. Then start this one again."), "s1xdeck");
                }
        return false;
    }

    static Mutex? Single(bool wait)
    {
        try
        {
            var m = new Mutex(false, "s1xdeck");
            try { if (m.WaitOne(wait ? 10000 : 0)) return m; }
            catch (AbandonedMutexException) { return m; }
            return null;
        }
        catch (UnauthorizedAccessException) { return null; } // already running as admin
    }

    const string run = @"Software\Microsoft\Windows\CurrentVersion\Run";
    public static bool Autostart
    {
        get { using var k = Registry.CurrentUser.OpenSubKey(run); return k?.GetValue("s1xdeck") != null; }
        set
        {
            using var k = Registry.CurrentUser.CreateSubKey(run);
            if (value) k.SetValue("s1xdeck", $"\"{Environment.ProcessPath}\" --tray"); else k.DeleteValue("s1xdeck", false);
        }
    }

    /// page: only this one, in a window of its own, Its own address too, because Edge remembers place and size per address.
    /// to: where the main window goes, a page or a part of the settings. A window that is already open comes to the front, no second one.
    public static void OpenWindow(string? page = null, string? to = null)
    {
        if (page == null) Server.Goto(to ?? "home");
        if (ToFront(page)) return;
        var url = $"http://127.0.0.1:{Server.Port}/{(page == null ? "" : "p/" + Uri.EscapeDataString(page))}?t={Store.Cur.Token}{(to == null ? "" : "#" + to)}";
        // Edge is part of Windows and shows the page as a plain app window.
        try { Process.Start(new ProcessStartInfo("msedge", $"--app={url} --window-size={(page == null ? "1180,860" : "520,820")}") { UseShellExecute = true }); }
        catch (Win32Exception) { Browse(url); }
    }
    static bool ToFront(string? page)
    {
        var name = page == null ? "" : Server.PageTitle(page);
        var title = name == "" ? "s1xdeck" : name + " – s1xdeck";
        nint found = 0;
        EnumWindows((w, _) =>
        {
            var text = new System.Text.StringBuilder(300);
            _ = GetWindowText(w, text, text.Capacity);
            // As a tab in a browser its name comes first: "s1xdeck - Microsoft Edge".
            if (!IsWindowVisible(w) || text.ToString() is var t && t != title && !t.StartsWith(title + " - ") && !t.StartsWith(title + " und ") && !t.StartsWith(title + " and ")) return true;
            var kind = new System.Text.StringBuilder(100);
            _ = GetClassName(w, kind, kind.Capacity);
            if (!kind.ToString().StartsWith("Chrome_WidgetWin") && !kind.ToString().StartsWith("Mozilla")) return true;
            found = w;
            return false;
        }, 0);
        if (found == 0) return false;
        if (IsIconic(found)) ShowWindow(found, 9);
        SetForegroundWindow(found);
        return true;
    }
    delegate bool Each(nint window, nint extra);
    [DllImport("user32.dll")] static extern bool EnumWindows(Each each, nint extra);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(nint window, System.Text.StringBuilder text, int size);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(nint window, System.Text.StringBuilder text, int size);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(nint window);
    [DllImport("user32.dll")] static extern bool IsIconic(nint window);
    [DllImport("user32.dll")] static extern bool ShowWindow(nint window, int how);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(nint window);

    public static void Browse(string url) => Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });

    /// Remembered, so the next start asks Windows for admin rights by itself. Installs the temperature driver on the way.
    public static void RestartAsAdmin()
    {
        Store.Set(c => c with { Admin = true }); // before the new process reads it
        if (Elevate("--admin --driver --tray") != null) { Application.Exit(); return; }
        Store.Set(c => c with { Admin = false });
        throw new Exception("Windows hat die Admin-Rechte nicht erteilt.");
    }

    public static Process? Elevate(string args)
    {
        try { return Process.Start(new ProcessStartInfo(Environment.ProcessPath!, args) { UseShellExecute = true, Verb = "runas" }); }
        catch (Win32Exception) { return null; } // user said no
    }
}

static class Actions
{
    /// pick: what was chosen on the phone, for a button that asks (which scene, which microphone).
    /// way: "twice" for a double tap, "long" for holding it down, "reset" for the watch on it. on: what a button with two states showed when it was pressed, null if nobody saw it.
    public static Task Press(string? id, string pick = "", string way = "", bool? on = null)
    {
        if (id == null || Tile(id) is not { } tile) return Task.CompletedTask;
        if (way == "reset") { Watches.Reset(id); return tile["actions"]!.AsArray().Any(a => (string?)a!["type"] == "panic") ? Panic.Back() : Task.CompletedTask; }
        var list = tile["actions"];
        if (way is "twice" or "long") list = tile[way];
        else if (tile["two"] is JsonObject two)
        {
            var was = on ?? Switched.ContainsKey(id);
            if (was) Switched.TryRemove(id, out _); else Switched[id] = true;
            if (was && two["actions"] is JsonArray { Count: > 0 } other) list = other;
        }
        return All((list as JsonArray ?? []).Select(a => a!), pick, id);
    }

    /// Runs of actions that take a while, such as everything before going live. Pressing the button again stops them.
    sealed class Flow { public readonly CancellationTokenSource Stop = new(); public int Step; public required int Of; }
    static readonly System.Collections.Concurrent.ConcurrentDictionary<string, Flow> flows = new();
    public static object Flows => flows.ToDictionary(f => f.Key, f => $"{f.Value.Step}/{f.Value.Of}");

    static async Task Wait(JsonNode a, CancellationToken stop)
    {
        async Task Until(Func<bool> over, int most, string late) { for (var i = 0; !over(); i++) { if (i >= most * 4) throw new Exception(late); await Task.Delay(250, stop); } }
        switch ((string?)a["mode"])
        {
            case "obs": await Until(() => Obs.Ready, 90, "OBS ist noch nicht bereit."); break;
            case "countdown": await Until(() => Countdown.Left is null or 0, 86400, ""); break;
            case "raid": await Until(() => !Twitch.Raiding, 120, ""); break;
            default: await Task.Delay(TimeSpan.FromSeconds(Math.Clamp((double?)a["seconds"] ?? 1, 0, 600)), stop); break;
        }
    }
    /// Buttons with two states that are on. shortcut: all are off after a restart of s1xdeck.
    public static readonly System.Collections.Concurrent.ConcurrentDictionary<string, bool> Switched = new();

    public static async Task All(IEnumerable<JsonNode> actions, string pick, string id = "")
    {
        var errors = new List<string>();
        var list = actions.ToList();
        static bool Is(JsonNode a, string type) => (string?)a["type"] == type;
        var flow = id != "" && list.Any(a => Is(a, "wait")) && list.Any(a => Is(a, "stream") || Is(a, "wait") && !string.IsNullOrEmpty((string?)a["mode"])) ? new Flow { Of = list.Count } : null;
        if (flow != null && !flows.TryAdd(id, flow)) { if (flows.TryGetValue(id, out var running)) running.Stop.Cancel(); return; }
        // Whom to raid belongs to that action alone, not to a scene beside it.
        var raid = pick.StartsWith("raid:") ? pick[5..] : null;
        // One dead target (OBS closed) must not stop the others (Discord).
        foreach (var a in list)
            try
            {
                if (flow != null) { flow.Step++; Server.BroadcastState(); flow.Stop.Token.ThrowIfCancellationRequested(); }
                if (Is(a, "watch")) Watches.Press(id, (string?)a["mode"] == "down", (double?)a["minutes"] ?? 5);
                else if (Is(a, "wait")) await Wait(a, flow?.Stop.Token ?? default);
                else if (raid == "" && Is(a, "twitch") && (string?)a["mode"] == "raid") { } // "without a raid" was chosen
                else await Run(a, raid == null ? pick : Is(a, "twitch") ? raid : "");
            }
            catch (OperationCanceledException) when (flow?.Stop.IsCancellationRequested == true) { flows.TryRemove(id, out _); throw new Exception("Ablauf abgebrochen."); }
            catch (Exception e) { Store.Log(e.ToString()); errors.Add(e.Message); }
        if (flow != null) flows.TryRemove(id, out _);
        if (errors.Count > 0) throw new Exception(string.Join(" · ", errors.Distinct()));
    }

    /// Someone chose a camera with this button. It is on in OBS now. The rest of the button follows: on in Discord, music paused and so on.
    public static Task Camera(string id) => All((Tile(id)?["actions"]?.AsArray() ?? []).SelectMany(a => (string?)a!["type"] switch
    {
        "cam" or "source" or "view" or "dcamdev" => [],
        "vcam" => [On("vcam")],
        "dcam" => Discord.Ready ? new[] { On("dcam") } : [],
        _ => [a],
    }), "");
    static JsonNode On(string type) => new JsonObject { ["type"] = type, ["mode"] = "on" };

    static JsonNode? Tile(string? id) => Store.Cur.Pages.SelectMany(p => p!["tiles"]!.AsArray()).FirstOrDefault(t => (string?)t!["id"] == id);

    /// Must not happen by a touch in passing.
    public static bool Risky(JsonNode tile) => tile["actions"]!.AsArray().Concat((tile["two"] as JsonObject)?["actions"] as JsonArray ?? []).Any(a => (string?)a!["type"] == "stream" || (string?)a["type"] == "twitch" && (string?)a["mode"] == "raid");

    public static async Task Run(JsonNode a, string pick)
    {
        string Text(string key) => (string?)a[key] is { Length: > 0 } text ? text : key == "name" ? pick : "";
        switch (Text("type"))
        {
            case "key": await Keyboard.Press(Text("keys")); break;
            case "medal":
                await Keyboard.Press(Text("keys"));
                if (Process.GetProcessesByName("Medal").Length == 0) throw new Exception("Medal läuft gerade nicht. Starte es, dann speichert der Knopf den Clip.");
                break;
            case "music": await Song.Control(Text("mode")); break;
            case "lyrics": Lyrics.Switch(Text("mode")); break;
            case "twitch": await Twitch.Run(a, pick); break;
            case "stage": Stage.Do(Text("name"), Text("mode"), (int?)a["row"] ?? 0); break;
            case "timer": Countdown.Set(Text("mode"), (double?)a["minutes"] ?? 5); break;
            case "overlay": Overlays.Load(Text("name")); break;
            case "scene" when Text("name") == "": throw new Exception("Bei diesem Knopf ist noch keine Szene gewählt.");
            case "text": await Keyboard.Type(Text("text")); break;
            case "sound": Sound.Play(Text("file"), (float?)a["volume"] ?? 1); break;
            case "stopsounds": Sound.StopAll(); break;
            case "panic": await Panic.Press(Text("name")); break;
            case "speak": if (Text("mode") == "stop") Speech.Stop(); else if (Text("mode") is "chat" or "events") Speech.Set(new JsonObject { [Text("mode")] = !(Text("mode") == "chat" ? Store.Cur.Speak?.Chat ?? false : Store.Cur.Speak?.Events ?? false) }); else Speech.Say(Text("text"), own: true); break;
            case "wait": await Wait(a, default); break;
            case "page" or "claude": break; // happens on the phone
            case "volume": Mixer.Change(Text("name"), Text("mode")); break;
            case "mic": Mixer.SetMic(Text("mode"), Text("name")); break;
            case "micdev": Mixer.Switch(DataFlow.Capture, Text("name")); await Discord.FollowWindows("input"); break;
            case "outdev": Mixer.Switch(DataFlow.Render, Text("name")); await Discord.FollowWindows("output"); break;
            case "dcamdev": await Obs.ToDiscord(Text("name")); break;
            case "view": await Obs.Show(Text("name"), Text("mode")); break;
            case "pc" when Text("name") == "dark": await Dark.Switch(); break;
            case "pc": Pc.Power(Text("name")); break;
            case "dsound" or "dmute" or "ddeaf" or "dcam" or "dshare" or "dleave": await Discord.Run(Text("type"), Text("name"), Text("mode")); break;
            case "open":
                var target = Text("target").Trim('"', ' ');
                if (target == "") throw new Exception("Bei diesem Knopf fehlt das Programm oder der Link.");
                Process.Start(new ProcessStartInfo(target)
                {
                    UseShellExecute = true,
                    WorkingDirectory = File.Exists(target) ? Path.GetDirectoryName(target) : "",
                });
                break;
            default: await Obs.Run(Text("type"), Text("name"), a["mode"] is { } m ? (string)m! : "toggle"); break;
        }
    }
}
