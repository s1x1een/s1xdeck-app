using Microsoft.AspNetCore.Http;
using System.Collections.Concurrent;
using System.Net;
using System.Net.WebSockets;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using System.Threading.Channels;

namespace S1xDeck;

/// Something that happened on a platform. Type: follow, sub, subgift, bits, raid or gift.
record Happening(string Type, string Name, int Amount = 0, string Item = "", string Text = "", string Site = "twitch");

/// The overlays for the stream. Each one is a page of its own that OBS shows as a browser source.
/// The pages can only be reached from this PC. Their addresses hold no key, and nobody can change anything through them.
static class Stage
{
    // ---------- who looks ----------

    sealed class Viewer(string what) { public readonly string What = what; public readonly Channel<byte[]> Out = Channel.CreateBounded<byte[]>(new BoundedChannelOptions(200) { FullMode = BoundedChannelFullMode.DropOldest }); }
    static readonly ConcurrentDictionary<Viewer, byte> viewers = new();
    static readonly string[] hosts = [$"127.0.0.1:{Server.Port}", $"localhost:{Server.Port}"];

    /// Only this PC, and there only our own pages: no website that is open in a browser here may listen, not even one that bent its own name to this address.
    public static bool FromHere(HttpContext c) => IPAddress.IsLoopback(c.Connection.RemoteIpAddress!) && c.Connection.LocalPort == Server.Port && hosts.Contains(c.Request.Host.Value)
        && c.Request.Headers.Origin.ToString() is var from && (from == "" || hosts.Any(h => from == "http://" + h));

    /// what: "chat", "song", "numbers" or the id of an overlay. They only listen.
    public static async Task Connect(HttpContext http)
    {
        if (!FromHere(http)) { http.Response.StatusCode = 404; return; }
        if (!http.WebSockets.IsWebSocketRequest) { http.Response.StatusCode = 400; return; }
        using var ws = await http.WebSockets.AcceptWebSocketAsync();
        var me = new Viewer(http.Request.Query["w"].ToString());
        viewers[me] = 0;
        void Say(object m) => me.Out.Writer.TryWrite(JsonSerializer.SerializeToUtf8Bytes(m));
        Say(Look);
        if (me.What == "chat") Say(Chat.Recent);
        else if (me.What == "song") Say(Song.State);
        else if (me.What == "numbers") Say(Numbers);
        else if (me.What == "lyrics") Lyrics.Again();
        else Say(Whole(me.What));
        var writer = Task.Run(async () => { await foreach (var m in me.Out.Reader.ReadAllAsync()) await ws.SendAsync(m, WebSocketMessageType.Text, true, default); });
        try { var nothing = new byte[256]; while ((await ws.ReceiveAsync(nothing, default)).MessageType != WebSocketMessageType.Close) { } }
        catch (WebSocketException) { }
        finally { viewers.TryRemove(me, out _); me.Out.Writer.Complete(); }
        try { await writer; } catch (Exception e) when (e is WebSocketException or ObjectDisposedException) { }
    }

    public static bool Watched(string what) => viewers.Keys.Any(v => v.What == what);
    public static void Send(string what, object m)
    {
        if (viewers.Keys.All(v => v.What != what)) return;
        var bytes = JsonSerializer.SerializeToUtf8Bytes(m);
        foreach (var v in viewers.Keys) if (v.What == what) v.Out.Writer.TryWrite(bytes);
    }

    static object Look => new { t = "state", look = new { accent = Store.Cur.Accent, winter = Winter.Now }, chat = new { size = Store.Cur.Chat?.Size ?? 26, seconds = Store.Cur.Chat?.Seconds ?? 0 } };
    static object Numbers => new { t = "numbers", numbers = Taskbar.StreamParts, stream = Taskbar.Stream };
    static string looked = "";
    /// Every two seconds. Says only what has changed, so an overlay costs nothing while nothing happens.
    public static void Tick()
    {
        Send("numbers", Numbers);
        var now = JsonSerializer.Serialize(Look);
        if (now == looked) return;
        looked = now;
        foreach (var v in viewers.Keys) v.Out.Writer.TryWrite(JsonSerializer.SerializeToUtf8Bytes(Look));
    }

    // ---------- what an overlay may be ----------

    /// One setting: its name, and what makes of anything a value it may have.
    record Field(string Key, Func<JsonNode?, JsonNode> Clean);
    static string? Text(JsonNode? n) => (n as JsonValue)?.TryGetValue<string>(out var s) == true ? s : null;
    static double? Count(JsonNode? n) => (n as JsonValue)?.TryGetValue<double>(out var d) == true && double.IsFinite(d) ? d : null;
    static Field Txt(string key, string other, int most) => new(key, n => Regex.Replace(Text(n) ?? other, @"[\p{Cc}-[\n]]", "") is var s && s.Length > most ? s[..most] : s);
    static Field Num(string key, double other, double low, double high) => new(key, n => Math.Clamp(Count(n) ?? other, low, high));
    static Field Yes(string key, bool other) => new(key, n => (n as JsonValue)?.TryGetValue<bool>(out var b) == true ? b : other);
    static Field Col(string key, string other = "") => new(key, n => Text(n) is { } c && Regex.IsMatch(c, "^(#[0-9a-f]{6})?$") ? c : other);
    static Field One(string key, params string[] all) => new(key, n => Text(n) is { } s && all.Contains(s) ? s : all[0]);
    /// A picture or sound of the deck, or one of the sounds that come along ("s:bell").
    static Field Med(string key, string other = "") => new(key, n => Text(n) is { } f ? f.StartsWith("s:") ? Regex.Replace(f, "[^a-z:]", "") : Path.GetFileName(f) : other);
    static Field Row(string key, int most, JsonArray other, params Field[] fields) => new(key, n => new JsonArray([.. (n as JsonArray ?? other).Take(most).Select(r => (JsonNode)Clean(fields, r))]));

    static JsonObject Clean(IEnumerable<Field> fields, JsonNode? from) => new(fields.Select(f => KeyValuePair.Create(f.Key, (JsonNode?)f.Clean((from as JsonObject)?[f.Key]))));

    static string T(string german, string english) => Program.Text(german, english);
    static JsonArray List(params object[] rows) => JsonSerializer.SerializeToNode(rows)!.AsArray();
    static readonly string[] sites = ["twitch", "youtube", "tiktok", "instagram", "discord", "x", "kick", "web"];
    public static readonly string[] Types = ["follow", "sub", "subgift", "bits", "raid", "gift"];

    /// Everything one can set, by kind. The words are only what a new one starts with.
    static Field[] Fields(string kind) => [
        Txt("name", "", 40), One("font", LyricsLook.Fonts), Num("size", kind switch { "alerts" => 40, "countdown" => 60, "last" or "social" => 34, _ => 30 }, 10, 160), Col("color"), Col("accent"),
        One("back", kind is "alerts" or "goal" or "counter" or "last" or "social" or "poll" ? ["dark", "none", "light", "glass", "color"] : ["none", "dark", "light", "glass", "color"]), Num("round", 14, 0, 60),
        One("anim", "pop", "slide", "fade", "bounce", "flip", "none"), One("align", kind is "alerts" or "countdown" ? ["center", "left", "right"] : ["left", "center", "right"]),
        .. kind switch
        {
            "alerts" => new[] { Num("seconds", 6, 2, 30), Num("volume", 70, 0, 100), new Field("types", n => new JsonArray([.. Types.Select(type => (JsonNode)Alert(type, (n as JsonArray)?.FirstOrDefault(a => Text((a as JsonObject)?["type"]) == type)))])) },
            "goal" => [One("what", "follower", "subs", "likes", "own"), Txt("title", T("Ziel", "Goal"), 60), Num("goal", 100, 1, 1e9), One("style", "bar", "ring"), Yes("count", true)],
            "countdown" => [Txt("text", T("Stream startet gleich", "Starting soon"), 80), Txt("end", T("Gleich geht’s los!", "Here we go!"), 80), Num("minutes", 5, .1, 1440), Txt("scene", "", 200), Yes("idle", true)],
            "counter" => [Row("rows", 6, List(new { label = T("Tode", "Deaths"), rule = "plain" }), Txt("label", T("Zähler", "Counter"), 30), One("rule", "plain", "win", "loss", "streak"))],
            "last" => [Yes("follower", true), Yes("sub", true), Yes("gift", true), One("style", "rows", "line", "turn"), Num("seconds", 8, 3, 60)],
            "wheel" => [Row("rows", 24, List(new { text = "1" }, new { text = "2" }, new { text = "3" }, new { text = T("Niete", "Nothing") }, new { text = "5" }, new { text = "Joker" }), Txt("text", "?", 30), Col("color")), Num("seconds", 6, 2, 20), Yes("hide", true)],
            "frame" => [One("style", "neon", "glass", "double", "corners", "gradient", "winter"), Num("width", 8, 2, 40), Txt("text", "", 40), Yes("move", false)],
            "social" => [Row("rows", 8, Channels(), One("site", sites), Txt("text", "", 60)), Num("seconds", 8, 3, 60)],
            "poll" => [Txt("question", T("Was spielen wir als Nächstes?", "What do we play next?"), 100), Row("rows", 6, List(new { text = "A" }, new { text = "B" }), Txt("text", "", 40)), One("source", "chat", "twitch"), Num("seconds", 60, 15, 1800), Yes("idle", true)],
            _ => [],
        }];
    static JsonObject Alert(string type, JsonNode? from) => Clean([One("type", type), Yes("on", true), Med("image"), Med("sound", type switch { "follow" => "s:bell", "raid" => "s:horn", _ => "s:coins" }), Num("least", 1, 1, 1e6),
        Txt("text", type switch
        {
            "follow" => T("{name} folgt jetzt!", "{name} is now following!"), "sub" => T("{name} hat abonniert!", "{name} subscribed!"), "subgift" => T("{name} verschenkt {amount} Subs!", "{name} gifts {amount} subs!"),
            "bits" => T("{name} schickt {amount} Bits!", "{name} sends {amount} bits!"), "raid" => T("{name} raidet mit {amount} Leuten!", "{name} raids with {amount} people!"), _ => T("{name} schickt {amount}× {item}!", "{name} sends {amount}× {item}!"),
        }, 120)], from);
    static JsonArray Channels() => Store.Cur?.Chat is { } c ? List([.. new[] { ("twitch", c.Twitch), ("youtube", c.YouTube), ("tiktok", c.TikTok) }.Where(s => s.Item2 != "").Select(s => (object)new { site = s.Item1, text = s.Item2 })]) : [];

    record Sort(string Name, string English, int Width, int Height, double X, double Y, double Tall);
    /// Width and height of its source in OBS, and where it goes: left edge, upper edge and height as parts of the picture.
    static readonly Dictionary<string, Sort> kinds = new()
    {
        ["alerts"] = new("Alerts", "Alerts", 1000, 460, .24, .06, .42), ["goal"] = new("Ziel", "Goal", 900, 170, .27, .84, .157), ["countdown"] = new("Countdown", "Countdown", 1400, 420, .13, .3, .39), ["counter"] = new("Zähler", "Counter", 520, 320, .02, .3, .296),
        ["last"] = new("Letzte Personen", "Latest people", 900, 240, .02, .03, .222), ["wheel"] = new("Glücksrad", "Wheel", 900, 900, .25, .08, .83), ["frame"] = new("Cam-Rahmen", "Camera frame", 640, 360, .65, .62, .333), ["social"] = new("Social-Leiste", "Social bar", 760, 130, .02, .86, .12), ["poll"] = new("Umfrage", "Poll", 680, 620, .02, .2, .574),
    };

    // ---------- the overlays of this user ----------

    static JsonObject All => Store.Cur.Stage ?? [];
    static JsonObject? Find(string id) => All[id] as JsonObject;
    static string Kind(string id) => Text(Find(id)?["kind"]) ?? "";
    static JsonObject Data => Store.Cur.StageData ?? [];
    public static bool Is(string id, string kind) => Kind(id) == kind;
    public static string First(string kind) => All.FirstOrDefault(o => Text(o.Value?["kind"]) == kind).Key ?? "";
    public static string Of(string id, string key) => Text(Find(id)?[key]) ?? "";

    /// For the settings. Sent when something changes, not all the time.
    public static object State => new { t = "stage", list = All.Select(o => new { id = o.Key, look = o.Value, data = Values(o.Key), url = $"http://127.0.0.1:{Server.Port}/o/{o.Key}" }), kinds = kinds.ToDictionary(k => k.Key, k => T(k.Value.Name, k.Value.English)) };
    static object Whole(string id) => new { t = "show", kind = Kind(id), look = Find(id), data = Values(id) };

    static void Keep(Func<JsonObject, JsonObject> change) => Store.Set(c => c with { Stage = change(c.Stage?.DeepClone().AsObject() ?? []) });
    static void Note(Action<JsonObject> change) => Store.Set(c => { var d = c.StageData?.DeepClone().AsObject() ?? []; change(d); return c with { StageData = d }; });
    static void Show(string id) { Send(id, Whole(id)); Server.Broadcast(State); }
    /// Only the numbers have changed, so the overlay moves them instead of starting anew.
    static void Moved(string id) { Send(id, new { t = "data", data = Values(id) }); Server.Broadcast(State); }

    public static async Task Set(JsonNode m, Action<object> answer)
    {
        var id = (string?)m["id"] ?? "";
        switch ((string?)m["do"])
        {
            case "add" when (string?)m["kind"] is { } kind && kinds.TryGetValue(kind, out var k):
                if (All.Count >= 40) throw new Exception("Es sind schon sehr viele Stream-Overlays. Lösche zuerst eins.");
                var name = T(k.Name, k.English);
                for (var i = 2; All.Any(o => Text(o.Value?["name"]) == name); i++) name = $"{T(k.Name, k.English)} {i}";
                id = kind + "-" + Convert.ToHexStringLower(System.Security.Cryptography.RandomNumberGenerator.GetBytes(3));
                var made = Clean(Fields(kind), m["look"]);
                (made["name"], made["kind"]) = (name, kind);
                Keep(all => { all[id] = made; return all; });
                answer(new { t = "stageadded", id });
                break;
            case "set" when Find(id) is { } now && m["look"] is JsonObject change:
                var next = now.DeepClone().AsObject();
                foreach (var (key, value) in change) next[key] = value?.DeepClone();
                var clean = Clean(Fields(Kind(id)), next);
                clean["kind"] = Kind(id);
                if ((string)clean["name"]! == "") clean["name"] = Text(now["name"]);
                Keep(all => { all[id] = clean; return all; });
                break;
            case "delete" when Find(id) != null:
                if (Countdown.For == id) Countdown.Set("off", 1);
                Keep(all => { all.Remove(id); return all; });
                Note(d => d.Remove(id));
                break;
            case "obs" when Find(id) is { } o && kinds.TryGetValue(Kind(id), out var place):
                if (Text(o["style"]) == "ring") place = place with { Width = 360, Height = 360, X = .02, Tall = .333, Y = .6 };
                await Obs.AddOverlay("s1xdeck " + Text(o["name"]), $"http://127.0.0.1:{Server.Port}/o/{id}", place.Width, place.Height, place.X, place.Y, place.Tall);
                return;
            case "test" when Find(id) != null: Test(id, (string?)m["type"] ?? ""); return;
            case "do" when Find(id) != null: Do(id, (string?)m["mode"] ?? "", (int?)m["row"] ?? 0); return;
            case "value" when Kind(id) == "goal" && Count(m["value"]) is { } v: Note(d => d[id] = Math.Clamp(v, 0, 1e9)); Moved(id); return;
            case "forget": Note(d => { foreach (var who in new[] { "follower", "sub", "gift" }) d.Remove(who); }); break;
            default: return;
        }
        foreach (var other in All.Select(o => o.Key)) if (other == id || Kind(other) == "last") Send(other, Whole(other));
        Server.Broadcast(State);
    }

    // ---------- values ----------

    /// Followers and subs, as soon as Twitch is connected.
    public static readonly ConcurrentDictionary<string, int> Totals = new();
    public static void Count(string what, int now)
    {
        if (Totals.TryGetValue(what, out var n) && n == now) return;
        Totals[what] = now;
        foreach (var o in All.Where(o => Text(o.Value?["what"]) == what).Select(o => o.Key).ToList()) Send(o, new { t = "data", data = Values(o) });
        Server.Broadcast(State);
    }
    static readonly Dictionary<string, (int To, string Text, long At)> spun = [];

    static object? Values(string id)
    {
        if (Find(id) is not { } o) return null;
        switch (Kind(id))
        {
            case "goal": return new { now = Text(o["what"]) is "follower" or "subs" ? Totals.TryGetValue(Text(o["what"])!, out var n) ? n : (double?)null : Count(Data[id]) ?? 0 };
            case "countdown": return new { left = Countdown.For == id ? Countdown.Left : null };
            case "counter": return new { values = Counted(id) };
            case "last": return new { follower = Data["follower"], sub = Data["sub"], gift = Data["gift"] };
            case "wheel": return new { result = spun.TryGetValue(id, out var s) && Environment.TickCount64 - s.At > 1000 * (Count(o["seconds"]) ?? 6) ? s.Text : null };
            case "poll": return Poll.State(id);
            default: return new { };
        }
    }
    static int[] Counted(string id) => [.. (Find(id)!["rows"] as JsonArray ?? []).Select((_, i) => (int)(Count((Data[id] as JsonArray)?.ElementAtOrDefault(i)) ?? 0))];

    /// What a button does with an overlay.
    public static void Do(string id, string mode, int row)
    {
        if (Find(id) is not { } o) throw new Exception("Dieses Stream-Overlay gibt es nicht mehr. Wähl im Knopf ein anderes.");
        switch (Kind(id))
        {
            case "countdown": Countdown.Set(mode is "on" or "off" or "more" ? mode : "toggle", Count(o["minutes"]) ?? 5, id); break;
            case "counter":
                var rows = (JsonArray)o["rows"]!;
                var now = Counted(id);
                string Rule(int i) => Text(rows[i]!["rule"]) ?? "";
                if (mode == "resetall") now = new int[now.Length];
                else if (row >= 0 && row < now.Length)
                {
                    var by = mode == "minus" ? -1 : 1;
                    if (mode == "reset") now[row] = 0;
                    else
                    {
                        now[row] = Math.Clamp(now[row] + by, 0, 999999);
                        // Wins and losses carry the streak beside them.
                        for (var i = 0; i < now.Length; i++) if (Rule(i) == "streak" && i != row) now[i] = Rule(row) == "loss" && by > 0 ? 0 : Rule(row) == "win" ? Math.Max(0, now[i] + by) : now[i];
                    }
                }
                Note(d => d[id] = JsonSerializer.SerializeToNode(now));
                break;
            case "goal" when Text(o["what"]) is "own" or "likes":
                Note(d => d[id] = mode == "reset" ? 0 : Math.Clamp((Count(Data[id]) ?? 0) + (mode == "minus" ? -1 : 1) * Math.Max(1, row), 0, 1e9));
                break;
            case "goal": throw new Exception("Dieses Ziel zählt Twitch von selbst. Zum Zählen per Knopf stell es auf „Eigenes Ziel“.");
            case "wheel":
                var fields = (JsonArray)o["rows"]!;
                if (fields.Count < 2) throw new Exception("Das Glücksrad braucht mindestens zwei Felder.");
                var length = 1000 * (Count(o["seconds"]) ?? 6);
                if (spun.TryGetValue(id, out var last) && Environment.TickCount64 - last.At < length) throw new Exception("Das Glücksrad dreht sich noch.");
                var to = System.Security.Cryptography.RandomNumberGenerator.GetInt32(fields.Count);
                spun[id] = (to, Text(fields[to]!["text"])!, Environment.TickCount64);
                Send(id, new { t = "spin", to });
                _ = Task.Delay((int)length + 200).ContinueWith(_ => { Server.Broadcast(State); Server.Broadcast(new { t = "toast", text = "🎡 " + spun[id].Text }); });
                return;
            case "poll": Poll.Switch(id, mode); break;
            default: Test(id, mode); return;
        }
        Moved(id);
    }

    public static void Counting(string id) { if (Find(id) != null) Moved(id); }

    // ---------- what happens ----------

    /// Goes to everything that listens. A follower who comes twice within an hour is shown once.
    static readonly ConcurrentDictionary<string, long> seen = new();
    public static event Action<Happening>? Heard;
    public static void Happen(Happening h)
    {
        if (h.Type == "follow" && !seen.TryAdd(h.Site + h.Name, Environment.TickCount64)) return;
        foreach (var (k, at) in seen) if (Environment.TickCount64 - at > 3600_000) seen.TryRemove(k, out _);
        Tell(h);
        var person = new JsonObject { ["name"] = h.Name, ["amount"] = h.Amount, ["item"] = h.Item };
        if (h.Type == "follow") Note(d => d["follower"] = person);
        else if (h.Type is "sub" or "subgift") Note(d => d["sub"] = person);
        else if (h.Type is "bits" or "gift") { if ((Count(Data["gift"]?["amount"]) ?? 0) <= h.Amount) Note(d => d["gift"] = person); }
        if (h.Type == "follow" && Totals.ContainsKey("follower")) Totals.AddOrUpdate("follower", 0, (_, n) => n + 1);
        // A sub with months stays one that was counted before.
        if ((h.Type == "subgift" || h.Type == "sub" && h.Amount == 0) && Totals.ContainsKey("subs")) Totals.AddOrUpdate("subs", 0, (_, n) => n + Math.Max(1, h.Type == "sub" ? 1 : h.Amount));
        foreach (var o in All.Where(o => Text(o.Value?["kind"]) is "last" or "goal").Select(o => o.Key).ToList()) Send(o, new { t = "data", data = Values(o) });
        Server.Broadcast(State);
        Heard?.Invoke(h);
    }
    static void Tell(Happening h, string? only = null)
    {
        foreach (var o in All.Where(o => Text(o.Value?["kind"]) == "alerts" && (only == null || only == o.Key)).Select(o => o.Key).ToList())
            Send(o, new { t = "event", type = h.Type, name = h.Name, amount = h.Amount, item = h.Item, text = h.Text, site = h.Site });
    }

    /// Shows how it looks, without counting anything.
    static void Test(string id, string type)
    {
        switch (Kind(id))
        {
            case "alerts":
                var names = new[] { "Lena", "TimZockt", "xX_Marc_Xx", "Mia" };
                Tell(new(Types.Contains(type) ? type : Types[Random.Shared.Next(Types.Length)], names[Random.Shared.Next(names.Length)], Random.Shared.Next(1, 200), T("Rose", "Rose"), T("Das ist nur ein Test.", "This is only a test.")), id);
                break;
            case "wheel" or "countdown" or "poll": Do(id, "toggle", 0); break;
            default: Send(id, new { t = "test" }); break;
        }
    }

    // ---------- files ----------

    /// The pictures and sounds of all alerts, each with the place where its name stands.
    static IEnumerable<(JsonObject In, string Key, string Name)> Files(JsonObject? all) =>
        from o in all ?? [] from a in o.Value is JsonObject l && l["types"] is JsonArray t ? t : [] where a is JsonObject
        from key in new[] { "image", "sound" } where Text(a[key]) is { Length: > 0 } name && !name.StartsWith("s:") select (a.AsObject(), key, Text(a[key])!);
    public static IEnumerable<string> Media(JsonNode? all) => Files(all as JsonObject).Select(f => f.Name);

    /// From a saved deck, which may come from anybody. They keep their ids, so the buttons in it find them. names: what its files are called here.
    public static void Import(JsonNode? from, Dictionary<string, string> names)
    {
        var good = new JsonObject();
        foreach (var (id, o) in from as JsonObject ?? [])
            if (good.Count < 40 && Regex.IsMatch(id, "^[a-z]+-[0-9a-f]{6}$") && Text((o as JsonObject)?["kind"]) is { } kind && kinds.TryGetValue(kind, out var k))
            {
                var clean = Clean(Fields(kind), o);
                if (Text(clean["name"]) == "") clean["name"] = T(k.Name, k.English);
                clean["kind"] = kind;
                good[id] = clean;
            }
        foreach (var (at, key, name) in Files(good).ToList()) at[key] = names.GetValueOrDefault(name, "");
        if (good.Count == 0) return;
        Keep(all => { foreach (var (id, o) in good) if (all.ContainsKey(id) || all.Count < 40) all[id] = o!.DeepClone(); return all; });
        foreach (var (id, _) in good) Send(id, Whole(id));
        Server.Broadcast(State);
    }

    /// Only pictures and sounds that an overlay shows.
    public static string? Media(string name)
    {
        name = Path.GetFileName(name);
        var path = Path.Combine(Store.Media, name);
        return Media(All).Contains(name) && File.Exists(path) ? path : null;
    }
}
