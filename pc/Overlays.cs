using System.IO.Compression;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace S1xDeck;

/// Everything that lies over the screen and the stream, under one name. For example one for every game.
record OverlaySet(string Name, LyricsLook Lyrics, string Screen, Spot? ScreenAt, SongLook Song, BarStyle? Numbers = null, string? Stream = null, BarStyle? StreamNumbers = null);

static class Overlays
{
    const string mark = "S1X1.";
    static OverlaySet[] All => Store.Cur.Overlays ?? [];
    static OverlaySet Current(string name) => new(name, Store.Cur.Lyrics ?? new(), Store.Cur.Screen ?? "", Store.Cur.ScreenAt, Store.Cur.Song ?? new(), BarStyle.OnScreen, Store.Cur.Stream ?? "", BarStyle.InStream);
    /// Older ones know nothing about the display in the stream and leave it as it is.
    static OverlaySet Whole(OverlaySet o) => o with { Stream = o.Stream ?? Store.Cur.Stream ?? "", StreamNumbers = o.StreamNumbers ?? BarStyle.InStream };
    static OverlaySet Find(string name) => All.FirstOrDefault(o => o.Name == name) ?? throw new Exception("Dieses Overlay gibt es nicht mehr.");
    static string Clean(string name) => Regex.Replace(name, @"\p{C}", "").Trim() is { Length: > 0 } n ? n[..Math.Min(n.Length, 40)] : "Overlay";
    static string Free(string name) { var now = name; for (var i = 2; All.Any(o => o.Name == now); i++) now = $"{name} {i}"; return now; }

    /// now: the one that is on the screen exactly as it was saved.
    public static object State => new { list = All.Select(o => o.Name), now = All.FirstOrDefault(o => Whole(o) == Current(o.Name))?.Name ?? "" };

    /// The way everything is right now. The same name again: replaces it.
    public static void Save(string name)
    {
        var set = Current(Clean(name));
        Store.Set(c => c with { Overlays = All.Any(o => o.Name == set.Name) ? [.. All.Select(o => o.Name == set.Name ? set : o)] : [.. All, set] });
    }
    public static void Load(string name)
    {
        var o = Whole(Find(name));
        Store.Set(c => c with { Stream = o.Stream, StreamStyle = o.StreamNumbers, Lyrics = o.Lyrics, Screen = o.Screen, ScreenAt = o.ScreenAt, Song = o.Song, ScreenStyle = o.Numbers });
        Server.Broadcast(Song.State);
        Stage.Send("song", Song.State);
        Server.BroadcastState();
    }
    public static void Rename(string name, string to)
    {
        var set = Find(name) with { Name = Free(Clean(to)) };
        Store.Set(c => c with { Overlays = [.. All.Select(o => o.Name == name ? set : o)] });
    }
    public static void Delete(string name) => Store.Set(c => c with { Overlays = [.. All.Where(o => o.Name != name)] });

    /// Every saved one as text, for the file with the whole deck.
    public static IEnumerable<string> Codes => All.Select(o => Code(o.Name));

    /// The whole overlay as text, so it works on every PC, forever and without a server. Places are parts of the screen, since the other one may be bigger.
    public static string Code(string name)
    {
        var o = Find(name);
        var (l, s) = (o.Lyrics, o.Song);
        static JsonArray? Part(int? x, int? y)
        {
            if (x is not { } a || y is not { } b) return null;
            var screen = Screen.FromPoint(new(a, b + 1)).Bounds;
            return [Math.Round((a - screen.X) / (double)screen.Width, 4), Math.Round((b - screen.Y) / (double)screen.Height, 4)];
        }
        var all = new JsonObject
        {
            ["name"] = o.Name, ["screen"] = o.Screen, ["screenAt"] = Part(o.ScreenAt?.X, o.ScreenAt?.Y), ["lyricsAt"] = Part(l.X, l.Y),
            ["lyrics"] = new JsonObject { ["on"] = l.On, ["size"] = l.Size, ["look"] = l.Look, ["rows"] = l.Rows, ["font"] = l.Font, ["shift"] = l.Shift, ["spread"] = l.Spread, ["strong"] = l.Strong, ["soft"] = l.Soft, ["color"] = l.Color },
            ["numbers"] = JsonSerializer.SerializeToNode((o.Numbers ?? BarStyle.OnScreen).State), ["stream"] = o.Stream, ["streamNumbers"] = o.StreamNumbers == null ? null : JsonSerializer.SerializeToNode(o.StreamNumbers.State),
            ["song"] = new JsonObject { ["cover"] = s.Cover, ["title"] = s.Title, ["artist"] = s.Artist, ["bar"] = s.Bar, ["time"] = s.Time, ["look"] = s.Look, ["layout"] = s.Layout, ["hidePaused"] = s.HidePaused, ["anyPlayer"] = s.AnyPlayer },
        };
        using var small = new MemoryStream();
        using (var zip = new DeflateStream(small, CompressionLevel.SmallestSize)) zip.Write(Encoding.UTF8.GetBytes(all.ToJsonString()));
        return mark + Convert.ToBase64String(small.ToArray()).Replace('+', '-').Replace('/', '_').TrimEnd('=');
    }

    /// The code may come from anybody and with other text around it. Only known words and sizes get in. Returns the name.
    public static string Add(string text)
    {
        var broken = new Exception("Das ist kein Overlay-Code.");
        if (All.Length >= 200) throw new Exception("Es sind schon sehr viele Overlays. Lösche zuerst eins.");
        try
        {
            var code = Regex.Match(text, Regex.Escape(mark) + "([A-Za-z0-9_-]{10,8000})") is { Success: true } found ? found.Groups[1].Value.Replace('-', '+').Replace('_', '/') : throw broken;
            using var zip = new DeflateStream(new MemoryStream(Convert.FromBase64String(code.PadRight((code.Length + 3) / 4 * 4, '='))), CompressionMode.Decompress);
            var plain = new byte[16384];
            var m = JsonNode.Parse(plain.AsSpan(0, zip.ReadAtLeast(plain, plain.Length, throwOnEndOfStream: false)))!;
            static Spot? Place(JsonNode? at)
            {
                if (at is not JsonArray { Count: 2 }) return null;
                var screen = Screen.PrimaryScreen!.Bounds;
                return new(screen.X + (int)Math.Round(Math.Clamp((double)at[0]!, 0, 1) * screen.Width), screen.Y + (int)Math.Round(Math.Clamp((double)at[1]!, 0, 1) * screen.Height));
            }
            var words = Place(m["lyricsAt"]);
            var set = new OverlaySet(Free(Clean((string?)m["name"] ?? "")), new LyricsLook().With(m["lyrics"]!) with { X = words?.X, Y = words?.Y }, Taskbar.Known((string?)m["screen"] ?? ""), Place(m["screenAt"]), new SongLook().With(m["song"]!), m["numbers"] is JsonObject n ? new BarStyle("dark", 14, Icons: false).With(n) : null,
                (string?)m["stream"] is { } stream ? Taskbar.Known(stream) : null, m["streamNumbers"] is JsonObject inStream ? BarStyle.InStream.With(inStream) : null);
            Store.Set(c => c with { Overlays = [.. All, set] });
            return set.Name;
        }
        catch (Exception e) when (e is FormatException or InvalidDataException or JsonException or InvalidOperationException or NullReferenceException or OverflowException) { throw broken; }
    }
}
