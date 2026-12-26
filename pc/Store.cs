using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace S1xDeck;

record Config(string Token, bool Admin, string? Device, JsonArray Pages,
    string? Device2 = null, string? DiscordId = null, string? DiscordSecret = null, string? DiscordToken = null, int Version = 0,
    string? Lang = null, string? Accent = null, string? Background = null, ChatSettings? Chat = null, // Lang: "de", "en" or not asked yet
    string? Taskbar = null, int? TaskbarAt = null, string? Notice = null, BarStyle? BarStyle = null, // what the taskbar and the notification on the phone show, "" is nothing
    SongLook? Song = null, LyricsLook? Lyrics = null, string? Code = null, bool Cable = false, string? Picture = null, int Dim = 55, string? Winter = null, OverlaySet[]? Overlays = null, BarStyle? ScreenStyle = null,
    Window? ClaudeFive = null, Window? ClaudeWeek = null, string? Screen = null, Spot? ScreenAt = null, JsonObject? Big = null, bool CamPage = false, string? Stream = null, BarStyle? StreamStyle = null, JsonObject? Stage = null, JsonObject? StageData = null, string? TwitchApp = null, string? TwitchToken = null, JsonArray? TwitchTitles = null, JsonArray? Rules = null, Speech.Look? Speak = null, bool Warn = true); // Code: for pairing, stays the same. Picture: behind the deck, Dim: how dark in percent. Winter: "snow", "still" (nothing moves), "off", or by itself from December to February

static class Store
{
    public static readonly string Dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "s1xdeck");
    public static readonly string Media = Path.Combine(Dir, "media");
    static readonly string file = Path.Combine(Dir, "config.json");
    static readonly object gate = new();
    static readonly JsonSerializerOptions json = new() { WriteIndented = true };

    public static Config Cur { get; private set; } = null!;

    public static void Load()
    {
        Directory.CreateDirectory(Media);
        if (File.Exists(file))
        {
            try
            {
                var c = JsonSerializer.Deserialize<Config>(File.ReadAllText(file));
                if (c is { Token.Length: > 0 } && ValidPages(c.Pages))
                {
                    Cur = c;
                    HideSecrets();
                    if (c.Version >= current) return;
                    File.Copy(file, file + ".vorher", overwrite: true);
                    if (c.Version < 3) using (var before = File.Create(Deck.Before)) Deck.Save(before); // the settings offer to bring it back
                    Set(_ => c with { Version = current, Pages = WithDark(WithoutOld(c.Version < 3 ? Upgrade(c.Pages) : c.Pages)) });
                    return;
                }
            }
            catch (JsonException) { }
            // Keep the unreadable file so the user's buttons can still be rescued.
            File.Move(file, file + ".kaputt", overwrite: true);
        }
        Set(_ => new Config(RandomNumberGenerator.GetHexString(32, true), false, null, DefaultPages(), Version: current));
    }

    /// Versions before 1.5 kept them in the open, also in the copies of this file.
    static void HideSecrets()
    {
        if (!Secret.Hidden(Cur.DiscordSecret) || !Secret.Hidden(Cur.DiscordToken)) Set(c => c with { DiscordSecret = Secret.Hide(c.DiscordSecret), DiscordToken = Secret.Hide(c.DiscordToken) });
        foreach (var copy in new[] { file + ".vorher", file + ".kaputt" })
            try
            {
                if (!File.Exists(copy)) continue;
                var text = File.ReadAllText(copy);
                var clean = System.Text.RegularExpressions.Regex.Replace(text, @"(""Discord(?:Secret|Token)""\s*:\s*)""(?!dpapi:)[^""]*""", "$1null");
                if (clean != text) File.WriteAllText(copy, clean);
            }
            catch (IOException e) { Log("Kopie: " + e.Message); }
    }

    public static void Set(Func<Config, Config> change)
    {
        lock (gate)
        {
            var next = change(Cur);
            File.WriteAllText(file + ".tmp", JsonSerializer.Serialize(next, json));
            File.Move(file + ".tmp", file, overwrite: true);
            Cur = next;
        }
    }

    public static void SetLanguage(string lang) { if (lang is "de" or "en") Set(c => c with { Lang = lang }); }

    public static bool ValidPages(JsonNode? pages) =>
        pages is JsonArray { Count: > 0 } list && list.All(p =>
            p is JsonObject && p["tiles"] is JsonArray tiles && tiles.All(t =>
                t is JsonObject && t["id"] is JsonValue id && id.GetValueKind() == JsonValueKind.String
                && t["actions"] is JsonArray actions && actions.All(a => a is JsonObject)));

    static readonly HashSet<string> logged = [];

    /// Each message once per start: the sensor loop would otherwise repeat the same line every two seconds.
    public static void Log(string text)
    {
        lock (logged) if (!logged.Add(text)) return;
        try { File.AppendAllText(Path.Combine(Dir, "log.txt"), $"{DateTime.Now:s} {text}{Environment.NewLine}"); }
        catch (IOException) { }
    }

    static JsonArray DefaultPages()
    {
        using var s = typeof(Store).Assembly.GetManifestResourceStream("default.json")!;
        var pages = JsonNode.Parse(s)!.AsArray();
        try { Apps.AddTo(pages.First(p => (string?)p!["id"] == "pc")!); }
        catch (Exception e) { Log("Programme: " + e); } // never a reason not to start
        return pages;
    }

    const int current = 5;
    // The pages as versions 1.0 and 1.1 delivered them.
    static readonly HashSet<string> outdated = ["CA2DB0C790838282", "1F170AE7B5DEA3F8", "EFC76DBD2216A810",
        "F73C2D5B7598C7AE", "3423DEE988A2FC61", "4A9D493E195FE423", "F181BCE509BB9E53", "174746E43A992401", "BA3E0459AF94FED0", "88823158D6A883DB",
        "70B2EAB7DCF4EAE9", "D85927E956CD64D8", "8F3270E9154BEFCD", "26C3D8AE653CDE77", "8C698A6CC7F13130", "FC1733D2E6182B42", "E7236DA3A80E8FD9", "00ADCAA0B24CF49C"];
    // Pages that are gone, and where their buttons are now.
    static readonly Dictionary<string, string> moved = new() { ["p1"] = "live", ["p3"] = "ton", ["musik"] = "ton", ["clips"] = "live", ["p2"] = "discord" };

    /// Version 1.3 brings new pages. They come first. Old ones make room, except the pages users made or changed that have no new version.
    static JsonArray Upgrade(JsonArray mine)
    {
        var pages = DefaultPages();
        var kept = mine.Where(p => !outdated.Contains(Fingerprint(WithoutApps(p!)))).Select(p => p!.DeepClone()).ToList();
        foreach (var page in kept)
        {
            var same = pages.FirstOrDefault(p => (string?)p!["id"] == (string?)page["id"]);
            if (same == null) pages.Add(page);
            else if ((string?)page["id"] is "chat" or "pc") pages[pages.IndexOf(same)] = page; // nothing new on these
        }
        var ids = pages.Select(p => (string?)p!["id"]).ToHashSet();
        foreach (var a in pages.SelectMany(p => p!["tiles"]!.AsArray()).SelectMany(t => t!["actions"]!.AsArray()))
            if ((string?)a!["type"] == "page" && (string?)a["page"] is { } to && !ids.Contains(to) && moved.TryGetValue(to, out var now)) a["page"] = now;
        return pages;
    }

    /// 1.3.2 can switch only the screens off. The button goes below everything else on the page for the PC, unless there is one.
    static JsonArray WithDark(JsonArray pages)
    {
        var page = pages.FirstOrDefault(p => (string?)p!["id"] == "pc");
        var dark = DefaultPages().First(p => (string?)p!["id"] == "pc")!["tiles"]!.AsArray().First(t => (string?)t!["id"] == "bildschirm")!.DeepClone();
        if (page?["tiles"] is not JsonArray tiles || pages.SelectMany(p => p!["tiles"]!.AsArray()).SelectMany(t => t!["actions"]!.AsArray()).Any(a => (string?)a!["type"] == "pc" && (string?)a["name"] == "dark")) return pages;
        dark["y"] = tiles.Count == 0 ? 0 : tiles.Max(t => ((int?)t!["y"] ?? 0) + ((int?)t["h"] ?? 1));
        dark["w"] = Math.Min((int)dark["w"]!, (int?)page["cols"] ?? 4);
        tiles.Add(dark);
        return pages;
    }

    /// 1.3.0 kept the changed old pages as "Start (alt)" beside the new ones. Nobody wanted them.
    static JsonArray WithoutOld(JsonArray mine)
    {
        var pages = mine.DeepClone().AsArray();
        foreach (var old in pages.Where(p => ((string?)p!["id"])?.EndsWith("-alt") == true).ToList()) if (pages.Count > 1) pages.Remove(old);
        return pages;
    }

    /// The buttons for the programs of this PC are different everywhere.
    static JsonNode WithoutApps(JsonNode page)
    {
        var p = page.DeepClone();
        foreach (var t in p["tiles"]!.AsArray().Where(t => ((string?)t!["id"])?.StartsWith("app") == true).ToList()) p["tiles"]!.AsArray().Remove(t);
        return p;
    }

    static string Fingerprint(JsonNode? page)
    {
        static string Flat(JsonNode? n) => n switch
        {
            JsonObject o => "{" + string.Join(",", o.Select(p => p.Key + ":" + Flat(p.Value))) + "}",
            JsonArray a => "[" + string.Join(",", a.Select(Flat)) + "]",
            _ => n?.ToString() ?? "",
        };
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(Flat(page))))[..16];
    }
}
