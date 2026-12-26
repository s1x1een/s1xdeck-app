using System.Net.WebSockets;
using System.Text;
using System.Text.Json.Nodes;

namespace S1xDeck;

record ChatSettings(string Twitch = "", string YouTube = "", string TikTok = "", bool On = false, string SignedIn = "", int Size = 26, int Seconds = 0);

/// One chat out of up to three. Twitch lets everyone read along, YouTube and TikTok are read in a browser window (ChatBrowser).
static class Chat
{
    static readonly string twitch = Environment.GetEnvironmentVariable("S1XDECK_TWITCH") ?? "wss://irc-ws.chat.twitch.tv:443"; // tests point this at a fake
    static readonly Dictionary<string, string> hints = []; // platform → what is missing, "" when it runs
    static readonly List<JsonObject> recent = [];
    static CancellationTokenSource running = new();

    static ChatSettings Now => Store.Cur.Chat ?? new();
    public static object State
    {
        get
        {
            lock (hints) return new { on = Now.On, twitch = Now.Twitch, youtube = Now.YouTube, tiktok = Now.TikTok, size = Now.Size, seconds = Now.Seconds, hints = hints.ToDictionary() };
        }
    }
    public static object Recent { get { lock (recent) return new { t = "chat", list = recent.Select(m => m.DeepClone()).ToArray() }; } }

    public static void Hint(string platform, string text)
    {
        lock (hints) { if (hints.GetValueOrDefault(platform) == text) return; hints[platform] = text; }
        Server.BroadcastState();
    }

    /// The names as people copy them: with @, or the whole address.
    static string Clean(JsonNode? name) => ((string?)name ?? "").Trim().TrimEnd('/').Split('/').Last(p => p != "live").Split('?')[0].TrimStart('@').Trim();

    public static async Task Set(JsonNode m)
    {
        var (t, y, k) = (Clean(m["twitch"]).ToLowerInvariant(), Clean(m["youtube"]), Clean(m["tiktok"]));
        foreach (var n in new[] { t, y, k }) if (n.Length > 60 || n.Any(c => !(char.IsLetterOrDigit(c) || c is '_' or '.' or '-'))) throw new Exception($"„{n}“ ist kein gültiger Name.");
        var on = (bool?)m["on"] ?? Now.On;
        if (on && t + y + k == "") throw new Exception("Trag zuerst mindestens einen Namen ein.");
        // Another channel may belong to another account.
        var signedIn = string.Join(",", Now.SignedIn.Split(',').Where(s => s == "youtube" && y == Now.YouTube || s == "tiktok" && k == Now.TikTok));
        Store.Set(c => c with { Chat = Now with { Twitch = t, YouTube = y, TikTok = k, On = on, SignedIn = signedIn } });
        await Start();
    }

    public static void SetOverlay(int? size, int? seconds)
    {
        Store.Set(c => c with { Chat = Now with { Size = Math.Clamp(size ?? Now.Size, 12, 80), Seconds = Math.Clamp(seconds ?? Now.Seconds, 0, 600) } });
        Server.BroadcastState();
    }

    public static async Task Start()
    {
        await running.CancelAsync();
        running = new();
        lock (hints) hints.Clear();
        var (now, stop) = (Now, running.Token);
        await ChatBrowser.CloseAll();
        Server.BroadcastState();
        if (!now.On)
        {
            lock (recent) recent.Clear();
            var empty = new { t = "chat", clear = true, list = Array.Empty<string>() };
            Server.Broadcast(empty);
            Stage.Send("chat", empty);
            return;
        }
        if (now.Twitch != "") _ = Twitch(now.Twitch, stop);
        foreach (var (site, name) in new[] { ("youtube", now.YouTube), ("tiktok", now.TikTok) })
        {
            if (name == "" || stop.IsCancellationRequested) continue;
            try
            {
                if (!now.SignedIn.Contains(site))
                {
                    Hint(site, "Am PC ist ein Fenster offen: anmelden, dann „Fertig“.");
                    if (!await ChatBrowser.SignIn(site, name, stop)) continue;
                    Store.Set(c => c with { Chat = Now with { SignedIn = Now.SignedIn + "," + site } });
                }
                await ChatBrowser.Read(site, name, stop);
            }
            catch (OperationCanceledException) { return; }
            catch (Exception e) { Store.Log($"Chat {site}: {e}"); Hint(site, e.Message); }
        }
    }

    public static async Task SignInAgain(string site)
    {
        Store.Set(c => c with { Chat = Now with { On = true, SignedIn = Now.SignedIn.Replace(site, "") } });
        await Start();
    }

    /// parts: text, or {src, alt} for a picture such as an emote. mark finds the person again: the login name on Twitch, the message on the page of YouTube.
    public static void Add(string platform, string name, string? color, JsonArray parts, string mark)
    {
        var m = new JsonObject { ["id"] = Guid.NewGuid().ToString("N"), ["platform"] = platform, ["name"] = name, ["color"] = color, ["parts"] = parts, ["mark"] = mark, ["at"] = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() };
        lock (recent) { recent.Add(m); if (recent.Count > 400) recent.RemoveAt(0); }
        var said = new { t = "chat", list = new[] { m.DeepClone() } };
        Server.Broadcast(said);
        Stage.Send("chat", said);
        Poll.Heard(platform, platform == "twitch" ? mark : name, parts);
        Speech.Heard(name, parts);
        if (parts is [JsonValue only] && only.TryGetValue<string>(out var words)) Auto.Happened("chat", 1, words.Trim(), name);
    }

    /// Banning, timeouts and so on: every platform has its own view for that, and it knows whether the user may.
    public static async Task OpenPerson(string id)
    {
        JsonObject? m;
        lock (recent) m = recent.Find(m => (string?)m["id"] == id);
        if (m == null) throw new Exception("Diese Nachricht ist zu alt. Nimm eine neuere von dieser Person.");
        var (platform, name, mark) = ((string)m["platform"]!, (string)m["name"]!, (string)m["mark"]!);
        if (platform == "twitch") Program.Browse($"https://www.twitch.tv/popout/{Uri.EscapeDataString(Now.Twitch)}/viewercard/{Uri.EscapeDataString(mark)}");
        else await ChatBrowser.ShowPerson(platform, name, mark);
    }

    public static bool Known(string platform, string name, JsonArray parts)
    {
        var text = parts.ToJsonString();
        lock (recent) return recent.Any(m => (string?)m["platform"] == platform && (string?)m["name"] == name && m["parts"]!.ToJsonString() == text);
    }

    static async Task Twitch(string name, CancellationToken stop)
    {
        while (!stop.IsCancellationRequested)
        {
            Hint("twitch", "Warte auf Twitch. Stimmt der Name?");
            try
            {
                using var ws = new ClientWebSocket();
                await ws.ConnectAsync(new Uri(twitch), stop);
                Task Say(string line) => ws.SendAsync(Encoding.UTF8.GetBytes(line + "\r\n"), WebSocketMessageType.Text, true, stop);
                await Say("CAP REQ :twitch.tv/tags");
                await Say("NICK justinfan" + Random.Shared.Next(10000, 99999)); // Twitch's guest name for reading along
                await Say("JOIN #" + name);
                var buffer = new byte[16384];
                var text = new MemoryStream();
                while (ws.State == WebSocketState.Open)
                {
                    var part = await ws.ReceiveAsync(buffer, stop);
                    if (part.MessageType == WebSocketMessageType.Close) break;
                    text.Write(buffer, 0, part.Count);
                    if (!part.EndOfMessage) continue;
                    foreach (var line in Encoding.UTF8.GetString(text.ToArray()).Split("\r\n", StringSplitOptions.RemoveEmptyEntries))
                        if (line.StartsWith("PING")) await Say("PONG" + line[4..]);
                        else if (line.Contains(" 366 ")) Hint("twitch", "");
                        else if (Parse(line) is var (who, color, parts, login)) Add("twitch", who, color, parts, login);
                    text.SetLength(0);
                }
            }
            catch (OperationCanceledException) { return; }
            catch (Exception e) { Store.Log("Twitch: " + e.Message); Hint("twitch", "Twitch ist nicht erreichbar. Ich versuche es weiter."); }
            try { await Task.Delay(5000, stop); } catch (OperationCanceledException) { return; }
        }
    }

    /// "@color=#FF0000;display-name=Tom;emotes=25:0-4 :tom!tom@… PRIVMSG #channel :Kappa hi"
    internal static (string Name, string? Color, JsonArray Parts, string Login)? Parse(string line)
    {
        var tags = new Dictionary<string, string>();
        if (line.StartsWith('@'))
        {
            var end = line.IndexOf(' ');
            if (end < 0) return null;
            foreach (var t in line[1..end].Split(';')) if (t.Split('=', 2) is [var k, var v]) tags[k] = v;
            line = line[(end + 1)..];
        }
        if (line.Split(' ', 4) is not [[':', .. var from], "PRIVMSG", _, [':', .. var text]]) return null;
        if (text.StartsWith("\u0001ACTION ")) text = text[8..].TrimEnd('\u0001');
        // Twitch counts whole characters, .NET counts an emoji as two.
        var runes = text.EnumerateRunes().Select(r => r.ToString()).ToArray();
        var emotes = tags.GetValueOrDefault("emotes", "").Split('/', StringSplitOptions.RemoveEmptyEntries)
            .SelectMany(e => e.Split(':') is [var id, var spots] ? spots.Split(',').Select(s => s.Split('-')).Where(s => s.Length == 2).Select(s => (Id: id, From: int.Parse(s[0]), To: int.Parse(s[1]))) : [])
            .Where(e => e.From <= e.To && e.To < runes.Length).OrderBy(e => e.From);
        var (parts, at) = (new JsonArray(), 0);
        foreach (var e in emotes)
        {
            if (e.From < at) continue;
            if (e.From > at) parts.Add(string.Concat(runes[at..e.From]));
            parts.Add(new JsonObject { ["src"] = $"https://static-cdn.jtvnw.net/emoticons/v2/{Uri.EscapeDataString(e.Id)}/default/dark/2.0", ["alt"] = string.Concat(runes[e.From..(e.To + 1)]) });
            at = e.To + 1;
        }
        if (at < runes.Length) parts.Add(string.Concat(runes[at..]));
        var name = tags.GetValueOrDefault("display-name", "");
        return (name != "" ? name : from.Split('!')[0], tags.GetValueOrDefault("color") is ['#', ..] and { Length: 7 } c ? c : null, parts, from.Split('!')[0]);
    }
}
