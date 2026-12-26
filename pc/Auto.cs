using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace S1xDeck;

/// When something happens, a list of actions runs, as if a button had been pressed.
static class Auto
{
    /// What a rule can wait for. The first ones come from Twitch, "gift" only from a test or a button, because TikTok tells no other program.
    public static readonly string[] Types = [.. Stage.Types, "chat", "live", "offline", "scene", "countdown", "game"];
    static JsonArray Rules => Store.Cur.Rules ?? [];
    static readonly Dictionary<string, DateTime> ran = [];

    public static object State => new { t = "rules", list = Rules };

    public static void Set(JsonArray list)
    {
        static string Text(JsonNode? n, int most) => (n as JsonValue)?.TryGetValue<string>(out var s) == true ? s[..Math.Min(s.Length, most)] : "";
        static double Number(JsonNode? n, double other) => (n as JsonValue)?.TryGetValue<double>(out var d) == true && double.IsFinite(d) ? d : other;
        var clean = new JsonArray([.. list.Take(60).OfType<JsonObject>().Where(r => Types.Contains(Text(r["type"], 20))).Select(r => (JsonNode)new JsonObject
        {
            ["id"] = Text(r["id"], 40), ["on"] = (r["on"] as JsonValue)?.TryGetValue<bool>(out var on) != true || on, ["type"] = Text(r["type"], 20), ["least"] = Math.Clamp(Number(r["least"], 1), 1, 1e6), ["text"] = Text(r["text"], 200),
            ["pause"] = Math.Clamp(Number(r["pause"], 3), 0, 3600), ["actions"] = new JsonArray([.. (r["actions"] as JsonArray ?? []).Take(30).OfType<JsonObject>().Select(a => (JsonNode)a.DeepClone())]),
        })]);
        Store.Set(c => c with { Rules = clean });
        Server.Broadcast(State);
    }

    public static void Start() => Stage.Heard += h => Happened(h.Type, Math.Max(1, h.Amount), h.Item != "" ? h.Item : h.Text, h.Name, h.Item);

    /// text: what a rule may ask for, such as the message or the name of the scene.
    public static void Happened(string type, int amount, string text, string name = "", string item = "")
    {
        foreach (var r in Rules.OfType<JsonObject>().Where(r => (string?)r["type"] == type && (bool?)r["on"] == true).ToList())
        {
            var wanted = (string?)r["text"] ?? "";
            if (type is "bits" or "subgift" or "raid" or "gift" && amount < (double)r["least"]!) continue;
            // A command in the chat stands at the beginning. Everything else has to be the same.
            if (type == "chat" ? wanted == "" || !(text + " ").StartsWith(wanted + " ", StringComparison.OrdinalIgnoreCase) : wanted != "" && !text.Equals(wanted, StringComparison.OrdinalIgnoreCase)) continue;
            var id = (string)r["id"]!;
            lock (ran) { if (ran.TryGetValue(id, out var last) && DateTime.UtcNow - last < TimeSpan.FromSeconds((double)r["pause"]!)) continue; ran[id] = DateTime.UtcNow; }
            Run(r, amount, name, item, type == "chat" ? text[Math.Min(text.Length, wanted.Length)..].Trim() : text);
        }
    }

    public static void Test(string id) { if (Rules.OfType<JsonObject>().FirstOrDefault(r => (string?)r["id"] == id) is { } r) Run(r, (int)Math.Max((double)r["least"]!, 1), "Lena", Program.Text("Rose", "Rose"), Program.Text("Das ist nur ein Test.", "This is only a test.")); }

    static void Run(JsonObject rule, int amount, string name, string item, string text) => _ = Task.Run(async () =>
    {
        var actions = new List<JsonNode>();
        foreach (var a in rule["actions"]!.AsArray().OfType<JsonObject>())
        {
            var type = (string?)a["type"];
            // Viewers must never be able to end a stream or send everybody away.
            if ((string?)rule["type"] == "chat" && (type == "stream" || type == "twitch" && (string?)a["mode"] == "raid")) { Server.Broadcast(new { t = "toast", text = "Live gehen, Live beenden und Raid kann niemand über den Chat auslösen." }); continue; }
            var copy = a.DeepClone();
            // What strangers write goes only where it is read out or sent, never into keys, links or programs.
            if (type is "speak" || type == "twitch" && (string?)a["mode"] == "say")
                copy["text"] = Regex.Replace((string?)a["text"] ?? "", @"\{(name|amount|item|text)\}", m => m.Groups[1].Value switch { "name" => name, "amount" => amount.ToString(), "item" => item, _ => text });
            actions.Add(copy);
        }
        try { await Actions.All(actions, ""); }
        catch (Exception e) { Server.Broadcast(new { t = "toast", text = e.Message }); }
        finally { Server.BroadcastState(); }
    });
}
