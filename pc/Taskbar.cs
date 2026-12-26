using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace S1xDeck;

/// How the numbers in the taskbar and over the screen look. Look: "plain" (nothing behind them), "dark", "light", "glass", "color" or "outline". Icons: a symbol with its number, the rest appears under the mouse.
/// Color: of the numbers, Symbols: of the symbols, Fill: of the field or the outline, "" is by itself. Gap: between them, Round: the corners. Numbers: false shows only symbols.
/// Column: one below the other. Strong: 20 to 100 percent, less lets the game through. When: "" always, only in a "game" or only while "live". These three are not for the taskbar.
record BarStyle(string Look = "plain", int Size = 12, bool OneLine = false, string Color = "", bool Icons = true, string Symbols = "", string Fill = "", string Font = "", int Gap = 12, int Round = 9, bool Numbers = true, bool Column = false, int Strong = 100, string When = "")
{
    public static readonly string[] Looks = ["plain", "dark", "light", "glass", "color", "outline"];
    public static BarStyle Now => Store.Cur?.BarStyle ?? new();
    /// Over the screen: with names, and readable over every game.
    public static BarStyle OnScreen => Store.Cur?.ScreenStyle ?? new("dark", 14, Icons: false);

    /// In the stream, as a source in OBS.
    public static BarStyle InStream => Store.Cur?.StreamStyle ?? new("dark", 22, Icons: true, Gap: 18, Round: 12);

    /// With what stands in m, as far as it makes sense.
    public BarStyle With(JsonNode m)
    {
        string Color(string key, string was) => (string?)m[key] is { } c && Regex.IsMatch(c, "^(#[0-9a-f]{6})?$") ? c : was;
        int Number(string key, int was, int least, int most) => Math.Clamp((int?)m[key] ?? was, least, most);
        return new(Looks.Contains((string?)m["look"]) ? (string)m["look"]! : Look, Number("size", Size, 9, 32), (bool?)m["oneLine"] ?? OneLine, Color("color", this.Color), (bool?)m["icons"] ?? Icons, Color("symbols", Symbols), Color("fill", Fill),
            LyricsLook.Fonts.Contains((string?)m["font"]) ? (string)m["font"]! : Font, Number("gap", Gap, 2, 40), Number("round", Round, 0, 30), (bool?)m["numbers"] ?? Numbers, (bool?)m["column"] ?? Column, Number("strong", Strong, 20, 100), (string?)m["when"] is "" or "game" or "live" ? (string)m["when"]! : When);
    }
    public object State => new { look = Look, size = Size, oneLine = OneLine, color = Color, icons = Icons, symbols = Symbols, fill = Fill, font = Font, gap = Gap, round = Round, numbers = Numbers, column = Column, strong = Strong, when = When };
    /// Whether it is to be seen right now.
    public bool Wanted => When switch { "game" => Pc.Games.Count > 0, "live" => Obs.LiveSeconds != null, _ => true };
}

/// Small symbols with a number in the Windows taskbar, next to the weather. The mouse over one shows a card with the details.
/// Or, if the user wants, columns with the numbers: a word, below it the number.
/// Windows 11 lets no program into its taskbar, so this is a small see-through window lying on top of it.
// shortcut: only for a taskbar at the top or bottom of the main screen, a vertical one (up to Windows 10) stays empty.
sealed class Taskbar : Layer
{
    public const string Usual = "phones,cpuTemp,gpuTemp,ram";
    static readonly HashSet<string> known = ["phones", "live", "rec", "timer", "cpu", "cpuTemp", "gpu", "gpuTemp", "ram", "claude5", "claudeWeek", "claudeUntil", "volume", "mic", "clock", "game", "play", "song", "net", "lost"];
    /// Only known words, so nothing else ends up in the file. They are shown in this order.
    public static string Known(string list) => string.Join(",", list.Split(',').Where(known.Contains).Distinct());
    readonly System.Windows.Forms.Timer timer = new() { Interval = 500 };
    readonly Card card = new();
    string drawn = "";
    (float Left, float Right, Part Part)[] places = [];
    Point? grabbed;
    bool moved, full; // full: not even one symbol has room

    public Taskbar(ContextMenuStrip menu) : base("s1xdeck Taskleiste")
    {
        ContextMenuStrip = menu;
        timer.Tick += (_, _) => Look();
        timer.Start();
    }

    /// Kind: which symbol. To: what a click opens, a page or a part of the settings. Load: 0 to 100 for the bar. Alert: too hot, muted or on air. On: false is shown faintly.
    internal record Part(string Kind, string To, string Word, string Value, int? Load = null, bool Alert = false, bool On = true);

    /// "0:42", with seconds "0:42:07".
    static string Time(int s, bool seconds) => $"{s / 3600}:{s / 60 % 60:00}" + (seconds ? $":{s % 60:00}" : "");

    /// In the order they were chosen. seconds: times run on visibly, over the screen and in the stream.
    internal static List<Part> Parts(string what, bool seconds = false)
    {
        var chosen = what.Split(',');
        int? Number(string key) => chosen.Contains(key) && Pc.Stats.GetValueOrDefault(key) is { } n ? n : null;
        var parts = new List<Part>();
        if (chosen.Contains("phones")) parts.Add(new("phones", "settings:phone", "", Server.Phones.ToString(), On: Server.Phones > 0));
        if (chosen.Contains("live") && Obs.LiveSeconds is { } s) parts.Add(new("live", "live", "LIVE", Time(s, seconds), Alert: true));
        if (chosen.Contains("rec") && Obs.RecordSeconds is { } r) parts.Add(new("rec", "live", "REC", Time(r, seconds), Alert: true));
        if (chosen.Contains("timer") && Countdown.Left is { } left) parts.Add(new("timer", "live", "Countdown", left >= 3600 ? Time(left, true) : $"{left / 60}:{left % 60:00}", Alert: left <= 10));
        foreach (var (name, load, temp) in new[] { ("CPU", Number("cpu"), Number("cpuTemp")), ("GPU", Number("gpu"), Number("gpuTemp")), ("RAM", Number("ram"), null) })
            if (load != null || temp != null) parts.Add(new(name.ToLowerInvariant(), "pc", load != null && temp != null ? $"{name} {load} %" : name, temp != null ? temp + "°" : load + " %", load, temp >= 90 || load >= 95));
        foreach (var (key, name) in new[] { ("claude5", Program.Text("5 Std.", "5 h")), ("claudeWeek", Program.Text("Woche", "Week")) })
            if (chosen.Contains(key) && ClaudeLimit.Stats[key] is { } used) parts.Add(new("claude", "claude", "Claude " + name, used + " %", used, used >= 90));
        if (chosen.Contains("claudeUntil") && Store.Cur.ClaudeFive is { Until: > 0 } w && DateTimeOffset.FromUnixTimeSeconds(w.Until).LocalDateTime is var again && again > DateTime.Now) parts.Add(new("until", "claude", Program.Text("Limit neu um", "Limit resets"), again.ToString("HH:mm")));
        if (chosen.Contains("clock")) parts.Add(new("clock", "pc", Program.Text("Uhr", "Time"), DateTime.Now.ToString("HH:mm")));
        if (chosen.Contains("volume") && Mixer.Levels.TryGetValue("master", out var loud)) parts.Add(new("volume", "ton", "", loud == 0 ? "" : loud.ToString(), Alert: loud == 0));
        if (chosen.Contains("mic") && Mixer.Mic is { } on) parts.Add(new("mic", "ton", "", "", Alert: !on));
        if (chosen.Contains("game") && Pc.Games.FirstOrDefault() is { } game) parts.Add(new("game", "pc", Program.Text("Spiel", "Game"), game));
        if (chosen.Contains("play") && Pc.PlaySeconds is { } play) parts.Add(new("play", "pc", Program.Text("Spielzeit", "Playing for"), Time(play, seconds)));
        if (chosen.Contains("song") && Pc.Song is { } song) parts.Add(song.Split(" - ", 2) is [var artist, var title] ? new("song", "ton", artist, title) : new("song", "ton", "Spotify", song));
        if (chosen.Contains("net") && Pc.Speed is { } net) parts.Add(new("net", "pc", "Mbit/s", $"↓{Short(net.Down)} ↑{Short(net.Up)}"));
        if (chosen.Contains("lost") && Obs.Lost is { } lost) parts.Add(new("lost", "live", Program.Text("Verloren", "Lost"), lost.ToString(lost < 10 ? "0.0" : "0", culture) + " %", Alert: lost >= 1));
        // CPU, GPU stand for load and temperature: the first of the two counts.
        return [.. parts.OrderBy(p => Array.FindIndex(chosen, c => c == p.Kind || c.StartsWith("claude") && p.Kind == (c == "claudeUntil" ? "until" : "claude") || c == p.Kind + "Temp"))];
        static string Short(double mbit) => mbit.ToString(mbit < 10 ? "0.0" : "0", culture);
    }
    static System.Globalization.CultureInfo culture => new(Program.Text("de", "en"));

    /// What the card says about a symbol.
    static (string Title, List<string> Lines) Details(string kind)
    {
        static string T(string german, string english) => Program.Text(german, english);
        int? Now(string key) => Pc.Stats.GetValueOrDefault(key);
        List<string> Chip(string key) => [.. new[] { Now(key) is { } load ? T($"Auslastung {load} %", $"Load {load} %") : null, Now(key + "Temp") is { } temp ? T($"Temperatur {temp} °C", $"Temperature {temp} °C") + (temp >= 90 ? T(", sehr heiß", ", very hot") : "") : null }.OfType<string>()];
        string? Limit(string key, Window? w, string name) => ClaudeLimit.Stats[key] is { } used ? $"{name}: {used} %" + (w is { Until: > 0 } && DateTimeOffset.FromUnixTimeSeconds(w.Until).LocalDateTime is var at && at > DateTime.Now
            ? T(", neu ", ", resets ") + (at.Date == DateTime.Today ? at.ToString("HH:mm") : at.ToString("ddd HH:mm", new System.Globalization.CultureInfo(T("de", "en")))) : "") : null;
        return kind switch
        {
            "phones" => (T("Verbundene Handys", "Connected phones"), Server.PhoneNames is { Count: > 0 } all ? all : [T("Gerade keins", "None right now")]),
            "rec" => (T("Aufnahme", "Recording"), [T("Seit ", "For ") + TimeSpan.FromSeconds(Obs.RecordSeconds ?? 0).ToString(@"h\:mm\:ss")]),
            "timer" => ("Countdown", [Countdown.Left is { } left ? T("Noch ", "") + TimeSpan.FromSeconds(left).ToString(@"h\:mm\:ss") + T("", " left") : ""]),
            "clock" => (DateTime.Now.ToString("HH:mm"), [DateTime.Now.ToString("D", culture)]),
            "play" => (Pc.Games.FirstOrDefault() ?? "", [T("Läuft seit ", "Running for ") + TimeSpan.FromSeconds(Pc.PlaySeconds ?? 0).ToString(@"h\:mm")]),
            "net" => ("Internet", Pc.Speed is { } net ? [T("Laden", "Download") + $" {net.Down.ToString("0.0", culture)} Mbit/s", T("Senden", "Upload") + $" {net.Up.ToString("0.0", culture)} Mbit/s"] : []),
            "lost" => (T("Verlorene Bilder", "Lost pictures"), [Obs.Lost is { } lost ? lost.ToString("0.00", culture) + " %" : "", T("Bilder, die im Stream fehlen, weil das Internet zu langsam war", "Pictures missing in the stream, because the internet was too slow")]),
            "live" => ("Live", [Obs.LiveSeconds is { } s ? T("Seit ", "For ") + TimeSpan.FromSeconds(s).ToString(@"h\:mm\:ss") : "Offline"]),
            "cpu" => ("CPU", Chip("cpu")), "gpu" => ("GPU", Chip("gpu")),
            "ram" => ("RAM", [T($"{Now("ram")} % belegt", $"{Now("ram")} % in use")]),
            "volume" => (T("Ton", "Sound"), [.. Mixer.Levels.Where(l => l.Key == "master" || l.Key.StartsWith("app:")).Take(9).Select(l => (l.Key == "master" ? "PC" : l.Key[4..]) + ": " + (l.Value == 0 ? T("stumm", "muted") : l.Value + " %"))]),
            "mic" => (T("Mikro ", "Mic ") + (Mixer.Mic == true ? T("an", "on") : T("stumm", "muted")), [Mixer.Mics.Find(m => m.Main)?.Name ?? ""]),
            "game" => (T("Aktives Spiel", "Current game"), [.. Pc.Games]),
            "song" => Pc.Song?.Split(" - ", 2) is [var artist, var title] ? (title, [artist]) : (Pc.Song ?? "Spotify", []),
            _ => (T("Claude-Limit", "Claude limit"), [.. new[] { Limit("claude5", Store.Cur.ClaudeFive, T("5 Stunden", "5 hours")), Limit("claudeWeek", Store.Cur.ClaudeWeek, T("Woche", "Week")) }.OfType<string>()]),
        };
    }

    /// The same in words, for the notification on the phone: first the phones, then the numbers. What the PC does not know is left out.
    public static (string Phones, string Numbers) Lines(string what)
    {
        var chosen = what.Split(',');
        string? Number(string name, string key, string unit) => chosen.Contains(key) && Pc.Stats.GetValueOrDefault(key) is { } n ? $"{name}{n}{unit}" : null;
        // "CPU 12 % 54°", but the name only once.
        string? Pair(string name, string load, string temp) => string.Join(" ", new[] { Number("", load, " %"), Number("", temp, "°") }.OfType<string>()) is { Length: > 0 } s ? name + " " + s : null;
        var live = chosen.Contains("live") && Obs.LiveSeconds is { } s ? $"Live {(int)s / 3600}:{(int)s / 60 % 60:00}" : null;
        var phones = Server.Phones switch { 0 => Program.Text("Kein Handy verbunden", "No phone connected"), 1 => Program.Text("1 Handy verbunden", "1 phone connected"), var n => Program.Text($"{n} Handys verbunden", $"{n} phones connected") };
        return (chosen.Contains("phones") ? phones : "", string.Join(" · ", new[] { live, Pair("CPU", "cpu", "cpuTemp"), Pair("GPU", "gpu", "gpuTemp"), Number("RAM ", "ram", " %"), chosen.Contains("game") ? Pc.Games.FirstOrDefault() : null,
            chosen.Contains("song") && Pc.Song is { } song ? "♪ " + (song.Length > 40 ? song[..40] + "…" : song) : null, chosen.Contains("volume") && Mixer.Levels.TryGetValue("master", out var loud) ? Program.Text(loud == 0 ? "Ton aus" : $"Ton {loud} %", loud == 0 ? "Sound off" : $"Sound {loud} %") : null,
            chosen.Contains("mic") && Mixer.Mic is { } on ? Program.Text(on ? "Mikro an" : "Mikro stumm", on ? "Mic on" : "Mic muted") : null }.OfType<string>()));
    }

    /// The display in the stream: what it shows and how. The page counts the seconds itself.
    public static object Stream => new { shows = Store.Cur.Stream ?? "", bar = BarStyle.InStream.State };
    public static object StreamParts => !BarStyle.InStream.Wanted ? [] : Parts(Store.Cur.Stream ?? "", seconds: true).Select(p => new
    {
        kind = p.Kind, word = p.Word, value = p.Value, load = p.Load, alert = p.Alert, on = p.On,
        seconds = p.Kind switch { "live" => Obs.LiveSeconds, "rec" => Obs.RecordSeconds, "play" => Pc.PlaySeconds, "timer" => Countdown.Left, _ => null },
    });

    /// The same as Lines for the app, which draws symbols: value stands beside the symbol, name and more in the unfolded list.
    public static object Notice(string what) => Parts(what).Select(p => new
    {
        kind = p.Kind, load = p.Load, alert = p.Alert, value = p.Kind is "song" or "game" ? "" : p.Value,
        name = p.Kind switch { "phones" => "Handys", "live" => "Live", "volume" => "Ton", "mic" => "Mikro", "song" => "Song", "cpu" or "gpu" or "ram" => p.Kind.ToUpperInvariant(), _ => p.Word } is var name && Program.Text(name, name switch { "Handys" => "Phones", "Ton" => "Sound", "Mikro" => "Mic", _ => name }) is var own ? own : name,
        more = p.Kind switch
        {
            "cpu" or "gpu" when p.Load is { } load && p.Value.EndsWith('°') => $"{load} % · {p.Value}",
            "volume" => p.Alert ? Program.Text("stumm", "muted") : p.Value + " %",
            "mic" => p.Alert ? Program.Text("stumm", "muted") : Program.Text("an", "on"),
            "song" when p.Word != "Spotify" => $"{p.Word} – {p.Value}",
            _ => p.Value,
        },
    });

    /// A game or film fills the screen.
    public static bool FullScreen => SHQueryUserNotificationState(out var state) == 0 && state is 2 or 3 or 4;

    void Look()
    {
        var parts = Parts(Store.Cur.Taskbar ?? Usual);
        var bar = FindWindow("Shell_TrayWnd", null);
        if (parts.Count == 0 || bar == 0 || !IsWindowVisible(bar) || !GetWindowRect(bar, out var r) || r.Right - r.Left < r.Bottom - r.Top
            || Rectangle.Intersect(Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom), Screen.PrimaryScreen!.Bounds).Height < 20 // hides itself
            || FullScreen)
        {
            if (Visible) Hide();
            card.Hide();
            return;
        }
        var clock = FindWindowEx(bar, 0, "TrayNotifyWnd", null);
        var right = clock != 0 && GetWindowRect(clock, out var c) ? c.Left : r.Right;
        var scale = GetDpiForWindow(bar) / 96f;
        if (Store.Cur.TaskbarAt is { } at) right -= at;
        // With the symbols on the left, Windows 11 shows the weather directly beside the clock.
        else if (Setting(@"Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced", "TaskbarAl", 1) == 0) right -= (int)(175 * scale);
        else right -= (int)(8 * scale);
        var light = Setting(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "SystemUsesLightTheme", 0) == 1;
        var room = grabbed != null ? int.MaxValue : right - (long)TaskbarRoom.TakenUntil(bar, right) - (int)(4 * scale);
        var look = $"{Winter.On}|{string.Join("|", parts)}|{r.Bottom - r.Top}|{scale}|{light}|{Store.Cur.Accent}|{BarStyle.Now}|{room}";
        Point At(int wide) => new(grabbed != null ? Left : Math.Clamp(right - wide, r.Left, Math.Max(r.Left, r.Right - wide)), r.Top);
        if (look != drawn)
        {
            Bitmap? fits = null;
            foreach (var (some, style) in Smaller(parts, BarStyle.Now))
            {
                fits = Picture(some, r.Bottom - r.Top, scale, light, style, Accent, out places);
                if (fits.Width <= room) break;
                fits.Dispose();
                fits = null;
            }
            using (fits) if (fits != null) Draw(fits, At(fits.Width));
            (drawn, full) = (look, fits == null);
        }
        if (full) { if (Visible) Hide(); card.Hide(); return; }
        if (!Visible) Show();
        ToFront(At(Width).X, r.Top);
        Explain();
    }

    /// It never lies over the programs in the taskbar. With little room the names go first, then the numbers, then one symbol after the other.
    internal static IEnumerable<(List<Part>, BarStyle)> Smaller(List<Part> parts, BarStyle style)
    {
        if (!style.Icons) yield return (parts, style);
        style = style with { Icons = true };
        // One symbol for load and temperature, and one for both limits. The worse one counts.
        parts = [.. parts.GroupBy(p => p.Kind).Select(g => g.MaxBy(p => (p.Alert, p.Load))!).Select(p => p with { Word = "", Load = null, Value = p.Kind is "song" or "game" ? "" : p.Value })];
        if (style.Numbers) yield return (parts, style);
        parts = [.. parts.Select(p => p with { Value = "" })];
        for (; parts.Count > 0; parts = parts[..^1]) yield return (parts, style);
    }

    static int Setting(string key, string name, int otherwise) => Registry.GetValue(@"HKEY_CURRENT_USER\" + key, name, otherwise) as int? ?? otherwise;

    /// The card for the symbol under the mouse, above the taskbar (or below one at the top).
    void Explain()
    {
        var x = MousePosition.X - Left;
        if (grabbed != null || ContextMenuStrip!.Visible || !Bounds.Contains(MousePosition) || places.FirstOrDefault(p => x < p.Right) is not { Part: { } part } place) { card.Hide(); return; }
        var (title, lines) = Details(part.Kind);
        card.Show(title, lines, Left + (int)(place.Left + place.Right) / 2, Top, Bottom, GetDpiForWindow(Handle) / 96f);
    }
    protected override void OnMouseLeave(EventArgs e) => card.Hide();

    /// Drawn by hand on a field of 24 x 24, so they look the same everywhere and never depend on a font.
    static void Symbol(Graphics g, string kind, float x, float y, float size, Color color, bool off)
    {
        var state = g.Save();
        g.TranslateTransform(x, y);
        g.ScaleTransform(size / 24, size / 24);
        using var pen = new Pen(color, 1.9f) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round };
        using var fill = new SolidBrush(color);
        void Box(float left, float top, float width, float height, float r) { using var shape = Round(new(left, top, width, height), r); g.DrawPath(pen, shape); }
        void Line(params float[] p) => g.DrawLines(pen, [.. p.Chunk(2).Select(c => new PointF(c[0], c[1]))]);
        void Dot(float cx, float cy, float r) => g.FillEllipse(fill, cx - r, cy - r, 2 * r, 2 * r);
        switch (kind)
        {
            case "phones": Box(6.5f, 2, 11, 20, 2.6f); Line(11, 18.5f, 13, 18.5f); break;
            case "live": Dot(12, 12, 3); g.DrawArc(pen, 6, 6, 12, 12, -50, 100); g.DrawArc(pen, 6, 6, 12, 12, 130, 100); g.DrawArc(pen, 2, 2, 20, 20, -50, 100); g.DrawArc(pen, 2, 2, 20, 20, 130, 100); break;
            case "rec": g.DrawEllipse(pen, 2.5f, 2.5f, 19, 19); Dot(12, 12, 5); break;
            case "timer": g.DrawEllipse(pen, 4, 6, 16, 16); Line(12, 14, 15, 11); Line(9.5f, 2, 14.5f, 2); Line(12, 2, 12, 6); break;
            case "clock" or "until": g.DrawEllipse(pen, 2.5f, 2.5f, 19, 19); Line(12, 7, 12, 12, 15.5f, 14); break;
            case "net": Line(7.5f, 4, 7.5f, 19); Line(3, 14.5f, 7.5f, 19, 12, 14.5f); Line(16.5f, 20, 16.5f, 5); Line(12, 9.5f, 16.5f, 5, 21, 9.5f); break;
            case "lost": Box(2.5f, 4, 19, 16, 2.4f); Line(8.5f, 9, 15.5f, 15); Line(15.5f, 9, 8.5f, 15); break;
            case "cpu":
                Box(5, 5, 14, 14, 2.2f); Box(9.2f, 9.2f, 5.6f, 5.6f, .8f);
                foreach (var at in new[] { 9f, 15f }) { Line(at, 2, at, 5); Line(at, 19, at, 22); Line(2, at, 5, at); Line(19, at, 22, at); }
                break;
            case "gpu": Box(2, 6, 20, 11, 2); g.DrawEllipse(pen, 11.5f, 8.2f, 6.6f, 6.6f); Line(6, 9.5f, 6, 13.5f); Line(5, 17, 5, 20.5f); break;
            case "ram": Box(2, 7, 20, 9.5f, 1.6f); foreach (var at in new[] { 7f, 12f, 17f }) Line(at, 10.4f, at, 13.1f); foreach (var at in new[] { 6f, 10f, 14f, 18f }) Line(at, 16.5f, at, 19.5f); break;
            case "volume":
                using (var horn = new GraphicsPath()) { horn.AddPolygon(new PointF[] { new(11, 5), new(6.5f, 9), new(3, 9), new(3, 15), new(6.5f, 15), new(11, 19) }); g.DrawPath(pen, horn); }
                if (off) { Line(16, 9.5f, 21, 14.5f); Line(21, 9.5f, 16, 14.5f); } else { g.DrawArc(pen, 11, 8, 8, 8, -50, 100); g.DrawArc(pen, 8, 4.5f, 15, 15, -48, 96); }
                break;
            case "mic": Box(9, 2.5f, 6, 11.5f, 3); g.DrawArc(pen, 5.5f, 5, 13, 13, 0, 180); Line(12, 18, 12, 21.5f); Line(8.5f, 21.5f, 15.5f, 21.5f); if (off) Line(3.5f, 3.5f, 20.5f, 20.5f); break;
            case "game" or "play": Box(2, 6.5f, 20, 11.5f, 5.5f); Line(6.2f, 12.2f, 10.2f, 12.2f); Line(8.2f, 10.2f, 8.2f, 14.2f); Dot(15.4f, 13.8f, 1.2f); Dot(17.8f, 10.8f, 1.2f); break;
            case "song": Line(9, 18, 9, 5.5f, 20, 3, 20, 15.5f); g.DrawEllipse(pen, 3.6f, 15.3f, 5.4f, 5.4f); g.DrawEllipse(pen, 14.6f, 12.8f, 5.4f, 5.4f); break;
            default: Box(4, 8, 16, 12, 2.6f); Line(12, 8, 12, 4, 9, 4); Line(9, 13, 9, 15); Line(15, 13, 15, 15); Line(1.6f, 14, 4, 14); Line(20, 14, 22.4f, 14); break; // Claude: a small robot
        }
        g.Restore(state);
    }

    internal static Bitmap Picture(List<Part> parts, int height, float scale, bool light, BarStyle style, Color accent, out (float Left, float Right, Part Part)[] places)
    {
        // As big as one likes, but never higher than the taskbar.
        var size = Math.Min(style.Size, style.Icons ? (height / scale - 8) / 1.35f : style.OneLine ? (height / scale - 10) / 1.3f : (height / scale - 16) / 2.22f);
        using var number = new Font(style.Font == "" ? "Segoe UI Semibold" : style.Font, size * scale, GraphicsUnit.Pixel);
        using var word = new Font(style.Font == "" ? "Segoe UI" : style.Font, size * .78f * scale, GraphicsUnit.Pixel);
        var icon = (float)Math.Round(size * 1.35f * scale);
        var fill = style.Fill == "" ? accent : ColorTranslator.FromHtml(style.Fill);
        var bright = style.Look switch { "light" => true, "color" => fill.GetBrightness() > .62, "dark" => false, _ => light }; // what lies behind the text
        var ink = style.Color != "" ? ColorTranslator.FromHtml(style.Color) : bright ? Color.FromArgb(28, 28, 30) : Color.White;
        var signs = style.Symbols == "" ? (Color?)null : ColorTranslator.FromHtml(style.Symbols);
        var alert = style.Look == "color" ? ink : bright ? accent : ControlPaint.Light(accent, .35f);
        var faded = Color.FromArgb(165, ink);
        using var strong = new SolidBrush(ink);
        using var soft = new SolidBrush(faded);
        using var faint = new SolidBrush(Color.FromArgb(50, ink));
        using var red = new SolidBrush(alert);
        using var format = new StringFormat(StringFormat.GenericTypographic) { Trimming = StringTrimming.EllipsisCharacter, FormatFlags = StringFormatFlags.NoWrap };
        using var probe = new Bitmap(1, 1);
        using var measure = Graphics.FromImage(probe);
        float Wide(string text, Font font) => text == "" ? 0 : Math.Min(measure.MeasureString(text, font, 9999, format).Width + scale, Math.Max(118, size * 11) * scale); // a long song gets dots at the end
        bool Drawn(Part p) => style.Icons || p.Kind is "phones" or "volume" or "mic";

        var (gap, small) = (style.Gap * scale, size * .32f * scale);
        var margin = (style.Look == "plain" ? 6 : Math.Max(11, style.Round * .6f)) * scale;
        var widths = parts.Select(p => Drawn(p) ? icon + (p.Value == "" ? 0 : small + Wide(p.Value, number))
            : style.OneLine ? Wide(p.Word, word) + small + Wide(p.Value, number) : Math.Max(Math.Max(Wide(p.Word, word), Wide(p.Value, number)), p.Load != null ? 30 * scale : 0)).ToList();
        var (words, numbers, load) = (size * .98f * scale, size * 1.24f * scale, 2 * scale);
        var tall = style.Icons ? icon : style.OneLine ? numbers : words + numbers + (parts.Any(p => p.Load != null) ? load + 2 * scale : 0);
        // One below the other: every part gets a row as high as itself, and the field goes around all of them.
        var (whole, step) = ((float)height, 0f);
        if (style.Column) (step, whole) = (tall + Math.Max(4, style.Gap * .6f) * scale, 0);
        if (style.Column) (whole, height) = (step * parts.Count + 2 * margin * .55f, (int)Math.Ceiling(step));
        var (b, g) = Canvas(style.Column ? widths.DefaultIfEmpty().Max() + 2 * margin : widths.Sum() + gap * (parts.Count - 1) + 2 * margin, whole, clicks: true);
        using (g)
        {
            if (style.Look != "plain")
            {
                var field = style.Column ? whole - 2 * scale : Math.Min(tall + 11 * scale, height - 4);
                using var shape = Round(new(scale, (whole - field) / 2, b.Width - 1 - 2 * scale, field), style.Round * scale);
                using var back = new SolidBrush(style.Look switch { "color" => fill, "light" => Color.FromArgb(238, 250, 250, 252), "glass" => Color.FromArgb(light ? 120 : 46, 255, 255, 255), "outline" => Color.FromArgb(1, 0, 0, 0), _ => Color.FromArgb(225, 20, 20, 24) });
                g.FillPath(back, shape);
                using var rim = new Pen(style.Look == "outline" ? fill : Color.FromArgb(90, 255, 255, 255), (style.Look == "outline" ? 2 : 1) * scale);
                if (style.Look is "outline" or "glass") g.DrawPath(rim, shape);
            }
            var (x, top) = (margin, (height - tall) / 2);
            places = [.. parts.Select((p, i) => (margin + widths.Take(i).Sum() + gap * (i - .5f), margin + widths.Take(i + 1).Sum() + gap * (i + .5f), p))];
            if (style.Column) g.TranslateTransform(0, margin * .55f);
            foreach (var (p, wide) in parts.Zip(widths))
            {
                var ink2 = p.Alert ? red : p.On ? strong : soft;
                void Text(string text, Font font, Brush brush, float left, float y, float room) => g.DrawString(text, font, brush, new RectangleF(left, y, room + 2 * scale, font.Height + 2), format);
                void Bar(float y)
                {
                    if (p.Load is not { } full) return;
                    var line = new RectangleF(x, y, wide, load);
                    g.FillRectangle(faint, line);
                    g.FillRectangle(p.Alert ? red : soft, line with { Width = wide * Math.Clamp(full, 0, 100) / 100 });
                }
                if (Drawn(p))
                {
                    Symbol(g, p.Kind, x, (height - icon) / 2, icon, p.Alert || signs == null ? ink2.Color : p.On ? signs.Value : Color.FromArgb(165, signs.Value), p.Alert);
                    Text(p.Value, number, ink2, x + icon + small, (height - number.Height) / 2f, wide);
                    if (style.Icons && p == parts[0] && Winter.On) Winter.Hat(g, x - icon * .2f, Math.Max(0, (height - icon) / 2 - icon * .42f), icon * .85f);
                }
                else if (style.OneLine)
                {
                    var own = Wide(p.Word, word);
                    Text(p.Word, word, soft, x, (height - word.Height) / 2f + scale, own);
                    Text(p.Value, number, ink2, x + own + small, (height - number.Height) / 2f, wide - own - small);
                }
                else
                {
                    Text(p.Word, word, soft, x, top + (words - word.Height) / 2, wide);
                    Text(p.Value, number, ink2, x, top + words + (numbers - number.Height) / 2, wide);
                    Bar(top + words + numbers + 2 * scale);
                }
                if (style.Column) g.TranslateTransform(0, step); else x += wide + gap;
            }
        }
        return b;
    }

    // Drag to another place, click to open s1xdeck where this belongs, right click for the menu.
    protected override void OnMouseDown(MouseEventArgs e)
    {
        if (e.Button == MouseButtons.Left) (grabbed, moved) = (e.Location, false);
        else SetForegroundWindow(Handle); // else the menu would stay open when the user clicks somewhere else
    }
    protected override void OnMouseMove(MouseEventArgs e)
    {
        if (grabbed == null) Explain();
        if (grabbed is not { } from || !moved && Math.Abs(e.X - from.X) < 6) return;
        moved = true;
        card.Hide();
        Left += e.X - from.X;
    }
    protected override void OnMouseUp(MouseEventArgs e)
    {
        if (e.Button != MouseButtons.Left || grabbed == null) return;
        var bar = FindWindow("Shell_TrayWnd", null);
        if (!moved) { card.Hide(); Program.OpenWindow(to: (places.FirstOrDefault(p => e.X < p.Right).Part ?? places.LastOrDefault().Part)?.To); }
        else if (GetWindowRect(FindWindowEx(bar, 0, "TrayNotifyWnd", null), out var c) || GetWindowRect(bar, out c)) Store.Set(s => s with { TaskbarAt = c.Left - (Left + Width) });
        grabbed = null;
    }

    [StructLayout(LayoutKind.Sequential)] struct Rect { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern nint FindWindow(string name, string? title);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern nint FindWindowEx(nint parent, nint after, string name, string? title);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(nint window);
    [DllImport("user32.dll")] static extern bool GetWindowRect(nint window, out Rect r);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(nint window);
    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
}

/// The details of one symbol, a small card beside the taskbar.
sealed class Card : Layer
{
    string drawn = "";
    public Card() : base("s1xdeck Details") => ClicksThrough = true;

    /// middle: where the symbol is. top, bottom: of the taskbar.
    public void Show(string title, List<string> lines, int middle, int top, int bottom, float scale)
    {
        lines = [.. lines.Where(l => l != "")];
        var key = $"{Winter.On}|{title}|{string.Join("|", lines)}|{middle}|{top}|{scale}";
        if (key != drawn || !Visible)
        {
            using var picture = Picture(title, lines, scale);
            var screen = Screen.FromPoint(new(middle, top)).Bounds;
            Draw(picture, new(Math.Clamp(middle - picture.Width / 2, screen.Left + 8, Math.Max(screen.Left + 8, screen.Right - picture.Width - 8)), top - picture.Height - 8 >= screen.Top ? top - picture.Height - 8 : bottom + 8));
            Text = "s1xdeck Details: " + string.Join(", ", lines.Prepend(title)); // for screen readers
            drawn = key;
        }
        if (!Visible) Show();
        ToFront(Spot.X, Spot.Y);
    }

    internal static Bitmap Picture(string title, List<string> lines, float scale)
    {
        using var strong = new Font("Segoe UI Semibold", 14 * scale, GraphicsUnit.Pixel);
        using var plain = new Font("Segoe UI", 13 * scale, GraphicsUnit.Pixel);
        using var probe = new Bitmap(1, 1);
        using var measure = Graphics.FromImage(probe);
        using var format = new StringFormat(StringFormat.GenericTypographic) { Trimming = StringTrimming.EllipsisWord };
        var rows = lines.Select(l => (l, plain)).Prepend((title, strong)).Select(((string Text, Font Font) r) => (r.Text, r.Font, Size: measure.MeasureString(r.Text, r.Font, new SizeF(300 * scale, 60 * scale), format))).ToList();
        var (margin, gap, snow) = (13 * scale, 3 * scale, Winter.On ? 6 * scale : 0);
        var (b, g) = Canvas(rows.Max(r => r.Size.Width) + 2 * margin + 2 * scale, rows.Sum(r => r.Size.Height + gap) - gap + 2 * margin - 4 * scale + snow, clicks: false);
        using (g)
        {
            using var shape = Round(new(.5f, .5f, b.Width - 2, b.Height - 2), 11 * scale);
            using var back = new SolidBrush(Color.FromArgb(247, 24, 24, 28));
            using var rim = new Pen(Color.FromArgb(60, 255, 255, 255), scale);
            using var soft = new SolidBrush(Color.FromArgb(205, 205, 212));
            g.FillPath(back, shape);
            if (snow > 0) { g.SetClip(shape); Winter.Snow(g, 0, 0, b.Width, scale); g.ResetClip(); }
            g.DrawPath(rim, shape);
            var y = margin - 2 * scale + snow;
            foreach (var r in rows)
            {
                g.DrawString(r.Text, r.Font, r.Font == strong ? Brushes.White : soft, new RectangleF(margin, y, r.Size.Width + 2 * scale, r.Size.Height + scale), format);
                y += r.Size.Height + gap;
            }
        }
        return b;
    }
}

/// The columns with numbers anywhere on the screen, also over games.
sealed class ScreenBar : Floating
{
    readonly System.Windows.Forms.Timer timer = new() { Interval = 500 };
    string drawn = "";
    static ScreenBar? window;
    public static object State => new { shows = Store.Cur.Screen ?? "", moving = window?.Moving == true, bar = BarStyle.OnScreen.State };

    public ScreenBar() : base("s1xdeck Anzeige")
    {
        window = this;
        timer.Tick += (_, _) => Look();
        timer.Start();
    }
    public new static void Move(bool on) { if (window != null) window.Moving = on; }

    protected override void Look()
    {
        var style = BarStyle.OnScreen;
        var parts = Store.Cur.Screen is not { Length: > 0 } what || !style.Wanted && !Moving ? [] : Taskbar.Parts(what, seconds: true);
        if (parts.Count == 0) { if (Moving) Moving = false; if (Visible) Hide(); return; }
        var (scale, at) = (GetDpiForWindow(Handle) / 96f, Store.Cur.ScreenAt);
        Strong = Moving ? 100 : style.Strong;
        if (style.Icons) (parts, style) = Taskbar.Smaller(parts, style).First();
        var key = $"{Winter.On}|{string.Join("|", parts)}|{scale}|{Store.Cur.Accent}|{style}|{Moving}";
        using var picture = key == drawn ? null : Taskbar.Picture(parts, (int)((style.Size * (style.Icons || style.OneLine ? 1.45f : 2.25f) + 23) * scale), scale, false, style, Accent, out _);
        if (picture != null && Moving) using (var g = Graphics.FromImage(picture)) using (var rim = new Pen(ControlPaint.Light(Accent, .3f), 3 * scale)) g.DrawRectangle(rim, 1, 1, picture.Width - 3, picture.Height - 3);
        drawn = key;
        var screen = ScreenAt(at?.X, at?.Y);
        Place(picture, at?.X ?? screen.Right - (picture?.Width ?? Width) / 2 - 12, at?.Y ?? screen.Top + 12, screen);
    }
    protected override void Keep(int x, int y) => Store.Set(c => c with { ScreenAt = new(x, y) });
}
record Spot(int X, int Y);
