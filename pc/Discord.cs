using System.Buffers.Binary;
using System.Collections.Concurrent;
using System.IO.Pipes;
using System.Text;
using System.Text.Json.Nodes;

namespace S1xDeck;

/// Controls the Discord app on this PC through its local pipe: mute, deafen, camera, screen share, hang up and its soundboard.
/// Discord only allows this for the owner of a Discord application, so the user creates one (see README).
static class Discord
{
    record Sound(string Id, string Guild, string Name, string? Emoji);

    static readonly string api = Environment.GetEnvironmentVariable("S1XDECK_DISCORD_API") ?? "https://discord.com/api"; // tests point this at a fake
    static readonly HttpClient http = new() { Timeout = TimeSpan.FromSeconds(15) };
    static readonly ConcurrentDictionary<string, TaskCompletionSource<JsonNode?>> waiting = new();
    static readonly SemaphoreSlim sending = new(1);
    static CancellationTokenSource wake = new();
    static NamedPipeClientStream? pipe;
    static bool ask, mute, deaf, video;
    static bool? camera, share; // unknown until Discord reports a change
    static string? problem; // why the last login failed, shown until the next try
    static string soundProblem = "";
    static (string Token, DateTime Until) access;
    static List<Sound> sounds = [];

    public static object State { get; private set; } = new { connected = false, hint = "" };
    public static event Action? Changed;
    public static bool Ready => pipe != null;

    /// Called when the user enters the data of the Discord application, or clicks "connect" again.
    public static void Setup(string id, string secret)
    {
        if (id != "" || secret != "")
        {
            if (!id.All(char.IsAsciiDigit) || id.Length is < 15 or > 22 || secret.Length < 20) throw new Exception("Client-ID (nur Zahlen) und Client-Secret aus dem Discord-Portal kopieren.");
            Store.Set(c => c with { DiscordId = id, DiscordSecret = Secret.Hide(secret), DiscordToken = null });
        }
        problem = null;
        ask = true;
        wake.Cancel();
    }

    public static async Task Loop()
    {
        while (true)
        {
            string hint;
            try { hint = await Session(wake.Token); }
            catch (OperationCanceledException) { hint = "Verbinde …"; }
            catch (Exception e) { hint = e is IOException or TimeoutException ? "Discord läuft gerade nicht." : e.Message; }
            pipe = null;
            foreach (var w in waiting.Values) w.TrySetException(new Exception("Discord ist nicht verbunden."));
            waiting.Clear();
            Publish(new { connected = false, configured = Store.Cur.DiscordId != null, hint });
            try { await Task.Delay(5000, wake.Token); }
            catch (OperationCanceledException) { wake = new(); } // Setup was called: try again at once
        }
    }

    static void Publish(object state) { State = state; Changed?.Invoke(); }
    static void PublishVoice() => Publish(new
    {
        connected = true, configured = true, video, hint = soundProblem, dmute = !mute, ddeaf = !deaf, // "on" means: can be heard, can hear
        dcam = camera, dshare = share,
        sounds = sounds.Select(s => new { id = $"{s.Guild}/{s.Id}", name = $"{s.Emoji} {s.Name}".Trim() }),
    });

    static async Task<string> Session(CancellationToken stop)
    {
        var c = Store.Cur;
        if (c.DiscordId == null) return "";
        if (c.DiscordToken == null && !ask) return problem ?? "Noch nicht freigegeben. Klick auf „Verbinden“ und bestätige in Discord.";

        using var p = await Open(stop);
        await Write(p, 0, new JsonObject { ["v"] = 1, ["client_id"] = c.DiscordId });
        var (op, ready) = await Read(p, stop);
        if (op != 1) return "Discord lehnt die Client-ID ab: " + ready?["message"];
        pipe = p;
        var login = Login(c);
        var read = ReadLoop(p, stop);
        // Whichever ends first: a refused login, or Discord closing.
        if (await Task.WhenAny(login, read) == login) await login;
        await read;
        return "Discord wurde geschlossen.";
    }

    static async Task<NamedPipeClientStream> Open(CancellationToken stop)
    {
        for (var i = 0; i < 10; i++)
        {
            var p = new NamedPipeClientStream(".", "discord-ipc-" + i, PipeDirection.InOut, PipeOptions.Asynchronous);
            try { await p.ConnectAsync(100, stop); return p; }
            catch (Exception e) when (e is TimeoutException or IOException) { p.Dispose(); }
        }
        throw new TimeoutException();
    }

    static async Task Login(Config c)
    {
        try
        {
            JsonNode? token = null;
            if (!ask && DateTime.UtcNow < access.Until) { }
            else if (!ask && c.DiscordToken != null) token = await Token(c, new() { ["grant_type"] = "refresh_token", ["refresh_token"] = Secret.Show(c.DiscordToken) ?? "" });
            else
            {
                ask = false; // one popup per click, never in a loop
                // Camera and screen sharing are not in Discord's official documentation, so do without them if it refuses.
                string[] voice = ["rpc", "rpc.voice.read", "rpc.voice.write"];
                JsonNode? grant;
                try { grant = await Authorize(c, [.. voice, "rpc.video.read", "rpc.video.write", "rpc.screenshare.read", "rpc.screenshare.write"]); }
                catch (Exception e) when (AboutScope(e))
                {
                    try { grant = await Authorize(c, voice); }
                    catch (Exception e2) when (AboutScope(e2)) { grant = await Authorize(c, "rpc"); }
                }
                token = await Token(c, new() { ["grant_type"] = "authorization_code", ["code"] = (string)grant!["code"]!, ["redirect_uri"] = "http://localhost" });
            }
            if (token != null)
            {
                video = ((string?)token["scope"] ?? "").Contains("rpc.video.write");
                access = ((string)token["access_token"]!, DateTime.UtcNow.AddSeconds((int)token["expires_in"]! - 600));
                Store.Set(n => n with { DiscordToken = Secret.Hide((string)token["refresh_token"]!) }); // Discord hands out a new one each time
            }
            await Request("AUTHENTICATE", new() { ["access_token"] = access.Token });
            Voice(await Request("GET_VOICE_SETTINGS", []));
            await Request("SUBSCRIBE", [], "VOICE_SETTINGS_UPDATE");
            (camera, share) = (null, null);
            foreach (var change in video ? new[] { "VIDEO_STATE_UPDATE", "SCREENSHARE_STATE_UPDATE" } : [])
                try { await Request("SUBSCRIBE", [], change); }
                catch (Exception e) when (pipe != null) { Store.Log($"Discord {change}: {e.Message}"); } // the buttons work, only their lamp stays off
            await LoadSounds();
        }
        catch (Exception e)
        {
            access = default;
            problem = "Discord-Anmeldung: " + e.Message;
            throw new Exception(problem, e);
        }
    }

    static bool AboutScope(Exception e) => e.Message.Contains("scope", StringComparison.OrdinalIgnoreCase);

    static Task<JsonNode?> Authorize(Config c, params string[] scopes) =>
        Request("AUTHORIZE", new() { ["client_id"] = c.DiscordId, ["scopes"] = new JsonArray([.. scopes.Select(s => (JsonNode)s)]) }, seconds: 120);

    static async Task<JsonNode?> Token(Config c, Dictionary<string, string> form)
    {
        form["client_id"] = c.DiscordId!;
        form["client_secret"] = Secret.Show(c.DiscordSecret) ?? "";
        using var r = await http.PostAsync(api + "/oauth2/token", new FormUrlEncodedContent(form));
        var body = await r.Content.ReadAsStringAsync();
        if (r.IsSuccessStatusCode) return JsonNode.Parse(body);
        Store.Log($"Discord {(int)r.StatusCode}: {body}");
        if ((int)r.StatusCode is 400 or 401)
        {
            Store.Set(n => n with { DiscordToken = null });
            throw new Exception(body.Contains("redirect") ? "Im Discord-Portal fehlt unter OAuth2 die Redirect-Adresse http://localhost"
                : body.Contains("invalid_client") ? "Das Client-Secret stimmt nicht." : "Die Freigabe ist abgelaufen. Klick noch einmal auf „Verbinden“.");
        }
        throw new Exception("discord.com antwortet nicht richtig (" + (int)r.StatusCode + ").");
    }

    static void Voice(JsonNode? v)
    {
        mute = (bool?)v?["mute"] ?? mute;
        deaf = (bool?)v?["deaf"] ?? deaf;
        PublishVoice();
    }

    public static async Task LoadSounds()
    {
        if (pipe == null) return;
        try
        {
            sounds = [.. (await Request("GET_SOUNDBOARD_SOUNDS", []) as JsonArray ?? []).Where(s => (bool?)s!["available"] != false)
                .Select(s => new Sound((string)s!["sound_id"]!, (string?)s["guild_id"] ?? "0", (string?)s["name"] ?? "?", (string?)s["emoji_name"]))];
            soundProblem = "";
        }
        // Mute and deafen work without the list. A closed Discord is no sound problem.
        catch (Exception e) when (pipe != null) { soundProblem = "Discord gibt die Sounds nicht heraus: " + e.Message; }
        PublishVoice();
    }

    public static async Task Run(string type, string name, string mode)
    {
        if (pipe == null) throw new Exception("Discord ist nicht verbunden (siehe Einstellungen).");
        if (type == "dsound")
        {
            if (name.Split('/') is not [var guild, var id]) throw new Exception("Bei diesem Knopf ist noch kein Discord-Sound gewählt.");
            // Discord's own sounds only play with guild "0", never without a guild.
            await Request("PLAY_SOUNDBOARD_SOUND", new() { ["guild_id"] = guild, ["sound_id"] = id });
            return;
        }
        if (type == "dleave") { await Request("SELECT_VOICE_CHANNEL", new() { ["channel_id"] = null }); return; }
        if (type is "dcam" or "dshare")
        {
            if (!video) throw new Exception("Dafür braucht Discord eine neue Freigabe: Einstellungen → Discord → „Neu freigeben“.");
            var active = type == "dcam" ? camera : share;
            if (mode != "toggle" && active == (mode == "on")) return;
            // Without a program Discord takes the main screen.
            JsonObject what = type == "dshare" && share != true && name is not ("" or "screen") ? new() { ["pid"] = Pc.Open().Find(w => w?.Program == name)?.Process ?? throw new Exception($"{name} ist gerade nicht offen.") } : [];
            try { await Request(type == "dcam" ? "TOGGLE_VIDEO" : "TOGGLE_SCREENSHARE", what, seconds: 2); }
            catch (TimeoutException) { }
            return;
        }
        var (key, now) = type == "dmute" ? ("mute", mute) : ("deaf", deaf);
        // Discord often applies this without answering; its VOICE_SETTINGS_UPDATE event brings the new state.
        try { await Request("SET_VOICE_SETTINGS", new() { [key] = mode == "toggle" ? !now : mode == "off" }, seconds: 2); }
        catch (TimeoutException) { }
    }

    /// Discord may be set to a fixed device. "default" makes it use the one of Windows, as other programs do. direction: "input" or "output".
    public static async Task FollowWindows(string direction)
    {
        if (pipe == null) return;
        try { await Request("SET_VOICE_SETTINGS", new() { [direction] = new JsonObject { ["device_id"] = "default" } }, seconds: 2); }
        catch (TimeoutException) { }
        catch (Exception e) { Store.Log($"Discord {direction}: {e.Message}"); } // Windows has switched, that is the main thing
    }

    static async Task<JsonNode?> Request(string cmd, JsonObject args, string? evt = null, int seconds = 6)
    {
        var p = pipe ?? throw new Exception("Discord ist nicht verbunden.");
        var nonce = Guid.NewGuid().ToString();
        var answer = waiting[nonce] = new(TaskCreationOptions.RunContinuationsAsynchronously);
        var msg = new JsonObject { ["cmd"] = cmd, ["args"] = args, ["nonce"] = nonce };
        if (evt != null) msg["evt"] = evt;
        try
        {
            await Write(p, 1, msg);
            return await answer.Task.WaitAsync(TimeSpan.FromSeconds(seconds));
        }
        finally { waiting.TryRemove(nonce, out _); }
    }

    static async Task ReadLoop(NamedPipeClientStream p, CancellationToken stop)
    {
        while (true)
        {
            var (op, m) = await Read(p, stop);
            if (op == 2) return;
            if (op == 3) { await Write(p, 4, m!); continue; } // ping
            if ((string?)m?["nonce"] is { } nonce && waiting.TryRemove(nonce, out var w))
            {
                if ((string?)m["evt"] == "ERROR") w.TrySetException(new Exception((string?)m["data"]?["message"] ?? "abgelehnt"));
                else w.TrySetResult(m["data"]);
            }
            else switch ((string?)m?["evt"])
            {
                case "VOICE_SETTINGS_UPDATE": Voice(m["data"]); break;
                case "VIDEO_STATE_UPDATE": camera = (bool?)m["data"]?["active"]; PublishVoice(); break;
                case "SCREENSHARE_STATE_UPDATE": share = (bool?)m["data"]?["active"]; PublishVoice(); break;
            }
        }
    }

    static async Task Write(NamedPipeClientStream p, int op, JsonNode msg)
    {
        var body = Encoding.UTF8.GetBytes(msg.ToJsonString());
        var frame = new byte[8 + body.Length];
        BinaryPrimitives.WriteInt32LittleEndian(frame, op);
        BinaryPrimitives.WriteInt32LittleEndian(frame.AsSpan(4), body.Length);
        body.CopyTo(frame, 8);
        await sending.WaitAsync();
        try { await p.WriteAsync(frame); } finally { sending.Release(); }
    }

    static async Task<(int Op, JsonNode? Msg)> Read(NamedPipeClientStream p, CancellationToken stop)
    {
        var head = new byte[8];
        await p.ReadExactlyAsync(head, stop);
        var size = BinaryPrimitives.ReadInt32LittleEndian(head.AsSpan(4));
        if (size is < 0 or > 64 << 20) throw new IOException("Unerwartete Antwort von Discord.");
        var body = new byte[size];
        await p.ReadExactlyAsync(body, stop);
        return (BinaryPrimitives.ReadInt32LittleEndian(head), JsonNode.Parse(body));
    }
}
