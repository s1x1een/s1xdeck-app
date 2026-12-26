using System.Text.Json.Nodes;
using System.Runtime.InteropServices;
using System.Text;

namespace S1xDeck;

/// Keys of the PC keyboard that press a button, also several at once. They keep working inside games,
/// and unlike a keyboard hook, listening this way touches no other program. The key still types there as usual.
sealed class Hotkeys : NativeWindow
{
    // A key is its place on the keyboard (scan code), so the number pad is the same with and without NumLock.
    static readonly Dictionary<int, int> down = []; // scan code → virtual key
    static string? waiting; // fires on release, because a longer combination starts the same way
    static TaskCompletionSource<string>? learning;
    static string learned = "";

    public Hotkeys()
    {
        CreateHandle(new CreateParams());
        var keyboards = new Device { Page = 1, Usage = 6, Flags = 0x100 /* also in the background */, Window = Handle };
        if (!RegisterRawInputDevices(ref keyboards, 1, Marshal.SizeOf<Device>())) Store.Log("Tasten: Windows-Fehler " + Marshal.GetLastWin32Error());
    }

    /// Waits for the next keys. All keys that are down together count. Null: nothing came, or Escape.
    public static async Task<(string Keys, string Name)?> Learn()
    {
        learning?.TrySetResult("");
        var mine = learning = new(TaskCreationOptions.RunContinuationsAsynchronously);
        learned = "";
        try
        {
            var keys = await mine.Task.WaitAsync(TimeSpan.FromSeconds(15));
            return keys is "" or "1" ? null : (keys, Name(keys));
        }
        catch (TimeoutException) { return null; }
        finally { if (learning == mine) learning = null; }
    }

    static string Name(string keys) => string.Join(" + ", keys.Split('+').Select(k =>
    {
        var code = int.Parse(k);
        var name = new StringBuilder(64);
        return GetKeyNameText((code & 0xFF) << 16 | (code > 0xFF ? 1 << 24 : 0), name, name.Capacity) > 0 ? name.ToString().Replace("NUM ", "Num ") is var n && n.EndsWith(" (ZEHNERTASTATUR)") ? "Num " + n[..^17] : n : "Taste " + code;
    }));

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == 0xFF && Read(m.LParam) is { } k) Key(k.Code, k.VirtualKey, k.Up);
        base.WndProc(ref m);
    }

    static (int Code, int VirtualKey, bool Up)? Read(nint handle)
    {
        var size = Marshal.SizeOf<Input>();
        if (GetRawInputData(handle, 0x10000003, out var i, ref size, Marshal.SizeOf<Header>()) < 0 || i.Header.Type != 1) return null;
        // Without a device it was typed by a program, also by s1xdeck itself. 255 and the second shift are made up by Windows.
        if (i.Header.Device == 0 && !fromPrograms || i.VirtualKey is 0 or >= 255 || i.Flags > 1 && i.ScanCode is 0x2A or 0x36 && (i.Flags & 2) != 0) return null;
        return (i.ScanCode | ((i.Flags & 6) != 0 ? 0x100 : 0), i.VirtualKey, (i.Flags & 1) != 0);
    }
    static readonly bool fromPrograms = Environment.GetEnvironmentVariable("S1XDECK_TEST_KEYS") != null; // tests have no real keyboard

    static void Key(int code, int virtualKey, bool up)
    {
        if (up)
        {
            down.Remove(code);
            if (learning != null) { if (learned != "") learning.TrySetResult(learned); return; }
            if (waiting != null) { Press(waiting); waiting = null; }
            return;
        }
        if (down.ContainsKey(code)) return; // held down
        // Windows with admin rights keep their keys for themselves, so a release can get lost.
        foreach (var (old, vk) in down.ToList()) if (GetAsyncKeyState(vk) >= 0) down.Remove(old);
        down[code] = virtualKey;
        var now = string.Join("+", down.Keys.Order());
        if (learning != null) { learned = now; return; }
        var all = Store.Cur.Pages.SelectMany(p => p!["tiles"]!.AsArray()).Select(t => (string?)t!["keys"]).Where(k => !string.IsNullOrEmpty(k)).Distinct().ToList();
        waiting = null;
        if (!all.Contains(now)) return;
        _ = Hold(now);
        if (all.Any(k => k!.Split('+') is var more && more.Length > down.Count && down.Keys.All(d => more.Contains(d.ToString())))) waiting = now;
        else Press(now);
    }

    static List<JsonNode> Tiles(string keys, bool risky) => [.. Store.Cur.Pages.SelectMany(p => p!["tiles"]!.AsArray()).OfType<JsonNode>().Where(t => (string?)t["keys"] == keys && Actions.Risky(t) == risky)];
    static void Press(string keys) { foreach (var t in Tiles(keys, false)) Server.PressFromKeyboard((string)t["id"]!); }

    /// Going live, ending it and a raid wait until the key has been held, as the finger on the phone has to.
    static async Task Hold(string keys)
    {
        var tiles = Tiles(keys, true);
        if (tiles.Count == 0) return;
        for (var i = 0; i < 7; i++)
        {
            await Task.Delay(100);
            if (string.Join("+", down.Keys.Order()) != keys) { Server.Broadcast(new { t = "toast", text = "Zum Auslösen gedrückt halten." }); return; }
        }
        foreach (var t in tiles) Server.PressFromKeyboard((string)t["id"]!);
    }

    [StructLayout(LayoutKind.Sequential)] struct Device { public ushort Page, Usage; public int Flags; public nint Window; }
    [StructLayout(LayoutKind.Sequential)] struct Header { public int Type, Size; public nint Device, Param; }
    [StructLayout(LayoutKind.Sequential)] struct Input { public Header Header; public ushort ScanCode, Flags, Reserved, VirtualKey; public uint Message, Extra; public long Rest; }
    [DllImport("user32.dll", SetLastError = true)] static extern bool RegisterRawInputDevices(ref Device devices, int count, int size);
    [DllImport("user32.dll")] static extern int GetRawInputData(nint handle, uint what, out Input data, ref int size, int header);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetKeyNameText(int param, StringBuilder text, int size);
}
