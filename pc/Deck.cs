using System.IO.Compression;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace S1xDeck;

/// The whole deck in one file, to use it on another PC: pages, pictures, sounds, colors and overlays. No token, no sign-ins.
static class Deck
{
    /// The deck from before the last loading.
    public static readonly string Before = Path.Combine(Store.Dir, "deck-vorher.s1xdeck");

    /// All a button can do: when it is tapped, tapped twice, held down, and in its second state.
    public static IEnumerable<JsonObject> Actions(JsonNode tile) => new[] { tile["actions"], tile["twice"], tile["long"], (tile["two"] as JsonObject)?["actions"] }.OfType<JsonArray>().SelectMany(a => a).OfType<JsonObject>();

    static IEnumerable<(JsonObject In, string Key)> Files(JsonArray pages) =>
        from tile in pages.SelectMany(p => p!["tiles"]!.AsArray())
        from place in Actions(tile!).Where(a => (string?)a["type"] == "sound").Select(a => (a, "file")).Append((tile!.AsObject(), "image")).Concat(tile["two"] is JsonObject two ? [(two, "image")] : [])
        where place.Item1[place.Item2] is JsonValue v && v.TryGetValue<string>(out var name) && name != ""
        select place;

    public static IEnumerable<string> Media(JsonArray pages) => Files(pages).Select(f => Path.GetFileName((string)f.In[f.Key]!));

    public static void Pack(Stream to, JsonObject what, IEnumerable<string> media)
    {
        using var zip = new ZipArchive(to, ZipArchiveMode.Create, leaveOpen: true);
        using (var w = new StreamWriter(zip.CreateEntry("deck.json").Open())) w.Write(what.ToJsonString());
        foreach (var name in media.Where(n => n != "").Distinct())
            if (File.Exists(Path.Combine(Store.Media, name))) zip.CreateEntryFromFile(Path.Combine(Store.Media, name), "media/" + name);
    }

    /// The file may come from anybody. pages: finds them in it, null if it is something else. Back come its content and what its pictures and sounds are called here now.
    public static (JsonNode Deck, Dictionary<string, string> Names) Unpack(Stream from, ICollection<string> types, Func<JsonNode, JsonArray?> pages, string otherwise)
    {
        var broken = new Exception(otherwise);
        JsonNode? deck;
        var files = new Dictionary<string, byte[]>();
        try
        {
            using var zip = new ZipArchive(from, ZipArchiveMode.Read);
            byte[] Read(ZipArchiveEntry? e, int most)
            {
                if (e == null) throw broken;
                using var s = e.Open();
                using var all = new MemoryStream();
                var part = new byte[81920];
                for (int n; (n = s.Read(part)) > 0; all.Write(part, 0, n)) if (all.Length + n > most) throw new Exception("In dem Deck ist eine Datei zu groß.");
                return all.ToArray();
            }
            deck = JsonNode.Parse(Read(zip.GetEntry("deck.json"), 20 << 20));
            if (deck is not JsonObject || pages(deck)?.DeepClone() is not JsonArray list || !Store.ValidPages(list)) throw broken;
            foreach (var name in Files(list).Select(f => (string)f.In[f.Key]!).Append(Behind(deck)).Concat(Stage.Media(deck["stage"])).Where(n => n != "").Distinct())
                if (name.IndexOfAny(Path.GetInvalidFileNameChars()) < 0 && types.Contains(Path.GetExtension(name).ToLowerInvariant()) && zip.GetEntry("media/" + name) is { } e) files[name] = Read(e, 100 << 20);
        }
        catch (Exception e) when (e is InvalidDataException or System.Text.Json.JsonException or InvalidOperationException) { throw broken; }
        return (deck, files.ToDictionary(f => f.Key, f => Keep(f.Key, f.Value)));
    }

    public static void Rename(JsonArray pages, Dictionary<string, string> names) { foreach (var (at, key) in Files(pages)) if (names.TryGetValue((string)at[key]!, out var now)) at[key] = now; }

    public static void Save(Stream to)
    {
        var c = Store.Cur;
        Pack(to, new JsonObject { ["s1xdeck"] = 1, ["pages"] = c.Pages.DeepClone(), ["accent"] = c.Accent, ["background"] = c.Background, ["picture"] = c.Picture, ["dim"] = c.Dim, ["overlays"] = new JsonArray([.. Overlays.Codes.Select(o => (JsonNode)o!)]), ["stage"] = c.Stage?.DeepClone() }, Media(c.Pages).Append(c.Picture ?? "").Concat(Stage.Media(c.Stage)));
    }

    /// Replaces the deck.
    public static void Load(Stream from, ICollection<string> types)
    {
        var (deck, names) = Unpack(from, types, d => d["s1xdeck"] != null ? d["pages"] as JsonArray : null, "Das ist kein gespeichertes Deck.");
        using (var f = File.Create(Before + ".tmp")) Save(f);
        var pages = deck["pages"]!.DeepClone().AsArray();
        Rename(pages, names);
        string? Color(string key) => (deck[key] as JsonValue)?.TryGetValue<string>(out var v) == true && Regex.IsMatch(v, "^#[0-9a-f]{6}$") ? v : null;
        Store.Set(c => c with { Pages = pages, Accent = Color("accent"), Background = Color("background"), Picture = names.GetValueOrDefault(Behind(deck)), Dim = Math.Clamp((deck["dim"] as JsonValue)?.TryGetValue<int>(out var dim) == true ? dim : 55, 0, 90) });
        // Added to those that are here. The same one again, as after bringing a deck back, is not needed twice.
        var known = Overlays.Codes.ToHashSet();
        foreach (var o in (deck["overlays"] as JsonArray ?? []).Take(200)) if (o is JsonValue v && v.TryGetValue<string>(out var code) && !known.Contains(code)) try { Overlays.Add(code); } catch (Exception e) { Store.Log("Overlay: " + e.Message); }
        Stage.Import(deck["stage"], names);
        File.Move(Before + ".tmp", Before, overwrite: true);
    }

    static string Behind(JsonNode deck) => (deck["picture"] as JsonValue)?.TryGetValue<string>(out var v) == true ? v : "";

    /// Never overwrites: another file of the same name may belong to something else.
    static string Keep(string name, byte[] content)
    {
        var now = name;
        for (var i = 2; File.Exists(Path.Combine(Store.Media, now)); i++)
        {
            if (File.ReadAllBytes(Path.Combine(Store.Media, now)).AsSpan().SequenceEqual(content)) return now;
            now = $"{Path.GetFileNameWithoutExtension(name)} {i}{Path.GetExtension(name)}";
        }
        File.WriteAllBytes(Path.Combine(Store.Media, now), content);
        return now;
    }
}
