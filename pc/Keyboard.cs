using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;

namespace S1xDeck;

/// Sends keys and text to whatever window is in front, as if typed.
static class Keyboard
{
    const uint Extended = 1, Up = 2, Unicode = 4;
    // One at a time: the Ctrl of one button must not turn the F5 of another into Ctrl+F5.
    static readonly SemaphoreSlim busy = new(1);

    [StructLayout(LayoutKind.Explicit, Size = 40)]
    struct Input
    {
        [FieldOffset(0)] public uint Type;
        [FieldOffset(8)] public ushort Key;
        [FieldOffset(10)] public ushort Scan;
        [FieldOffset(12)] public uint Flags;
    }

    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(int count, Input[] inputs, int size);
    [DllImport("user32.dll")] static extern uint MapVirtualKeyW(uint code, uint type);
    [DllImport("user32.dll")] static extern nint GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(nint window, out uint process);
    [DllImport("kernel32.dll")] static extern nint OpenProcess(uint rights, bool inherit, uint id);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(nint handle);
    [DllImport("advapi32.dll", SetLastError = true)] static extern bool OpenProcessToken(nint process, uint rights, out nint token);
    [DllImport("advapi32.dll")] static extern bool GetTokenInformation(nint token, int what, out int value, int size, out int needed);

    public static async Task Press(string combo)
    {
        var keys = Parse(combo);
        await busy.WaitAsync();
        try
        {
            Send(keys.Select(k => KeyInput(k, 0)));
            await Task.Delay(90); // games and Medal look at the keyboard now and then and miss shorter presses
            Send(keys.Reverse().Select(k => KeyInput(k, Up)));
        }
        finally { busy.Release(); }
        Check();
    }

    public static async Task Type(string text)
    {
        await busy.WaitAsync();
        try { if (!Joined().IsMatch(text) || !await Paste(text)) Send(Letters(text)); } finally { busy.Release(); }
        Check();
    }

    /// Emojis made of several signs, such as ❤️, families, flags and skin colors. Typed one after the other, WhatsApp takes the first for the emoji and shows the rest as a gap.
    static Regex Joined() => new(@"[\uFE0F\u200D\u20E3]|\uD83C[\uDDE6-\uDDFF\uDFFB-\uDFFF]");

    /// All at once with Ctrl+V. What was copied before is there again afterwards. False: another program holds the clipboard right now.
    static async Task<bool> Paste(string text)
    {
        var ready = new TaskCompletionSource();
        var pasted = new TaskCompletionSource();
        var hand = new Thread(() => // Windows gives its clipboard only to such a thread
        {
            try
            {
                var before = new DataObject();
                try
                {
                    var now = Clipboard.GetDataObject();
                    foreach (var f in new[] { DataFormats.UnicodeText, DataFormats.Rtf, DataFormats.Html, DataFormats.FileDrop, DataFormats.Bitmap }) if (now?.GetDataPresent(f) == true && now.GetData(f) is { } d) before.SetData(f, d);
                }
                catch (Exception e) { Store.Log("Zwischenablage: " + e.Message); }
                var ours = new DataObject();
                ours.SetText(text);
                foreach (var f in new[] { "ExcludeClipboardContentFromMonitorProcessing", "CanIncludeInClipboardHistory", "CanUploadToCloudClipboard" }) ours.SetData(f, new MemoryStream(new byte[4])); // not for Win+V
                Clipboard.SetDataObject(ours, true, 10, 30);
                ready.SetResult();
                pasted.Task.Wait();
                if (before.GetFormats().Length > 0) Clipboard.SetDataObject(before, true, 10, 30); else Clipboard.Clear();
            }
            catch (Exception e) { ready.TrySetException(e); Store.Log("Zwischenablage: " + e.Message); }
        }) { IsBackground = true };
        hand.SetApartmentState(ApartmentState.STA);
        hand.Start();
        try
        {
            try { await ready.Task; } catch (Exception) { return false; }
            Send([KeyInput((ushort)Keys.ControlKey, 0), KeyInput((ushort)Keys.V, 0)]);
            await Task.Delay(30);
            Send([KeyInput((ushort)Keys.V, Up), KeyInput((ushort)Keys.ControlKey, Up)]);
            await Task.Delay(220); // so long a program may take to fetch it
        }
        finally { pasted.SetResult(); }
        await Task.Run(() => hand.Join(1000));
        return true;
    }

    /// Windows swallows keys for a program with more rights, without telling. Then nobody hears them, not even Medal.
    static void Check()
    {
        if (Environment.IsPrivilegedProcess) return;
        _ = GetWindowThreadProcessId(GetForegroundWindow(), out var id);
        var process = OpenProcess(0x1000 /* only ask */, false, id);
        if (process == 0) return;
        var ok = OpenProcessToken(process, 8, out var token);
        var denied = !ok && Marshal.GetLastWin32Error() == 5; // a token of an administrator is not shown to others
        if (ok) { denied = GetTokenInformation(token, 20 /* elevated */, out var elevated, 4, out _) && elevated != 0; CloseHandle(token); }
        CloseHandle(process);
        if (denied) throw new Exception("Das Programm im Vordergrund läuft als Administrator, deshalb kommen Tasten dort nicht an. Starte s1xdeck auch als Administrator (Einstellungen → s1xdeck → CPU-Temperatur einschalten).");
    }

    static IEnumerable<Input> Letters(string text) => text.ReplaceLineEndings("\n").SelectMany(c => c == '\n'
        ? new[] { KeyInput((ushort)Keys.Enter, 0), KeyInput((ushort)Keys.Enter, Up) }
        : [new() { Type = 1, Scan = c, Flags = Unicode }, new() { Type = 1, Scan = c, Flags = Unicode | Up }]);

    /// "Ctrl+Shift+F13" → virtual key codes. Names are those of System.Windows.Forms.Keys.
    public static ushort[] Parse(string combo)
    {
        var parts = combo.Split('+', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length == 0) throw new Exception("Bei diesem Knopf ist noch kein Hotkey eingestellt.");
        return [.. parts.Select(p => p.ToLowerInvariant() switch
        {
            "ctrl" or "strg" => (ushort)Keys.ControlKey,
            "shift" => (ushort)Keys.ShiftKey,
            "alt" => (ushort)Keys.Menu,
            "win" => (ushort)Keys.LWin,
            [>= 'a' and <= 'z' or >= '0' and <= '9'] => (ushort)char.ToUpperInvariant(p[0]),
            _ => char.IsLetter(p[0]) && Enum.TryParse<Keys>(p, true, out var k) && (int)k is > 7 and < 255
                ? (ushort)k : throw new Exception("Unbekannte Taste: " + p),
        })];
    }

    static Input KeyInput(ushort key, uint flags)
    {
        var scan = MapVirtualKeyW(key, 4);
        return new() { Type = 1, Key = key, Scan = (ushort)(scan & 0xFF), Flags = flags | (scan >> 8 is 0xE0 or 0xE1 ? Extended : 0) };
    }

    static void Send(IEnumerable<Input> inputs)
    {
        var all = inputs.ToArray();
        if (all.Length > 0 && SendInput(all.Length, all, Marshal.SizeOf<Input>()) == 0)
            throw new Win32Exception(Marshal.GetLastWin32Error());
    }
}
