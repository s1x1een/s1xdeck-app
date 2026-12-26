using System.Diagnostics;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Text;
using LibreHardwareMonitor.Hardware;
using Microsoft.Win32;

namespace S1xDeck;

/// What the PC is doing: load, temperatures, running games, the song in Spotify.
static class Pc
{
    public static Dictionary<string, int?> Stats { get; private set; } = [];
    public static List<string> Games { get; private set; } = [];
    /// Since when the game has been running.
    static (string Name, DateTime Since)? playing;
    public static int? PlaySeconds => playing is { } p ? (int)(DateTime.UtcNow - p.Since).TotalSeconds : null;
    /// Megabits per second.
    public static (double Down, double Up)? Speed { get; private set; }
    static (long Down, long Up, long At)? counted;
    /// "Artist - Title", or null while Spotify is paused or hidden.
    public static string? Song { get; private set; }
    /// Asked anew each time: PawnIo.IsInstalled keeps its first answer, also after the driver was installed.
    public static bool DriverMissing { get { using var k = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\PawnIO"); return k == null; } }
    public static string DriverProblem { get; private set; } = "";

    public static async Task Loop()
    {
        // Opened one by one: a graphics driver that fails must not take the CPU values with it.
        var hw = new[] { new Computer { IsCpuEnabled = true }, new Computer { IsGpuEnabled = true } }.Where(c =>
        {
            try { c.Open(); return true; }
            catch (Exception e) { Store.Log("Sensoren: " + e.Message); return false; }
        }).ToList();
        while (true)
        {
            try { Stats = Read(hw); } catch (Exception e) { Store.Log("Sensoren: " + e.Message); }
            try { Speed = Internet(); } catch (Exception e) { Store.Log("Internet: " + e.Message); }
            try { var before = Games;
            (Games, Song) = LookAtWindows();
            foreach (var started in Games.Except(before)) Auto.Happened("game", 1, started); } catch (Exception e) { Store.Log("Spiele: " + e.Message); }
            try { Mixer.Read(); } catch (Exception e) { Store.Log("Lautstärke: " + e.Message); }
            await Task.Delay(2000);
        }
    }

    static Dictionary<string, int?> Read(List<Computer> hw)
    {
        var all = hw.SelectMany(c => c.Hardware).ToList();
        all.ForEach(h => h.Update());
        var cpu = all.Find(h => h.HardwareType == HardwareType.Cpu);
        // The dedicated card wins over the graphics unit inside the CPU.
        var gpu = all.Where(h => h.HardwareType is HardwareType.GpuNvidia or HardwareType.GpuAmd or HardwareType.GpuIntel)
            .OrderByDescending(h => h.HardwareType == HardwareType.GpuNvidia)
            .ThenByDescending(h => Value(h, SensorType.SmallData, "GPU Memory Total") ?? 0).FirstOrDefault();
        var mem = new Microsoft.VisualBasic.Devices.ComputerInfo();
        return new()
        {
            ["cpu"] = Value(cpu, SensorType.Load, "CPU Total"),
            ["cpuTemp"] = Value(cpu, SensorType.Temperature, "CPU Package", "Core (Tctl/Tdie)", "Core Max", "Core Average"),
            ["gpu"] = Value(gpu, SensorType.Load, "GPU Core", "D3D 3D"),
            ["gpuTemp"] = Value(gpu, SensorType.Temperature, "GPU Core", "GPU Hot Spot"),
            ["ram"] = (int)(100 - 100 * mem.AvailablePhysicalMemory / mem.TotalPhysicalMemory),
        };
    }

    static (double, double)? Internet()
    {
        // Only what leads to the internet. Virtual networks would count everything a second time.
        var all = NetworkInterface.GetAllNetworkInterfaces().Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback && n.GetIPProperties().GatewayAddresses.Count > 0).Select(n => n.GetIPStatistics()).ToList();
        var (now, before) = ((Down: all.Sum(s => s.BytesReceived), Up: all.Sum(s => s.BytesSent), At: Environment.TickCount64), counted);
        counted = now;
        return before is { } b && now.At > b.At ? (Math.Max(0, now.Down - b.Down) * .008 / (now.At - b.At), Math.Max(0, now.Up - b.Up) * .008 / (now.At - b.At)) : null;
    }

    static int? Value(IHardware? h, SensorType type, params string[] names)
    {
        var sensors = h?.Sensors.Where(s => s.SensorType == type && s.Value is > 0 || s.SensorType == SensorType.Load && type == SensorType.Load).ToList();
        return names.Select(n => sensors?.Find(s => s.Name == n)?.Value).FirstOrDefault(v => v != null) is { } v ? (int)Math.Round(v) : null;
    }

    /// Windows shows the CPU temperature only through a driver, which this exe brings along. Needs admin rights.
    public static void InstallDriver()
    {
        // Only admins can write here, so nobody can swap the file before it runs.
        var dir = Directory.CreateDirectory(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "s1xdeck " + Guid.NewGuid()));
        try
        {
            var setup = Path.Combine(dir.FullName, "PawnIO_setup.exe");
            using (var from = System.Reflection.Assembly.Load("driver").GetManifestResourceStream("PawnIO_setup.exe")!)
            using (var to = File.Create(setup)) from.CopyTo(to);
            using var p = Process.Start(setup, "-install -silent");
            p.WaitForExit();
            const int rebootNeeded = 3010;
            if (p.ExitCode == rebootNeeded) DriverProblem = "Der Treiber ist installiert. Starte den PC einmal neu, dann kommt die Temperatur.";
            else if (p.ExitCode != 0) DriverProblem = $"Der Treiber ließ sich nicht installieren (Fehler {p.ExitCode}).";
        }
        catch (Exception e) { DriverProblem = "Der Treiber ließ sich nicht installieren: " + e.Message; }
        if (DriverProblem != "") Store.Log(DriverProblem);
        try { dir.Delete(true); } catch (Exception e) { Store.Log("Treiber: " + e.Message); }
    }

    public static void Power(string what)
    {
        if (what == "lock") LockWorkStation();
        else if (what == "sleep") Application.SetSuspendState(PowerState.Suspend, false, false);
        else if (what is "restart" or "shutdown") Process.Start(new ProcessStartInfo("shutdown", what == "restart" ? "/r /t 3" : "/s /t 3") { CreateNoWindow = true });
    }

    // ---- games ----

    static readonly string[] gameFolders = [@"\steamapps\common\", @"\epic games\", @"\riot games\", @"\xboxgames\", @"\roblox\versions\",
        @"\gog galaxy\games\", @"\gog games\", @"\ubisoft game launcher\games\", @"\ea games\", @"\rockstar games\"];
    static readonly string[] notGames = ["launcher", "robloxstudio", "riotclient", "riot client", "wallpaper_engine", "obs studio", "crashhandler", "crashreport"];

    public static bool IsGame(string path, ISet<string> known) =>
        !notGames.Any(n => path.Contains(n, StringComparison.OrdinalIgnoreCase))
        && (known.Contains(path) || gameFolders.Any(f => path.Contains(f, StringComparison.OrdinalIgnoreCase)));

    /// Steam names the folder after the game, everything else is asked for its product name.
    public static string GameName(string path, string? product)
    {
        const string steam = @"\steamapps\common\";
        var at = path.IndexOf(steam, StringComparison.OrdinalIgnoreCase);
        if (at >= 0) return path[(at + steam.Length)..].Split('\\')[0];
        return string.IsNullOrWhiteSpace(product) ? Path.GetFileNameWithoutExtension(path) : product.Trim();
    }

    static (List<string> Games, string? Song) LookAtWindows()
    {
        // Windows itself keeps this list for the Xbox Game Bar.
        var known = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        using (var games = Registry.CurrentUser.OpenSubKey(@"System\GameConfigStore\Children"))
            foreach (var name in games?.GetSubKeyNames() ?? [])
                using (var game = games!.OpenSubKey(name))
                    if (game?.GetValue("MatchedExeFullPath") is string exe) known.Add(exe);

        var windows = new Dictionary<uint, string>();
        foreach (var (_, pid, title) in Titles()) windows[pid] = title;

        var result = new SortedSet<string>();
        var since = new Dictionary<string, DateTime>();
        string? song = null;
        foreach (var (pid, title) in windows)
        {
            if (ProcessPath(pid) is not { } path) continue;
            if (path.EndsWith(@"\javaw.exe", StringComparison.OrdinalIgnoreCase))
            {
                if (title.StartsWith("Minecraft")) result.Add("Minecraft");
            }
            // Spotify shows the running song as its window title, and only its own name while paused.
            else if (path.EndsWith(@"\Spotify.exe", StringComparison.OrdinalIgnoreCase)) { if (title.Contains(" - ")) song = title; }
            else if (IsGame(path, known))
            {
                var name = GameName(path, FileVersionInfo.GetVersionInfo(path).ProductName);
                result.Add(name);
                // Some games do not tell when they started. Then it counts from when it was first seen.
                try { using var p = Process.GetProcessById((int)pid); since[name] = p.StartTime.ToUniversalTime(); } catch (Exception e) when (e is System.ComponentModel.Win32Exception or ArgumentException or InvalidOperationException) { }
            }
        }
        playing = result.FirstOrDefault() is not { } first ? null : playing?.Name == first ? playing : (first, since.GetValueOrDefault(first, DateTime.UtcNow));
        return ([.. result], song);
    }

    /// The visible windows, front to back.
    static List<(nint Window, uint Process, string Title)> Titles()
    {
        var all = new List<(nint, uint, string)>();
        EnumWindows((w, _) =>
        {
            var title = new StringBuilder(200);
            if (IsWindowVisible(w) && GetWindowTextW(w, title, title.Capacity) > 0)
            {
                GetWindowThreadProcessId(w, out var pid);
                all.Add((w, pid, title.ToString()));
            }
            return true;
        }, 0);
        return all;
    }

    /// Open programs one could share, one entry each. Leaves out what only looks open to Windows: hidden store apps, the desktop, small helper windows.
    public static List<(string Program, string Title, int Process)?> Open() => [.. Titles()
        .Where(w => (GetWindowLongW(w.Window, -20) & 0x80) == 0 && !(DwmGetWindowAttribute(w.Window, 14, out var hidden, 4) == 0 && hidden != 0) && w.Process != Environment.ProcessId)
        .Select(w => (Program: Path.GetFileNameWithoutExtension(ProcessPath(w.Process) ?? ""), w.Title, Process: (int)w.Process))
        .Where(w => w.Program != "" && w.Title != "Program Manager").DistinctBy(w => w.Program).Select(w => ((string, string, int)?)w)];

    static string? ProcessPath(uint pid)
    {
        // Limited access also works for games behind anti-cheat, unlike Process.MainModule.
        var p = OpenProcess(0x1000, false, pid);
        if (p == 0) return null;
        try
        {
            var path = new StringBuilder(1024);
            var size = path.Capacity;
            return QueryFullProcessImageNameW(p, 0, path, ref size) ? path.ToString() : null;
        }
        finally { CloseHandle(p); }
    }

    [DllImport("user32.dll")] static extern bool LockWorkStation();
    delegate bool WindowCallback(nint window, nint arg);
    [DllImport("user32.dll")] static extern bool EnumWindows(WindowCallback callback, nint arg);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(nint window);
    [DllImport("user32.dll")] static extern int GetWindowLongW(nint window, int what);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(nint window, int what, out int value, int size);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(nint window, StringBuilder text, int max);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(nint window, out uint pid);
    [DllImport("kernel32.dll")] static extern nint OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(nint handle);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageNameW(nint process, uint flags, StringBuilder path, ref int size);
}
