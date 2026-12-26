using System.Net.Http.Json;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace S1xDeck;

/// Twitch, only through its official interface: what happens on the channel, and buttons for title, poll, raid, ads and the chat.
/// One signs in on twitch.tv itself with a code. s1xdeck never sees the password. The key it gets stays encrypted on this PC and goes to no phone and no overlay.
static class Twitch
{
    static readonly string? fake = Environment.GetEnvironmentVariable("S1XDECK_TWITCH_API"); // tests bring their own Twitch
    static readonly string login = fake ?? "https://id.twitch.tv/oauth2", api = fake ?? "https://api.twitch.tv/helix", events = fake != null ? fake.Replace("http://", "ws://") + "/ws" : "wss://eventsub.wss.twitch.tv/ws";
    static readonly HttpClient http = new() { Timeout = TimeSpan.FromSeconds(15) };
    /// Each one belongs to a button or a number that s1xdeck has.
    const string rights = "channel:manage:broadcast channel:manage:polls channel:manage:predictions channel:manage:raids channel:edit:commercial channel:read:ads channel:read:subscriptions bits:read moderator:manage:shoutouts moderator:manage:chat_settings moderator:manage:chat_messages moderator:read:followers user:write:chat user:read:follows";

    /// Twitch said no.
    sealed class Refused(int code, string text) : Exception(text) { public readonly int Code = code; }
    record Who(string Id, string Name, string Login, bool Partner);

    static readonly SemaphoreSlim renewing = new(1);
    static CancellationTokenSource wake = new(), asking = new();
    static string? token;
    static Who? me;
    static bool connected;
    static string problem = "", code = "", link = "";
    static JsonNode? stream, channel, rules;
    static (string Id, string Title, DateTime Ends)? poll;
    static (string Id, string Title, bool Locked, (string Id, string Title)[] Outcomes)? guess;
    static DateTime ad, adAgain, raid;
    static string raider = "", raiding = "";

    static int? Left(DateTime t) => t > DateTime.UtcNow ? (int)Math.Ceiling((t - DateTime.UtcNow).TotalSeconds) : null;
    public static object State => new
    {
        known = Store.Cur.TwitchApp != null, signedIn = Store.Cur.TwitchToken != null, connected, name = me?.Name ?? "", partner = me?.Partner ?? false, problem, code, link,
        live = stream != null, viewers = (int?)stream?["viewer_count"], followers = Total("follower"), subs = Total("subs"),
        title = (string?)(stream ?? channel)?["title"] ?? "", game = (string?)(stream ?? channel)?["game_name"] ?? "", gameId = (string?)(stream ?? channel)?["game_id"] ?? "", titles = Store.Cur.TwitchTitles,
        slow = (bool?)rules?["slow_mode"], onlyfollowers = (bool?)rules?["follower_mode"], onlysubs = (bool?)rules?["subscriber_mode"], onlyemotes = (bool?)rules?["emote_mode"],
        poll = poll is { } p ? Left(p.Ends) : null, prediction = guess is { } g ? new { title = g.Title, locked = g.Locked, answers = g.Outcomes.Select(o => o.Title) } : null,
        ad = Left(ad), adAgain = Left(adAgain), raid = Left(raid), raiding, raider,
    };
    public static bool Raiding => raid > DateTime.UtcNow;
    static int? Total(string what) => Stage.Totals.TryGetValue(what, out var n) ? n : null;
    static void Say(string text) => Server.Broadcast(new { t = "toast", text });

    // ---------- signing in ----------

    public static async Task Set(JsonNode m, Action<object> answer)
    {
        string Text(string key, int most = 140) => ((string?)m[key] ?? "").Trim() is var s && s.Length > most ? s[..most] : s;
        switch ((string?)m["do"])
        {
            case "login": await Login(Text("app")); break;
            case "logout":
                asking.Cancel();
                if (token is { } old && Store.Cur.TwitchApp is { } app) try { using var _ = await http.PostAsync(login + "/revoke", new FormUrlEncodedContent(new Dictionary<string, string> { ["client_id"] = app, ["token"] = old })); } catch (HttpRequestException) { }
                Out("");
                wake.Cancel();
                break;
            case "search": answer(new { t = "games", text = Text("text"), list = ((await Ask(HttpMethod.Get, "/search/categories?first=8&query=" + Uri.EscapeDataString(Text("text"))))?["data"] as JsonArray ?? []).Select(g => new { id = (string?)g!["id"], name = (string?)g["name"] }) }); return;
            case "friends": answer(new { t = "friends", list = await Friends() }); return;
            case "titles" when m["list"] is JsonArray list:
                Store.Set(c => c with { TwitchTitles = new JsonArray([.. list.Take(40).OfType<JsonObject>().Select(o => (JsonNode)new JsonObject(new[] { "title", "game", "gameName" }.Select(k => KeyValuePair.Create(k, (JsonNode?)(((o[k] as JsonValue)?.TryGetValue<string>(out var s) == true ? s : "") is var t && t.Length > 140 ? t[..140] : t)))))]) });
                break;
        }
        Server.BroadcastState();
    }

    static void Out(string why)
    {
        (token, me, connected, problem, code, link, stream, channel, rules, poll, guess) = (null, null, false, why, "", "", null, null, null, null, null);
        (ad, adAgain, raid, raider, raiding) = (default, default, default, "", "");
        Stage.Totals.Clear();
        Store.Set(c => c with { TwitchToken = null });
        Server.BroadcastState();
    }

    static async Task Login(string app)
    {
        if (app == "") app = Store.Cur.TwitchApp ?? "";
        if (!Regex.IsMatch(app, "^[a-z0-9]{20,40}$")) throw new Exception("Das ist keine Client-ID. Kopier sie aus der Twitch-Konsole: 30 Zeichen, nur kleine Buchstaben und Zahlen.");
        var (status, d) = await Form("/device", new() { ["client_id"] = app, ["scopes"] = rights });
        if (status != 200) throw new Exception(status == 400 ? "Twitch kennt diese Client-ID nicht. Prüf auch, dass bei Client Type „Public“ steht." : "Twitch antwortet nicht richtig (" + status + ").");
        asking.Cancel();
        asking = new();
        Out("");
        Store.Set(c => c with { TwitchApp = app });
        (code, link) = ((string)d!["user_code"]!, (string)d["verification_uri"]!);
        _ = Wait(app, (string)d["device_code"]!, (int?)d["interval"] ?? 5, DateTime.UtcNow.AddSeconds((int?)d["expires_in"] ?? 1800), asking.Token);
    }

    /// Asks again and again until the user has said yes on twitch.tv.
    static async Task Wait(string app, string device, int pause, DateTime until, CancellationToken stop)
    {
        try
        {
            while (DateTime.UtcNow < until)
            {
                await Task.Delay(TimeSpan.FromSeconds(pause), stop);
                int status; JsonNode? d;
                try { (status, d) = await Form("/token", new() { ["client_id"] = app, ["scopes"] = rights, ["device_code"] = device, ["grant_type"] = "urn:ietf:params:oauth:grant-type:device_code" }); }
                catch (Exception e) when (e is HttpRequestException or TaskCanceledException && !stop.IsCancellationRequested) { continue; }
                stop.ThrowIfCancellationRequested();
                if (status == 200) { Take(d!); (code, link, problem) = ("", "", ""); wake.Cancel(); return; }
                if (((string?)d?["message"] ?? "").Contains("pending")) continue;
                break;
            }
            Out("Die Anmeldung wurde nicht bestätigt. Versuch es noch einmal.");
        }
        catch (OperationCanceledException) { }
        catch (Exception e) { Store.Log("Twitch: " + e.Message); Out("Die Anmeldung wurde nicht bestätigt. Versuch es noch einmal."); }
    }

    static async Task<(int Status, JsonNode? Body)> Form(string path, Dictionary<string, string> form)
    {
        using var r = await http.PostAsync(login + path, new FormUrlEncodedContent(form));
        var text = await r.Content.ReadAsStringAsync();
        try { return ((int)r.StatusCode, JsonNode.Parse(text)); } catch (System.Text.Json.JsonException) { return ((int)r.StatusCode, null); }
    }

    static void Take(JsonNode d)
    {
        token = (string)d["access_token"]!;
        var next = Secret.Hide((string)d["refresh_token"]!); // each one works only once
        Store.Set(c => c with { TwitchToken = next });
    }

    /// old: the key that no longer works. If another request has renewed it meanwhile, nothing is left to do.
    static async Task Renew(string? old)
    {
        await renewing.WaitAsync();
        try
        {
            if (token != old) return;
            if (Secret.Show(Store.Cur.TwitchToken) is not { } key || Store.Cur.TwitchApp is not { } app) { Out("Die Anmeldung bei Twitch ist abgelaufen. Melde dich noch einmal an."); throw new Exception(problem); }
            var (status, d) = await Form("/token", new() { ["client_id"] = app, ["grant_type"] = "refresh_token", ["refresh_token"] = key });
            if (status == 200) Take(d!);
            else if (status is 400 or 401) { Out("Die Anmeldung bei Twitch ist abgelaufen. Melde dich noch einmal an."); throw new Exception(problem); }
            else throw new Exception("Twitch antwortet nicht richtig (" + status + ").");
        }
        finally { renewing.Release(); }
    }

    static async Task<JsonNode?> Ask(HttpMethod how, string path, object? body = null)
    {
        for (var again = false; ; again = true)
        {
            var key = token ?? throw new Exception(Store.Cur.TwitchToken == null ? "Verbinde zuerst Twitch: Einstellungen → Twitch." : "Twitch ist gerade nicht erreichbar.");
            using var q = new HttpRequestMessage(how, api + path) { Content = body == null ? null : JsonContent.Create(body) };
            q.Headers.Authorization = new("Bearer", key);
            q.Headers.Add("Client-Id", Store.Cur.TwitchApp);
            HttpResponseMessage r;
            try { r = await http.SendAsync(q); }
            catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { throw new Exception("Twitch ist gerade nicht erreichbar."); }
            using (r)
            {
                var text = await r.Content.ReadAsStringAsync();
                if (r.IsSuccessStatusCode) return text == "" ? null : JsonNode.Parse(text);
                if ((int)r.StatusCode == 401 && !again && !text.Contains("scope", StringComparison.OrdinalIgnoreCase)) { await Renew(key); continue; }
                string? why = null;
                try { why = (string?)JsonNode.Parse(text)?["message"]; } catch (Exception e) when (e is System.Text.Json.JsonException or InvalidOperationException) { }
                Store.Log($"Twitch {how} {path.Split('?')[0]}: {(int)r.StatusCode} {why}");
                throw new Refused((int)r.StatusCode, why ?? "");
            }
        }
    }

    // ---------- connection ----------

    public static async Task Loop()
    {
        for (var pause = 5; ;)
        {
            var began = DateTime.UtcNow;
            try { await Session(wake.Token); }
            catch (OperationCanceledException) when (wake.IsCancellationRequested) { }
            catch (Exception e) { if (Store.Cur.TwitchToken != null) problem = e is Refused or WebSocketException or IOException or HttpRequestException or TaskCanceledException or TimeoutException ? "Twitch ist gerade nicht erreichbar. s1xdeck verbindet sich von selbst neu." : e.Message; Store.Log("Twitch: " + e.Message); }
            connected = false;
            Server.BroadcastState();
            pause = DateTime.UtcNow - began > TimeSpan.FromMinutes(1) ? 5 : Math.Min(60, pause * 2);
            if (!wake.IsCancellationRequested) try { await Task.Delay(TimeSpan.FromSeconds(fake != null ? 1 : pause), wake.Token); } catch (OperationCanceledException) { }
            if (wake.IsCancellationRequested) (wake, pause) = (new(), 5);
        }
    }

    static async Task Session(CancellationToken stop)
    {
        if (Store.Cur.TwitchToken == null) await Task.Delay(-1, stop);
        if (token == null) await Renew(null);
        var u = (await Ask(HttpMethod.Get, "/users"))!["data"]![0]!;
        me = new((string)u["id"]!, (string)u["display_name"]!, (string)u["login"]!, (string?)u["broadcaster_type"] is "affiliate" or "partner");
        using var end = CancellationTokenSource.CreateLinkedTokenSource(stop);
        try { await await Task.WhenAny(Listen(end.Token), Look(end.Token)); }
        finally { end.Cancel(); }
    }

    static async Task<(ClientWebSocket Socket, string Session)> Open(string url, CancellationToken stop)
    {
        var ws = new ClientWebSocket();
        try
        {
            using var soon = CancellationTokenSource.CreateLinkedTokenSource(stop);
            soon.CancelAfter(15000);
            await ws.ConnectAsync(new Uri(url), soon.Token);
            var hello = await Read(ws, 15, stop);
            return (ws, (string)hello["payload"]!["session"]!["id"]!);
        }
        catch { ws.Dispose(); throw; }
    }

    static async Task<JsonNode> Read(ClientWebSocket ws, int seconds, CancellationToken stop)
    {
        using var soon = CancellationTokenSource.CreateLinkedTokenSource(stop);
        soon.CancelAfter(TimeSpan.FromSeconds(seconds));
        using var all = new MemoryStream();
        var part = new byte[8192];
        try
        {
            while (true)
            {
                var r = await ws.ReceiveAsync(part, soon.Token);
                if (r.MessageType == WebSocketMessageType.Close) throw new IOException("Verbindung zu den Ereignissen beendet: " + ws.CloseStatusDescription);
                all.Write(part, 0, r.Count);
                if (all.Length > 1 << 20) throw new IOException("Zu lange Nachricht.");
                if (r.EndOfMessage) return JsonNode.Parse(all.ToArray())!;
            }
        }
        catch (OperationCanceledException) when (!stop.IsCancellationRequested) { throw new TimeoutException("Keine Nachricht mehr von Twitch."); }
    }

    /// Everything that happens on the channel. Twitch sends at least a sign of life every 30 seconds.
    static async Task Listen(CancellationToken stop)
    {
        var (ws, session) = await Open(events + "?keepalive_timeout_seconds=30", stop);
        try
        {
            var id = me!.Id;
            object own = new { broadcaster_user_id = id };
            (string Type, string Version, object Condition)[] wanted = [("channel.follow", "2", new { broadcaster_user_id = id, moderator_user_id = id }), ("channel.subscribe", "1", own), ("channel.subscription.gift", "1", own), ("channel.subscription.message", "1", own), ("channel.cheer", "1", own),
                ("channel.raid", "1", new { to_broadcaster_user_id = id }), ("channel.raid", "1", new { from_broadcaster_user_id = id }), ("channel.ad_break.begin", "1", own), ("channel.poll.begin", "1", own), ("channel.poll.progress", "1", own), ("channel.poll.end", "1", own), ("channel.prediction.begin", "1", own), ("channel.prediction.lock", "1", own), ("channel.prediction.end", "1", own)];
            // All at once: Twitch hangs up when nothing is ordered within ten seconds. One that this channel may not have does not stop the others.
            var ordered = await Task.WhenAll(wanted.Select(async w =>
            {
                try { await Ask(HttpMethod.Post, "/eventsub/subscriptions", new { type = w.Type, version = w.Version, condition = w.Condition, transport = new { method = "websocket", session_id = session } }); return true; }
                catch (Refused e) { Store.Log($"Twitch {w.Type}: {e.Message}"); return false; }
            }));
            if (!ordered.Contains(true)) throw new Exception("Twitch schickt keine Ereignisse. Melde dich ab und noch einmal an.");
            (connected, problem) = (true, "");
            Server.BroadcastState();
            var known = new Queue<string>();
            while (true)
            {
                var m = await Read(ws, 45, stop);
                var about = m["metadata"]!;
                switch ((string?)about["message_type"])
                {
                    case "session_reconnect":
                        // The old connection goes on until the new one says hello, so nothing is lost.
                        var next = await Open((string)m["payload"]!["session"]!["reconnect_url"]!, stop);
                        ws.Dispose();
                        ws = next.Socket;
                        break;
                    case "notification":
                        // Twitch may send the same message twice.
                        var number = (string?)about["message_id"] ?? "";
                        if (known.Contains(number)) break;
                        known.Enqueue(number);
                        if (known.Count > 200) known.Dequeue();
                        try { Happened((string)about["subscription_type"]!, m["payload"]!["event"]!); }
                        catch (Exception e) { Store.Log("Twitch-Ereignis: " + e.Message); }
                        break;
                    case "revocation" when m["payload"]!["subscription"]!["status"]!.ToString() == "authorization_revoked":
                        Out("Twitch hat s1xdeck die Erlaubnis entzogen. Melde dich noch einmal an.");
                        wake.Cancel();
                        break;
                }
            }
        }
        finally { ws.Dispose(); }
    }

    static readonly Dictionary<string, DateTime> subbed = [];
    static void Happened(string type, JsonNode e)
    {
        string Text(string key) => (string?)e[key] ?? "";
        string Name(string key = "user_name") => Text(key) is { Length: > 0 } n ? n : Program.Text("Anonym", "Anonymous");
        DateTime When(string key) => DateTime.TryParse(Text(key), null, System.Globalization.DateTimeStyles.AdjustToUniversal, out var t) ? t : DateTime.UtcNow;
        switch (type)
        {
            case "channel.follow": Stage.Happen(new("follow", Name())); break;
            case "channel.subscribe" when (bool?)e["is_gift"] != true: Sub(0, ""); break;
            case "channel.subscription.message": Sub((int?)e["cumulative_months"] ?? 0, (string?)e["message"]?["text"] ?? ""); break;
            case "channel.subscription.gift": Stage.Happen(new("subgift", Name(), (int?)e["total"] ?? 1)); break;
            case "channel.cheer": Stage.Happen(new("bits", Name(), (int?)e["bits"] ?? 0, "Bits", Text("message"))); break;
            case "channel.raid" when Text("from_broadcaster_user_id") == me?.Id: (raid, raiding) = (default, ""); break; // everybody has gone over
            case "channel.raid": raider = Text("from_broadcaster_user_login"); Stage.Happen(new("raid", Name("from_broadcaster_user_name"), (int?)e["viewers"] ?? 0)); break;
            case "channel.ad_break.begin": ad = When("started_at").AddSeconds((int?)e["duration_seconds"] ?? 0); break;
            case "channel.poll.begin" or "channel.poll.progress" or "channel.poll.end":
                var on = type != "channel.poll.end";
                poll = on ? (Text("id"), Text("title"), When("ends_at")) : null;
                var choices = e["choices"] as JsonArray ?? [];
                Poll.OnTwitch(Text("title"), [.. choices.Select(c => (string?)c!["title"] ?? "")], [.. choices.Select(c => (int?)c!["votes"] ?? 0)], When("ends_at"), on);
                break;
            case "channel.prediction.begin" or "channel.prediction.lock": guess = (Text("id"), Text("title"), type.EndsWith("lock"), [.. (e["outcomes"] as JsonArray ?? []).Select(o => ((string)o!["id"]!, (string?)o["title"] ?? ""))]); break;
            case "channel.prediction.end": guess = null; break;
        }
        Server.BroadcastState();

        // Someone who comes back is told twice: as a new sub, and with the message they wrote. One alert is enough.
        void Sub(int months, string words)
        {
            var who = Name();
            foreach (var old in subbed.Where(s => s.Value < DateTime.UtcNow).Select(s => s.Key).ToList()) subbed.Remove(old);
            if (!subbed.TryAdd(who, DateTime.UtcNow.AddMinutes(10))) return;
            Stage.Happen(new("sub", who, months, "", words));
        }
    }

    /// What Twitch does not send by itself.
    static async Task Look(CancellationToken stop)
    {
        for (var i = 0; ; i++)
        {
            if (i % 120 == 119) { using var q = new HttpRequestMessage(HttpMethod.Get, login + "/validate"); q.Headers.Authorization = new("OAuth", token); using var r = await http.SendAsync(q, stop); if ((int)r.StatusCode == 401) await Renew(token); } // Twitch wants this every hour
            await Refresh(i % 2 == 0);
            await Task.Delay(fake != null ? 2000 : 30000, stop);
        }
    }

    static async Task Refresh(bool all)
    {
        var id = me!.Id;
        stream = (await Ask(HttpMethod.Get, "/streams?user_id=" + id))?["data"]?.AsArray().FirstOrDefault();
        channel = (await Ask(HttpMethod.Get, "/channels?broadcaster_id=" + id))?["data"]?.AsArray().FirstOrDefault();
        if (all)
        {
            // A channel without subs refuses the second one. The rest still counts.
            foreach (var (what, path) in new[] { ("follower", "/channels/followers?first=1&broadcaster_id=" + id), ("subs", "/subscriptions?first=1&broadcaster_id=" + id) })
                try { if ((int?)(await Ask(HttpMethod.Get, path))?["total"] is { } n) Stage.Count(what, n); }
                catch (Refused) { }
            try { rules = (await Ask(HttpMethod.Get, $"/chat/settings?broadcaster_id={id}&moderator_id={id}"))?["data"]?.AsArray().FirstOrDefault(); }
            catch (Refused) { }
        }
        Server.BroadcastState();
    }

    /// Channels one follows that are live now, to raid one of them.
    static async Task<IEnumerable<object>> Friends() => ((await Ask(HttpMethod.Get, $"/streams/followed?first=30&user_id={Mine.Id}"))?["data"] as JsonArray ?? [])
        .Select(s => new { id = (string?)s!["user_login"], name = (string?)s["user_name"], game = (string?)s["game_name"], viewers = (int?)s["viewer_count"] });

    static Who Mine => me ?? throw new Exception(Store.Cur.TwitchToken == null ? "Verbinde zuerst Twitch: Einstellungen → Twitch." : "Twitch ist gerade nicht erreichbar.");

    // ---------- buttons ----------

    /// a: the action of the button. pick: what was chosen when it was pressed.
    public static async Task Run(JsonNode a, string pick)
    {
        string Text(string key) => ((string?)a[key] ?? "").Trim();
        int Number(string key, int other, int low, int high) => Math.Clamp((int?)(double?)a[key] ?? other, low, high);
        string[] Lines(int most) => [.. Text("answers").Split('\n').Select(s => s.Trim()).Where(s => s != "").Take(most).Select(s => Cut(s, 25))];
        static string Cut(string s, int most) => s.Length > most ? s[..most] : s;
        var (mode, id) = (Text("mode"), Mine.Id);
        string who = $"?broadcaster_id={id}&moderator_id={id}";
        try
        {
            switch (mode)
            {
                case "title":
                    var change = new JsonObject();
                    if (Text("title") != "") change["title"] = Cut(Text("title"), 140);
                    if (Text("game") != "") change["game_id"] = Text("game");
                    if (change.Count == 0) throw new Exception("Trag im Knopf einen Titel oder eine Kategorie ein.");
                    await Ask(HttpMethod.Patch, "/channels?broadcaster_id=" + id, change);
                    Say(string.Join(" · ", new[] { Text("title"), Text("gameName") }.Where(s => s != "")));
                    await Refresh(false);
                    break;
                case "marker":
                    var at = (int?)(await Ask(HttpMethod.Post, "/streams/markers", new { user_id = id, description = Cut(Text("text"), 140) }))?["data"]?[0]?["position_seconds"] ?? 0;
                    Say(Program.Text("Marker gesetzt bei ", "Marker set at ") + TimeSpan.FromSeconds(at).ToString(@"h\:mm\:ss"));
                    break;
                case "poll" when poll is { } p && p.Ends > DateTime.UtcNow: await Ask(HttpMethod.Patch, "/polls", new { broadcaster_id = id, id = p.Id, status = "TERMINATED" }); poll = null; break;
                case "poll":
                    if (Text("title") == "" || Lines(5).Length < 2) throw new Exception("Eine Umfrage braucht eine Frage und mindestens zwei Antworten.");
                    var made = (await Ask(HttpMethod.Post, "/polls", new { broadcaster_id = id, title = Cut(Text("title"), 60), choices = Lines(5).Select(title => new { title }), duration = Number("seconds", 60, 15, 1800) }))!["data"]![0]!;
                    poll = ((string)made["id"]!, Text("title"), DateTime.UtcNow.AddSeconds(Number("seconds", 60, 15, 1800)));
                    break;
                case "prediction" when guess is { } g:
                    var won = pick.StartsWith("win:") && int.TryParse(pick[4..], out var n) && n >= 0 && n < g.Outcomes.Length ? g.Outcomes[n] : default;
                    if (won.Id == null && pick is not ("lock" or "cancel")) throw new Exception("Es läuft schon eine Vorhersage. Drück den Knopf auf dem Handy und wähl das Ergebnis.");
                    await Ask(HttpMethod.Patch, "/predictions", won.Id != null ? new { broadcaster_id = id, id = g.Id, status = "RESOLVED", winning_outcome_id = won.Id } : new { broadcaster_id = id, id = g.Id, status = pick == "lock" ? "LOCKED" : "CANCELED" });
                    guess = pick == "lock" ? g with { Locked = true } : null;
                    if (won.Id != null) Say("🏆 " + won.Title);
                    break;
                case "prediction":
                    if (Text("title") == "" || Lines(10).Length < 2) throw new Exception("Eine Vorhersage braucht eine Frage und mindestens zwei Antworten.");
                    var opened = (await Ask(HttpMethod.Post, "/predictions", new { broadcaster_id = id, title = Cut(Text("title"), 45), outcomes = Lines(10).Select(title => new { title }), prediction_window = Number("seconds", 120, 1, 1800) }))!["data"]![0]!;
                    guess = ((string)opened["id"]!, Text("title"), false, [.. opened["outcomes"]!.AsArray().Select(o => ((string)o!["id"]!, (string?)o["title"] ?? ""))]);
                    break;
                case "raid" when raid > DateTime.UtcNow: await Ask(HttpMethod.Delete, "/raids?broadcaster_id=" + id); (raid, raiding) = (default, ""); Say("Raid abgebrochen."); break;
                case "raid":
                    var target = await Find(Text("name") != "" ? Text("name") : pick);
                    await Ask(HttpMethod.Post, $"/raids?from_broadcaster_id={id}&to_broadcaster_id={target.Id}");
                    (raid, raiding) = (DateTime.UtcNow.AddSeconds(90), target.Name); // Twitch starts it by itself after this time
                    Say(Program.Text("Raid zu {0} startet in 90 Sekunden. Noch einmal halten bricht ab.", "Raid to {0} starts in 90 seconds. Holding again cancels it.").Replace("{0}", target.Name));
                    break;
                case "shoutout":
                    var friend = Text("name") != "" ? Text("name") : pick != "" ? pick : raider;
                    if (friend == "") throw new Exception("Noch hat dich niemand geraidet. Trag im Knopf einen Namen ein.");
                    var star = await Find(friend);
                    await Ask(HttpMethod.Post, $"/chat/shoutouts?from_broadcaster_id={id}&to_broadcaster_id={star.Id}&moderator_id={id}");
                    Say("📣 " + star.Name);
                    break;
                case "ad":
                    if (Left(adAgain) is { } wait) throw new Exception($"Die nächste Werbung geht erst in {wait / 60}:{wait % 60:00} Minuten.");
                    var run = (await Ask(HttpMethod.Post, "/channels/commercial", new { broadcaster_id = id, length = Number("seconds", 60, 30, 180) }))?["data"]?[0];
                    (ad, adAgain) = (DateTime.UtcNow.AddSeconds((int?)run?["length"] ?? 60), DateTime.UtcNow.AddSeconds((int?)run?["retry_after"] ?? 480));
                    break;
                case "slow": await Rule("slow_mode", "slow_mode_wait_time", Number("seconds", 30, 3, 120)); break;
                case "onlyfollowers": await Rule("follower_mode", "follower_mode_duration", Number("minutes", 0, 0, 129600)); break;
                case "onlysubs": await Rule("subscriber_mode"); break;
                case "onlyemotes": await Rule("emote_mode"); break;
                case "clear": await Ask(HttpMethod.Delete, "/moderation/chat" + who); Say("Chat geleert."); break;
                case "say":
                    if (Text("text") == "") throw new Exception("Trag im Knopf eine Nachricht ein.");
                    var said = (await Ask(HttpMethod.Post, "/chat/messages", new { broadcaster_id = id, sender_id = id, message = Cut(Text("text"), 500) }))?["data"]?[0];
                    if ((bool?)said?["is_sent"] == false) throw new Exception((string?)said["drop_reason"]?["code"] == "msg_duplicate" ? "Twitch nimmt dieselbe Nachricht nicht zweimal in 30 Sekunden." : "Twitch hat die Nachricht nicht angenommen: " + (string?)said["drop_reason"]?["message"]);
                    break;
            }
        }
        catch (Refused e) { throw new Exception(Why(mode, e)); }
        finally { Server.BroadcastState(); }

        async Task Rule(string key, string more = "", int value = 0)
        {
            rules = (await Ask(HttpMethod.Get, "/chat/settings" + who))?["data"]?[0]; // a moderator may have changed it a second ago
            var body = new JsonObject { [key] = (bool?)rules?[key] != true };
            if (more != "" && (bool)body[key]!) body[more] = value;
            rules = (await Ask(HttpMethod.Patch, "/chat/settings" + who, body))?["data"]?[0];
        }
    }

    static async Task<Who> Find(string name)
    {
        name = name.Trim().TrimStart('@').ToLowerInvariant();
        if (!Regex.IsMatch(name, "^[a-z0-9_]{2,25}$") || (await Ask(HttpMethod.Get, "/users?login=" + name))?["data"]?.AsArray().FirstOrDefault() is not { } u) throw new Exception($"Den Twitch-Kanal „{name}“ gibt es nicht.");
        return new((string)u["id"]!, (string)u["display_name"]!, name, false);
    }

    /// A refusal in plain words.
    static string Why(string mode, Refused e)
    {
        var offline = stream == null;
        if (e.Code == 401) return "Dafür fehlt die Erlaubnis. Melde dich unter Einstellungen → Twitch ab und noch einmal an.";
        if (mode is "poll" or "prediction" or "ad" && !Mine.Partner) return "Das erlaubt Twitch nur Affiliates und Partnern. Dein Kanal ist noch keins von beiden.";
        return (mode, e.Code) switch
        {
            ("marker", 404) => offline ? "Marker gehen nur, während du live bist." : "Twitch setzt gerade keinen Marker. In den ersten Sekunden geht es noch nicht, und in deinen Twitch-Einstellungen muss „Vergangene Übertragungen speichern“ an sein.",
            ("ad" or "shoutout", 400) when offline => "Das geht nur, während du live bist.",
            ("ad", 429) => "Die Pause zwischen zwei Werbungen ist noch nicht um.",
            ("shoutout", 429) => "Twitch erlaubt einen Shoutout alle 2 Minuten, und für dieselbe Person einen pro Stunde.",
            ("poll", 400) => "Twitch nimmt die Umfrage nicht an. Läuft schon eine, oder ist eine Antwort doppelt?",
            ("prediction", 400) => "Twitch nimmt die Vorhersage nicht an. Läuft schon eine, oder ist eine Antwort doppelt?",
            ("raid", 400) => "Dieser Kanal nimmt deinen Raid nicht an.",
            ("raid", 409) => "Es läuft schon ein Raid.",
            ("title", 400) => "Twitch nimmt den Titel oder die Kategorie nicht an.",
            (_, 429) => "Das war zu oft hintereinander. Warte kurz.",
            _ => $"Twitch lehnt das ab ({e.Code}): {e.Message}",
        };
    }
}
