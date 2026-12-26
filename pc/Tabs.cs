using System.IO.Compression;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace S1xDeck;

/// One tab of the deck to give away: as a code to paste, or as a file with its pictures and sounds.
/// Whoever gives one away tells nothing about the own PC, and whoever takes one gets only what the deck can show before it is added.
static class Tabs
{
    const string mark = "S1XT1.";
    static readonly HashSet<string> types = ["source", "scene", "mute", "stream", "record", "replay", "vcam", "dmute", "ddeaf", "dcam", "dshare", "dleave", "cam", "view", "dcamdev", "micdev", "outdev", "dsound", "mic", "volume", "sound", "stopsounds",
        "open", "text", "key", "music", "medal", "lyrics", "timer", "stage", "twitch", "watch", "panic", "speak", "filter", "transition", "studio", "overlay", "pc", "page", "claude", "wait"];
    static readonly HashSet<string> widgets = ["cpu", "cpuTemp", "gpu", "gpuTemp", "ram", "claude5", "claudeWeek", "game", "song", "live", "rec", "timer", "play", "net", "lost", "clock", "viewers", "followers", "subs", "chat", "mixer", "cams", "scenes"];

    static string Word(JsonNode? from, string key, int most = 300) => ((from as JsonObject)?[key] as JsonValue)?.TryGetValue<string>(out var v) == true ? v[..Math.Min(v.Length, most)] : "";
    static double? Number(JsonNode? from, string key) => ((from as JsonObject)?[key] as JsonValue)?.TryGetValue<double>(out var v) == true && double.IsFinite(v) ? v : null;
    static int Between(JsonNode? from, string key, int low, int high, int other) => (int)Math.Clamp(Number(from, key) ?? other, low, high);
    static bool Flag(JsonNode? from, string key) => ((from as JsonObject)?[key] as JsonValue)?.TryGetValue<bool>(out var v) == true && v;
    static string Color(JsonNode? from) => Word(from, "color") is var c && Regex.IsMatch(c, "^#[0-9a-fA-F]{6}$") ? c : "";

    /// Only what a tab may have, in the form it must have. Both ways through here: programs, devices and servers of one PC mean nothing on another.
    static JsonObject Clean(JsonNode page)
    {
        static JsonObject? Action(JsonNode? a)
        {
            var type = Word(a, "type");
            if (!types.Contains(type)) return null;
            var o = new JsonObject { ["type"] = type };
            foreach (var key in new[] { "name", "mode", "file", "target", "text", "keys", "title", "answers", "game", "gameName" }) if (Word(a, key, 2000) is { Length: > 0 } v) o[key] = v;
            foreach (var key in new[] { "volume", "seconds", "minutes", "row" }) if (Number(a, key) is { } n) o[key] = Math.Clamp(n, 0, type == "twitch" ? 129600 : 600);
            // Another program could be anything. Links stay.
            if (type == "open" && !Regex.IsMatch(Word(o, "target"), "^https?://", RegexOptions.IgnoreCase)) o["target"] = "";
            if (type is "cam" or "view" or "dcamdev" && Word(o, "name") is not ("" or "next" or "now")) o["name"] = type switch { "cam" => "", "view" => "now", _ => "next" };
            if (type == "stage") o["name"] = ""; // everybody has other overlays
            if (type is "micdev" or "outdev" or "mic" or "page") o[type == "page" ? "page" : "name"] = "";
            if (type == "dsound" && !Word(o, "name").StartsWith("0/")) o["name"] = "";
            return o;
        }
        var tiles = new JsonArray();
        foreach (var t in (page["tiles"] as JsonArray ?? []).Take(500))
        {
            if (t is not JsonObject) continue;
            var o = new JsonObject
            {
                ["x"] = Between(t, "x", 0, 39, 0), ["y"] = Between(t, "y", 0, 999, 0), ["w"] = Between(t, "w", 1, 40, 1), ["h"] = Between(t, "h", 1, 40, 1), ["label"] = Word(t, "label", 60), ["icon"] = Word(t, "icon", 30), ["color"] = Color(t),
                ["widget"] = widgets.Contains(Word(t, "widget")) ? Word(t, "widget") : "", ["actions"] = new JsonArray([.. (t["actions"] as JsonArray ?? []).Take(30).Select(Action).OfType<JsonNode>()]),
            };
            if (Flag(t, "hold")) o["hold"] = true;
            if (Flag(t, "small")) o["small"] = true;
            if (Flag(t, "knob")) o["knob"] = true;
            static JsonArray Actions(JsonNode? list) => new([.. (list as JsonArray ?? []).Take(30).Select(Action).OfType<JsonNode>()]);
            foreach (var way in new[] { "twice", "long" }) if (t[way] is JsonArray { Count: > 0 } more) o[way] = Actions(more);
            if (t["two"] is JsonObject two) o["two"] = new JsonObject { ["label"] = Word(two, "label", 60), ["icon"] = Word(two, "icon", 30), ["color"] = Color(two), ["image"] = Word(two, "image", 120), ["actions"] = Actions(two["actions"]) };
            foreach (var key in new[] { "image", "fader" }) if (Word(t, key, 120) is { Length: > 0 } v) o[key] = v;
            foreach (var key in new[] { "hide", "order" }) if (t[key] is JsonArray list) o[key] = new JsonArray([.. list.Take(60).OfType<JsonValue>().Select(v => v.TryGetValue<string>(out var s) ? s : "").Where(s => s is { Length: > 0 and < 120 }).Select(s => (JsonNode)s)]);
            tiles.Add(o);
        }
        return new() { ["name"] = Word(page, "name", 24) is { Length: > 0 } name ? name : "Seite", ["icon"] = Word(page, "icon", 24), ["color"] = Color(page), ["cols"] = Between(page, "cols", 1, 40, 4), ["tiles"] = tiles };
    }

    static JsonNode Find(string id) => Store.Cur.Pages.FirstOrDefault(p => (string?)p!["id"] == id) ?? throw new Exception("Diese Seite gibt es nicht mehr.");

    /// Without pictures and sounds, those need the file.
    public static (string Name, string Code) Code(string id)
    {
        var page = Clean(Find(id));
        foreach (var t in page["tiles"]!.AsArray())
        {
            t!.AsObject().Remove("image");
            (t["two"] as JsonObject)?.Remove("image");
            foreach (var a in Deck.Actions(t)) a.Remove("file");
            foreach (var (key, plain) in new[] { ("w", "1"), ("h", "1"), ("label", ""), ("icon", ""), ("color", ""), ("widget", "") }) if (t[key]!.ToString() == plain) t.AsObject().Remove(key); // shorter
        }
        using var small = new MemoryStream();
        using (var zip = new DeflateStream(small, CompressionLevel.SmallestSize)) zip.Write(Encoding.UTF8.GetBytes(page.ToJsonString()));
        return (Word(page, "name"), mark + Convert.ToBase64String(small.ToArray()).Replace('+', '-').Replace('/', '_').TrimEnd('='));
    }

    public static JsonObject Read(string text)
    {
        var broken = new Exception("Das ist kein Code für eine Seite.");
        try
        {
            var code = Regex.Match(text, Regex.Escape(mark) + "([A-Za-z0-9_-]{10,200000})") is { Success: true } found ? found.Groups[1].Value.Replace('-', '+').Replace('_', '/') : throw broken;
            using var zip = new DeflateStream(new MemoryStream(Convert.FromBase64String(code.PadRight((code.Length + 3) / 4 * 4, '='))), CompressionMode.Decompress);
            var plain = new byte[2 << 20];
            return Clean(JsonNode.Parse(plain.AsSpan(0, zip.ReadAtLeast(plain, plain.Length, throwOnEndOfStream: false)))!);
        }
        catch (Exception e) when (e is FormatException or InvalidDataException or JsonException or InvalidOperationException or NullReferenceException) { throw broken; }
    }

    public static string Save(string id, Stream to)
    {
        var page = Clean(Find(id));
        foreach (var (t, i) in page["tiles"]!.AsArray().Select((t, i) => (t!, i))) t["id"] = "t" + i; // every saved button has one
        Deck.Pack(to, new JsonObject { ["s1xtab"] = 1, ["page"] = page.DeepClone() }, Deck.Media([page]));
        return Word(page, "name");
    }

    public static JsonObject Load(Stream from, ICollection<string> kinds)
    {
        var (all, names) = Deck.Unpack(from, kinds, d => d["s1xtab"] != null && d["page"] is JsonObject ? [d["page"]!.DeepClone()] : null, "Das ist keine gespeicherte Seite.");
        var page = Clean(all["page"]!);
        Deck.Rename([page], names);
        return page;
    }
}
