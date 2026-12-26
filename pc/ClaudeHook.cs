using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace S1xDeck;

/// Adds or removes our PermissionRequest hook in Claude Code's user settings.
static class ClaudeHook
{
    public static readonly string Dir = Environment.GetEnvironmentVariable("CLAUDE_CONFIG_DIR") is { Length: > 0 } dir ? dir
        : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".claude");
    static readonly string file = Path.Combine(Dir, "settings.json");
    static readonly string marker = $"127.0.0.1:{Server.Port}/claude";

    public static bool On { get; private set; } = File.Exists(file) && File.ReadAllText(file).Contains(marker + "?");

    public static JsonObject? Settings()
    {
        try { return File.Exists(file) ? JsonNode.Parse(File.ReadAllText(file)) as JsonObject : null; } catch (JsonException) { return null; }
    }

    /// Keeps a copy, and touches nothing it cannot read.
    public static void Change(Action<JsonObject> change)
    {
        var root = Settings() ?? (File.Exists(file) ? throw new Exception($"Claudes Einstellungen sind nicht lesbar, ich habe nichts geändert: {file}") : new JsonObject());
        change(root);
        if (File.Exists(file)) File.Copy(file, file + ".s1xdeck-backup", overwrite: true);
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        File.WriteAllText(file, root.ToJsonString(new() { WriteIndented = true, Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping }));
    }

    public static void Set(bool on)
    {
        Change(root =>
        {
            root["hooks"] ??= new JsonObject();
            root["hooks"]!["PermissionRequest"] ??= new JsonArray();
            var list = root["hooks"]!["PermissionRequest"]!.AsArray();
            foreach (var old in list.Where(e => e!.ToJsonString().Contains(marker + "?")).ToList()) list.Remove(old);
            if (on) list.Add(Entry());
        });
        On = on;
    }

    public static JsonNode Entry() => new JsonObject
    {
        ["hooks"] = new JsonArray(new JsonObject { ["type"] = "http", ["url"] = $"http://{marker}?t={Store.Cur.Token}", ["timeout"] = 600 }),
    };
}
