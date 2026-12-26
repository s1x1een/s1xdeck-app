using System.Drawing.Drawing2D;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace S1xDeck;

/// Look: "xmas" (letters with snow on them), "plain" (soft shadow), "outline" (thick rim), "karaoke" (fills up with the song), "glow", "dark" or "color" (on a field). Rows: 1, 2 (the next line too) or 3 (also the one before).
/// Spread: single words, one after the other from left to right and on downwards, over the whole screen.
/// Strong: 20 to 100 percent, less lets the game through. Soft: a new line comes in softly.
/// Only: in the stream, but not on the own screen.
/// Shift: seconds earlier (+) or later (-). X, Y: middle of the upper edge on the screen.
record LyricsLook(bool On = false, int Size = 28, string Look = "plain", int Rows = 2, double Shift = 0, string Color = "", int? X = null, int? Y = null, string Font = "", bool Spread = false, int Strong = 100, bool Soft = true, bool Only = false)
{
    public static readonly string[] Looks = ["xmas", "plain", "outline", "karaoke", "glow", "dark", "color"];
    /// All of them come with Windows. "": the usual one.
    public static readonly string[] Fonts = ["", "Arial Black", "Impact", "Segoe Script", "Segoe Print", "Georgia", "Consolas"];

    /// With what stands in m, as far as it makes sense. The place is not in there.
    public LyricsLook With(JsonNode m) => this with
    {
        On = (bool?)m["on"] ?? On, Size = Math.Clamp((int?)m["size"] ?? Size, 14, 72), Rows = Math.Clamp((int?)m["rows"] ?? Rows, 1, 3), Spread = (bool?)m["spread"] ?? Spread, Strong = Math.Clamp((int?)m["strong"] ?? Strong, 20, 100), Soft = (bool?)m["soft"] ?? Soft, Only = (bool?)m["only"] ?? Only, Font = Fonts.Contains((string?)m["font"]) ? (string)m["font"]! : Font, Shift = Math.Clamp((double?)m["shift"] ?? Shift, -5, 5),
        Look = Looks.Contains((string?)m["look"]) ? (string)m["look"]! : Look, Color = (string?)m["color"] is { } color && Regex.IsMatch(color, "^(#[0-9a-f]{6})?$") ? color : Color,
    };
}

/// The text of the running song on top of the screen, line by line, like the overlay of Discord. Clicks go through it.
/// Spotify gives its own texts to nobody, so they come from lrclib.net, a free collection without an account.
// shortcut: a game in exclusive full screen covers it, as it covers every window; borderless works.
sealed class Lyrics : Floating
{
    internal record Line(double At, string Text);

    static readonly string site = Environment.GetEnvironmentVariable("S1XDECK_LYRICS") ?? "https://lrclib.net"; // tests point this at a fake
    static readonly HttpClient http = new() { Timeout = TimeSpan.FromSeconds(15), DefaultRequestHeaders = { { "User-Agent", "lyrics-overlay/1.0" } } };
    static (string Title, string Artist, double Length)? song;
    static Line[] lines = [];
    static string hint = "";
    static long told; // until then the screen says that there is no text
    static Lyrics? window;

    readonly System.Windows.Forms.Timer timer = new() { Interval = 100 };
    string drawn = "", shown = "";
    long came; // when the line came that is on the screen
    const int soft = 200; // milliseconds
    int faded;

    static LyricsLook Now => Store.Cur.Lyrics ?? new();
    public static object State => Now is var l ? new { on = l.On, size = l.Size, look = l.Look, rows = l.Rows, spread = l.Spread, font = l.Font, shift = l.Shift, strong = l.Strong, soft = l.Soft, only = l.Only, color = l.Color, moving = window?.Moving == true, hint = l.On ? hint : "" } : null!;

    public Lyrics() : base("s1xdeck Songtext")
    {
        window = this;
        timer.Tick += (_, _) => Look();
        timer.Start();
    }

    public static void Set(JsonNode m)
    {
        if ((string?)m["mode"] is { } mode) Switch(mode);
        Store.Set(c => c with { Lyrics = (c.Lyrics ?? new()).With(m) });
        if ((bool?)m["move"] is { } move) Move(move);
        Server.BroadcastState();
    }
    public static void Switch(string mode) => Store.Set(c => (c.Lyrics ?? new()) is var l ? c with { Lyrics = l with { On = mode == "toggle" ? !l.On : mode == "on" } } : c);
    public new static void Move(bool on)
    {
        if (on) Switch("on");
        if (window != null) window.Moving = on;
    }

    protected override void Look()
    {
        if (again) (again, drawn, blank) = (false, "", false);
        var look = Now;
        var now = Song.Now;
        timer.Interval = !look.On ? 1000 : Environment.TickCount64 - came < soft ? 15 : look.Look == "karaoke" || look.Spread ? 60 : 100;
        if (!look.On && Moving) Moving = false;
        if (look.On && now is { } s && song != (s.Title, s.Artist, s.Length))
        {
            song = (s.Title, s.Artist, s.Length);
            _ = Find(s.Title, s.Artist, s.Length);
        }
        if (look.On && now == null) (song, lines, hint) = (null, [], "Gerade läuft nichts.");

        var i = now == null ? -1 : Array.FindLastIndex(lines, l => l.At <= now.Value.At + look.Shift);
        var (line, next, before) = (i >= 0 ? lines[i].Text : "", look.Rows > 1 && i + 1 < lines.Length ? lines[i + 1].Text : "", look.Rows > 2 && i > 0 ? lines[i - 1].Text : "");
        // How far the singer is in this line. A long pause after it does not slow it down.
        var sung = look.Look != "karaoke" || i < 0 || now == null ? 1 : Math.Clamp((now.Value.At + look.Shift - lines[i].At) / Math.Min(i + 1 < lines.Length ? lines[i + 1].At - lines[i].At : 5, 1 + .11 * line.Length), 0, 1);
        if (i < 0 && look.Look == "karaoke") sung = Moving ? .5 : 0;
        if (i >= 0 && line == "") line = "♪"; // only music here
        var none = lines.Length == 0 && Environment.TickCount64 < told && now != null;
        if (none) (line, next) = (Program.Text("Songtext nicht verfügbar", "Lyrics not available"), now!.Value.Title);
        if (Moving && line + next == "") (line, next) = (Program.Text("Hier steht dein Songtext", "Your lyrics appear here"), Program.Text("und hier die nächste Zeile", "and here the next line"));
        if (!look.On || line + next == "" || !Moving && now is not { On: true }) { if (Visible) Hide(); shown = ""; Tell(null, look); return; }

        var screen = ScreenAt(look.X, look.Y);
        if (look.Spread && !Moving && !none) { ShowWords(now!.Value.At + look.Shift, look, screen); return; }
        var key = $"{Winter.On}|{line}|{next}|{before}|{sung:0.00}|{look with { X = null, Y = null }}|{Moving}|{Store.Cur.Accent}|{screen.Width}";
        using var picture = key == drawn ? null : Picture(line, next, before, sung, look, GetDpiForWindow(Handle) / 96f, screen.Width * .62f, Moving, Accent);
        drawn = key;
        if (picture != null && !Moving) Tell(picture, look, fresh: shown != line, whole: sung >= 1);
        if (shown != line) (shown, came) = (line, Environment.TickCount64);
        if (look.Only && !Moving) { if (Visible) Hide(); return; }
        // It rises into its place and becomes clear on the way. Only the window moves, nothing is painted again.
        var way = !look.Soft || Moving ? 0 : Math.Pow(1 - Math.Clamp((Environment.TickCount64 - came) / (double)soft, 0, 1), 3);
        Strong = (int)(look.Strong * (1 - .85 * way));
        Place(picture, look.X ?? screen.X + screen.Width / 2, (look.Y ?? screen.Y + (int)(screen.Height * .78)) + (int)(way * look.Size * .55 * GetDpiForWindow(Handle) / 96), screen);
        if (picture == null && Strong != faded) Fade(Strong, Spot.X, Spot.Y);
        faded = Strong;
        if (way > 0) timer.Interval = 15;
    }

    internal record Word(double At, string Text, int Page, float X, float Y, float Wide);
    const int trail = 14; // so many words are still to be seen, fading
    List<Word> words = [];
    (Line[]?, LyricsLook?, Rectangle, int) spread;

    void ShowWords(double at, LyricsLook look, Rectangle screen)
    {
        var dpi = GetDpiForWindow(Handle);
        var size = look.Size * 1.7f * dpi / 96;
        if (spread != (lines, look, screen, dpi))
        {
            spread = (lines, look, screen, dpi);
            using var font = new Font(look.Font == "" ? "Segoe UI Semibold" : look.Font, size, GraphicsUnit.Pixel);
            using var probe = new Bitmap(1, 1);
            using var g = Graphics.FromImage(probe);
            words = Spread(lines, w => g.MeasureString(w, font, 99999, StringFormat.GenericTypographic).Width, screen.Width, screen.Height, size);
            drawn = "";
        }
        var i = words.FindLastIndex(w => w.At <= at);
        if (i < 0 || look.Only && Visible) Hide();
        if (i < 0) { Tell(null, look); return; }
        var key = $"{i}|{Winter.On}|{Store.Cur.Accent}";
        if (key != drawn)
        {
            var seen = words.GetRange(Math.Max(0, i - trail + 1), Math.Min(trail, i + 1)).Where(w => w.Page == words[i].Page).ToList();
            var (picture, place) = Words(seen, look, size, Accent);
            Strong = look.Strong;
            using (picture)
            {
                Tell(picture, look, fresh: true, place: new((float)place.X / screen.Width, (float)place.Y / screen.Height, (float)picture.Width / screen.Width, (float)picture.Height / screen.Height));
                if (!look.Only) Draw(picture, new(screen.X + place.X, screen.Y + place.Y));
            }
            drawn = key;
        }
        if (look.Only) return;
        if (!Visible) Show();
        ToFront(Spot.X, Spot.Y);
    }

    /// Where every word of the song stands and when it comes. The songs only say when a line starts, so its words share the time by their length.
    internal static List<Word> Spread(Line[] lines, Func<string, float> measure, float width, float height, float size)
    {
        var (all, page, margin, gap, row) = (new List<Word>(), 0, size * 1.2f, size * 1.1f, size * 2.1f);
        var (x, y) = (margin, margin);
        for (var i = 0; i < lines.Length; i++)
        {
            var parts = lines[i].Text.Split(' ', StringSplitOptions.RemoveEmptyEntries);
            var (sung, letters, done) = (Math.Min(i + 1 < lines.Length ? lines[i + 1].At - lines[i].At : 5, 1 + .11 * lines[i].Text.Length), (double)parts.Sum(p => p.Length + 1), 0);
            foreach (var part in parts)
            {
                var wide = measure(part);
                if (x > margin && x + wide > width - margin) (x, y) = (margin, y + row);
                if (y + row > height - margin / 2) (page, y) = (page + 1, margin); // the screen is full: from the top again
                all.Add(new(lines[i].At + sung * done / letters, part, page, x, y, wide));
                x += wide + gap;
                done += part.Length + 1;
            }
        }
        return all;
    }

    /// The newest word is the last one, big and bright. Those before it fade away.
    internal static (Bitmap, Point) Words(List<Word> seen, LyricsLook look, float size, Color accent)
    {
        var room = (int)(size * .7f);
        var field = Rectangle.FromLTRB((int)seen.Min(w => w.X) - room, (int)seen.Min(w => w.Y) - room, (int)seen.Max(w => w.X + w.Wide) + room, (int)(seen.Max(w => w.Y) + size * 1.5f) + room);
        var bright = ControlPaint.Light(accent, .35f);
        var ink = look.Color != "" ? ColorTranslator.FromHtml(look.Color) : look.Look == "color" && accent.GetBrightness() > .62 ? Color.Black : Color.White;
        using var font = new Font(look.Font == "" ? "Segoe UI Semibold" : look.Font, size, GraphicsUnit.Pixel);
        var (b, g) = Canvas(field.Width, field.Height, clicks: false);
        using (g)
            for (var i = 0; i < seen.Count; i++)
            {
                var (w, newest) = (seen[i], i == seen.Count - 1);
                var alpha = newest ? 255 : 235 - 215 * (seen.Count - 1 - i) / trail;
                var (x, y) = (w.X - field.X, w.Y - field.Y);
                using var letters = new GraphicsPath();
                letters.AddString(w.Text, font.FontFamily, (int)font.Style, size, new PointF(x, y), StringFormat.GenericTypographic);
                if (look.Look is "dark" or "color")
                {
                    using var shape = Round(new(x - size * .3f, y - size * .05f, w.Wide + size * .6f, size * 1.45f), size * .3f);
                    using var back = new SolidBrush(Color.FromArgb(alpha * (look.Look == "dark" ? 205 : 255) / 255, look.Look == "dark" ? Color.FromArgb(12, 12, 15) : accent));
                    g.FillPath(back, shape);
                }
                Rim(g, letters, look, size, alpha, bright);
                using Brush brush = look.Look == "xmas" && newest ? Snowed(y, font.GetHeight(g), look.Color == "" ? Color.FromArgb(255, 82, 100) : ink) : new SolidBrush(Color.FromArgb(alpha, look.Look == "karaoke" && newest ? bright : ink));
                g.FillPath(brush, letters);
                if (newest && Winter.On) Winter.Hat(g, letters.GetBounds().X - size * .32f, y - size * .3f, size * .8f);
            }
        return (b, field.Location);
    }

    /// A rim, so it can be read on every picture: from outside to inside, wide and faint to narrow and strong.
    static void Rim(Graphics g, GraphicsPath letters, LyricsLook look, float size, int alpha, Color bright)
    {
        var (k, a) = (size / 28, alpha / 255f);
        foreach (var (width, color) in look.Look switch
        {
            "outline" or "karaoke" => [(8 * k, Color.FromArgb(alpha, 0, 0, 0))],
            "glow" => [(16 * k, Color.FromArgb((int)(28 * a), bright)), (10 * k, Color.FromArgb((int)(48 * a), bright)), (6 * k, Color.FromArgb((int)(90 * a), bright)), (3 * k, Color.FromArgb((int)(150 * a), 0, 0, 0))],
            "xmas" => [(8 * k, Color.FromArgb(alpha, 5, 38, 20))],
            "plain" => new[] { (7 * k, Color.FromArgb((int)(45 * a), 0, 0, 0)), (3.5f * k, Color.FromArgb((int)(170 * a), 0, 0, 0)) },
            _ => [],
        }) { using var pen = new Pen(color, width) { LineJoin = LineJoin.Round }; g.DrawPath(pen, letters); }
    }

    // ---------- in the stream ----------

    static volatile bool again; // somebody new is looking and needs the picture that is up right now
    bool blank = true;
    long sent;
    public static void Again() => again = true;

    /// The same picture for the stream, but only while somebody looks. whole: nothing more will be filled up in this line.
    /// Karaoke fills up sixteen times a second here, eight are enough there.
    void Tell(Bitmap? picture, LyricsLook look, bool fresh = false, bool whole = true, RectangleF? place = null)
    {
        if (!Stage.Watched("lyrics") || picture == null && blank || !fresh && !whole && Environment.TickCount64 - sent < 120) return;
        (blank, sent) = (picture == null, Environment.TickCount64);
        if (picture == null) { Stage.Send("lyrics", new { t = "picture", png = "" }); return; }
        using var file = new MemoryStream();
        picture.Save(file, System.Drawing.Imaging.ImageFormat.Png);
        Stage.Send("lyrics", new { t = "picture", png = Convert.ToBase64String(file.GetBuffer(), 0, (int)file.Length), fresh, soft = look.Soft, strong = look.Strong, place = place is { } p ? new { x = p.X, y = p.Y, w = p.Width, h = p.Height } : null });
    }

    protected override void Keep(int x, int y) => Store.Set(c => c with { Lyrics = (c.Lyrics ?? new()) with { X = x, Y = y } });

    static async Task Find(string title, string artist, double length)
    {
        var mine = song;
        lines = [];
        Say("Suche den Songtext …");
        Line[] found = [];
        var result = "Zu diesem Lied gibt es keinen Songtext.";
        try { found = Parse(await Fetch(title, artist, length) ?? ""); }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException) { Store.Log("Songtext: " + e.Message); result = "lrclib.net antwortet gerade nicht."; }
        if (song != mine) return; // the next one runs already
        lines = found;
        if (found.Length == 0) told = Environment.TickCount64 + 5000;
        Say(found.Length > 0 ? "" : result);
        void Say(string text) { hint = text; Server.BroadcastState(); }
    }

    static async Task<string?> Fetch(string title, string artist, double length)
    {
        async Task<JsonNode?> Get(string what, params (string Key, string Value)[] about)
        {
            using var answer = await http.GetAsync($"{site}/api/{what}?" + string.Join("&", about.Select(a => a.Key + "=" + Uri.EscapeDataString(a.Value))));
            return answer.StatusCode == System.Net.HttpStatusCode.NotFound ? null : JsonNode.Parse(await answer.EnsureSuccessStatusCode().Content.ReadAsStringAsync());
        }
        if ((string?)(await Get("get", ("track_name", title), ("artist_name", artist), ("duration", Math.Round(length).ToString(CultureInfo.InvariantCulture))))?["syncedLyrics"] is { Length: > 0 } exact) return exact;
        // Written differently there: without "(feat. …)" and "- Remastered", and with the first artist only. The length must fit, or the lines would come at the wrong time.
        var all = await Get("search", ("track_name", Regex.Replace(title, @"\s+[-(\[].*$", "")), ("artist_name", artist.Split(',', ';', '&')[0].Trim()));
        return (all as JsonArray ?? []).Where(s => !string.IsNullOrEmpty((string?)s!["syncedLyrics"]) && Math.Abs(((double?)s["duration"] ?? 0) - length) <= 2.5)
            .OrderBy(s => Math.Abs((double)s!["duration"]! - length)).Select(s => (string?)s!["syncedLyrics"]).FirstOrDefault();
    }

    /// "[01:02.50] text", in the order they are sung.
    internal static Line[] Parse(string text) => [.. text.Split('\n').SelectMany(l => Regex.Matches(l, @"\[(\d+):(\d+(?:\.\d+)?)\]") is { Count: > 0 } times
        ? times.Select(t => new Line(int.Parse(t.Groups[1].Value) * 60 + double.Parse(t.Groups[2].Value, CultureInfo.InvariantCulture), l[(times[^1].Index + times[^1].Length)..].Trim())) : []).OrderBy(l => l.At)];

    internal static Bitmap Picture(string line, string next, string before, double sung, LyricsLook look, float scale, float most, bool moving, Color accent)
    {
        var bright = ControlPaint.Light(accent, .35f);
        var ink = look.Color != "" ? ColorTranslator.FromHtml(look.Color) : look.Look == "color" && accent.GetBrightness() > .62 ? Color.Black : Color.White;
        var name = look.Font == "" ? "Segoe UI Semibold" : look.Font;
        using var big = new Font(name, look.Size * scale, GraphicsUnit.Pixel);
        using var small = new Font(look.Font == "" ? "Segoe UI" : name, look.Size * .68f * scale, GraphicsUnit.Pixel);
        using var help = new Font("Segoe UI", 13 * scale, GraphicsUnit.Pixel);
        using var middle = new StringFormat(StringFormat.GenericTypographic) { Alignment = StringAlignment.Center };
        using var probe = new Bitmap(1, 1);
        using var measure = Graphics.FromImage(probe);
        var rows = new[] { (before, small, 120), (line, big, 255), (next, small, 165), (moving ? Tip : "", help, 210) }.Where(r => r.Item1 != "").Select(r => (Text: r.Item1, Font: r.Item2, Alpha: r.Item3, Size: measure.MeasureString(r.Item1, r.Item2, new SizeF(most, 9999), middle))).ToList();
        var (margin, gap) = (look.Size * .6f * scale, look.Size * .12f * scale);
        var field = look.Look is "dark" or "color";
        var (b, g) = Canvas(Math.Max(1, rows.Select(r => r.Size.Width).DefaultIfEmpty().Max()) + 2 * margin + 4 * scale, rows.Sum(r => r.Size.Height) + gap * Math.Max(0, rows.Count - 1) + 2 * margin, clicks: moving);
        using (g)
        {
            if (field || moving)
            {
                using var shape = Round(new(scale, scale, b.Width - 1 - 2 * scale, b.Height - 1 - 2 * scale), 14 * scale);
                using var back = new SolidBrush(look.Look == "color" ? accent : Color.FromArgb(look.Look == "dark" ? 205 : 130, 12, 12, 15));
                g.FillPath(back, shape);
                using var rim = new Pen(bright, 2 * scale);
                if (moving) g.DrawPath(rim, shape);
            }
            var top = margin;
            foreach (var r in rows)
            {
                using var letters = new GraphicsPath();
                letters.AddString(r.Text, r.Font.FontFamily, (int)r.Font.Style, r.Font.Size, new RectangleF(margin, top, b.Width - 2 * margin, r.Size.Height + r.Font.Size), middle);
                Rim(g, letters, look, r.Font.Size, r.Alpha, bright);
                using Brush brush = look.Look == "xmas" && r.Font == big ? Snowed(top, r.Font.GetHeight(g), look.Color == "" ? Color.FromArgb(255, 82, 100) : ink) : new SolidBrush(Color.FromArgb(r.Alpha, ink));
                g.FillPath(brush, letters);
                if (look.Look == "karaoke" && r.Font == big && sung > 0)
                {
                    // Row by row, if the line is so long that it wraps.
                    using var done = new SolidBrush(bright);
                    var (box, tall) = (letters.GetBounds(), r.Font.GetHeight(g));
                    var parts = Math.Max(1, (int)Math.Round(r.Size.Height / tall));
                    for (var i = 0; i < parts; i++)
                    {
                        var part = (float)Math.Clamp(sung * parts - i, 0, 1);
                        g.SetClip(new RectangleF(box.X, top + i * tall, box.Width * part, tall));
                        g.FillPath(done, letters);
                    }
                    g.ResetClip();
                }
                // On the first letter, unless the line before is in the way.
                var hat = look.Size * .85f * scale;
                if (r.Font == big && Winter.On && (top == margin || before.Length < line.Length * .8)) Winter.Hat(g, letters.GetBounds().X - hat * .42f, top - hat * .44f, hat);
                top += r.Size.Height + gap;
            }
        }
        return b;
    }

    /// White on top, the color below, in every row of a long line.
    static LinearGradientBrush Snowed(float top, float row, Color color) => new(new PointF(0, top), new PointF(0, top + row), Color.White, color)
        { InterpolationColors = new() { Colors = [Color.White, Color.White, color, color], Positions = [0, .5f, .62f, 1] } };
}
