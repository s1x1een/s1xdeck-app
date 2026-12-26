using System.Diagnostics;
using System.IO.Compression;
using System.Text.RegularExpressions;

namespace S1xDeck;

/// Android phones on the USB cable, as many as there are ports. They need the developer mode ("USB debugging") and no WLAN or tethering.
/// Google's own tool adb opens a door on each phone that leads to this PC. iPhones have nothing like it, they use their hotspot (see Net).
static class Cable
{
    /// Its own port, or a phone would look like the window on this PC, which may do more.
    public const int Port = Server.Port + 1;
    const string download = "https://dl.google.com/android/repository/platform-tools-latest-windows.zip";
    static readonly string folder = Path.Combine(Store.Dir, "adb");
    static readonly string? test = Environment.GetEnvironmentVariable("S1XDECK_ADB"); // tests bring a fake
    static string Exe => test ?? Path.Combine(folder, "adb.exe");

    record Phone(string Id, string Name, string State); // "ok", "ask" (the phone wants a yes) or "wait"
    static Phone[] phones = [];
    static bool busy;
    static string hint = "";
    static CancellationTokenSource wake = new();
    static Process? watching;

    public static object State => new { on = Store.Cur.Cable, busy, hint, phones = phones.Select(p => new { name = p.Name, state = p.State }) };

    public static async Task Switch(bool on)
    {
        if (busy) return;
        if (on && !File.Exists(Exe))
        {
            busy = true;
            Server.BroadcastState();
            try { await Load(); }
            catch (Exception e) when (e is HttpRequestException or TaskCanceledException or InvalidDataException) { throw new Exception("Das Werkzeug adb ließ sich nicht von Google laden. Bist du online?", e); }
            finally { busy = false; }
        }
        Store.Set(c => c with { Cable = on });
        (hint, phones) = ("", []);
        Stop();
        wake.Cancel();
        Server.BroadcastState();
    }

    static async Task Load()
    {
        using var http = new HttpClient { Timeout = TimeSpan.FromMinutes(5) };
        using var zip = new ZipArchive(new MemoryStream(await http.GetByteArrayAsync(download)));
        Directory.CreateDirectory(folder);
        foreach (var e in zip.Entries.Where(e => e.FullName == "platform-tools/" + e.Name && (e.Name == "adb.exe" || e.Name.EndsWith(".dll")))) e.ExtractToFile(Path.Combine(folder, e.Name), overwrite: true);
        if (!File.Exists(Exe)) throw new InvalidDataException();
    }

    public static async Task Loop()
    {
        while (true)
        {
            if (Store.Cur.Cable && File.Exists(Exe))
            {
                try { await Watch(); } catch (Exception e) { Store.Log("Kabel: " + e.Message); hint = e.Message; }
                phones = [];
                Server.BroadcastState();
            }
            try { await Task.Delay(Store.Cur.Cable ? 3000 : -1, wake.Token); } catch (OperationCanceledException) { wake = new(); }
        }
    }

    /// adb tells by itself when a phone comes or goes: four hex digits with the length, then the list.
    static async Task Watch()
    {
        using var p = watching = Start("track-devices", "-l");
        _ = p.StandardError.ReadToEndAsync();
        var (head, open) = (new char[4], new HashSet<string>());
        while (await p.StandardOutput.ReadBlockAsync(head) == 4)
        {
            var list = new char[Convert.ToInt32(new string(head), 16)];
            await p.StandardOutput.ReadBlockAsync(list);
            phones = [.. new string(list).Split('\n').Select(l => Regex.Match(l, @"^(\S+)\s+(device|unauthorized|\S+)(.*)$")).Where(m => m.Success).Select(m => new Phone(m.Groups[1].Value,
                Regex.Match(m.Groups[3].Value, @"model:(\S+)") is { Success: true } model ? model.Groups[1].Value.Replace('_', ' ') : "Handy", m.Groups[2].Value switch { "device" => "ok", "unauthorized" => "ask", _ => "wait" }))];
            hint = "";
            open.IntersectWith(phones.Where(f => f.State == "ok").Select(f => f.Id));
            foreach (var f in phones.Where(f => f.State == "ok" && open.Add(f.Id)))
            {
                using var door = Start("-s", f.Id, "reverse", $"tcp:{Server.Port}", $"tcp:{Port}");
                var error = await door.StandardError.ReadToEndAsync();
                await door.WaitForExitAsync();
                if (door.ExitCode != 0) { hint = error.Trim(); open.Remove(f.Id); }
            }
            Server.BroadcastState();
        }
    }

    static Process Start(params string[] args) => Process.Start(new ProcessStartInfo(Exe, args) { CreateNoWindow = true, UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true })!;

    /// Only our own look at the phones. The part of adb in the background may belong to other programs too.
    public static void Stop() { try { watching?.Kill(); } catch (InvalidOperationException) { } }

    public static void Remove()
    {
        if (!Directory.Exists(folder)) return;
        try { using var p = Start("kill-server"); p.WaitForExit(5000); } catch (System.ComponentModel.Win32Exception) { }
        Setup.Remove(folder);
    }
}
