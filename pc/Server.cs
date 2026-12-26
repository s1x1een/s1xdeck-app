using System.Collections.Concurrent;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using System.Threading.Channels;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using QRCoder;

namespace S1xDeck;

/// Serves the deck page and talks to phones and the PC window over one WebSocket each.
static class Server
{
    public const int Port = 7619;
    static readonly string[] mediaTypes = [".mp3", ".wav", ".m4a", ".aac", ".wma", ".flac", ".ogg", ".png", ".jpg", ".jpeg", ".webp", ".gif"];

    /// Chat: the Claude chat it is looking at. A class, not a record: a record would no longer be found among the clients once one of these changes.
    sealed class Client(bool local, Channel<byte[]> output) { public readonly bool Local = local; public readonly Channel<byte[]> Out = output; public string? Chat, Stamp, Name, Title; public bool Main; }
    record Ask(string Id, string Tool, JsonNode? Input, string? Folder, TaskCompletionSource<bool?> Answer);

    static readonly ConcurrentDictionary<Client, byte> clients = new();
    static readonly ConcurrentDictionary<string, Ask> asks = new();
    static readonly SemaphoreSlim pairing = new(1);
    static DateTime pairUntil; // so long the code counts
    static int wrong;
    static object[] devices = [];

    public static int Phones => clients.Keys.Count(c => !c.Local);
    public static List<string> PhoneNames => [.. clients.Keys.Where(c => !c.Local).Select(c => c.Name ?? "Handy").Order()];
    /// Tells the main window on this PC what to show.
    /// This is a second start, from the desktop or the start menu. The one that runs already shows what it opens with.
    public static void TellRunning()
    {
        try { using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(2) }; http.PostAsync($"http://127.0.0.1:{Port}/home?t={Store.Cur.Token}", null).GetAwaiter().GetResult().Dispose(); }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { }
    }
    public static void Goto(string to) { var bytes = Bytes(new { t = "goto", to }); foreach (var c in clients.Keys.Where(c => c.Main)) c.Out.Writer.TryWrite(bytes); }
    public static string PageTitle(string id) => clients.Keys.FirstOrDefault(c => c.Local && c.Title?.StartsWith(id + "|") == true)?.Title![(id.Length + 1)..] ?? id;

    public static async Task Start()
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.Logging.ClearProviders();
        builder.WebHost.ConfigureKestrel(k =>
        {
            k.Listen(IPAddress.Any, Port);
            if (Free(Cable.Port)) k.Listen(IPAddress.Loopback, Cable.Port); else Store.Log($"Port {Cable.Port} ist belegt, Handys am Kabel gehen nicht.");
            k.Limits.MaxRequestBodySize = 100 << 20;
        });
        var app = builder.Build();
        app.UseWebSockets(new() { KeepAliveInterval = TimeSpan.FromSeconds(10), KeepAliveTimeout = TimeSpan.FromSeconds(10) });
        app.Use((http, next) =>
        {
            http.Response.Headers.CacheControl = "no-store";
            http.Response.Headers.XContentTypeOptions = "nosniff";
            http.Response.Headers.XFrameOptions = "DENY";
            return next(http);
        });
        foreach (var (path, name, type) in new[] {
            ("/", "index.html", "text/html"), ("/app.js", "app.js", "text/javascript"), ("/icons.js", "icons.js", "text/javascript"),
            ("/style.css", "style.css", "text/css"), ("/icon.png", "icon.png", "image/png"),
            ("/en.js", "en.js", "text/javascript"), ("/chat.js", "chat.js", "text/javascript"),
            ("/song.js", "song.js", "text/javascript"), ("/numbers.js", "numbers.js", "text/javascript"), ("/stage.js", "stage.js", "text/javascript"), ("/stageui.js", "stageui.js", "text/javascript"), ("/twitchui.js", "twitchui.js", "text/javascript"), ("/more.js", "more.js", "text/javascript"), ("/auto.js", "auto.js", "text/javascript"), ("/iconset.js", "iconset.js", "text/javascript"), ("/text.woff2", "text.woff2", "font/woff2"),
            ("/logos.svg", "logos.svg", "image/svg+xml"), ("/snow.svg", "snow.svg", "image/svg+xml"), ("/cap.svg", "cap.svg", "image/svg+xml"), ("/lights.svg", "lights.svg", "image/svg+xml"), ("/hat.svg", "hat.svg", "image/svg+xml"), ("/night.svg", "night.svg", "image/svg+xml"),
            ("/p/{page}", "index.html", "text/html") }) // one page in a window of its own
            app.MapGet(path, () => Results.Stream(typeof(Server).Assembly.GetManifestResourceStream(name)!, type + (type[0] == 't' ? "; charset=utf-8" : "")));

        // What OBS and TikTok LIVE Studio show. Without a key, but only for this PC. A frame around it is fine: whoever puts one there can neither read nor change anything in it.
        foreach (var (path, name) in new[] { ("/overlay", "overlay.html"), ("/song", "songoverlay.html"), ("/numbers", "numbers.html"), ("/lyrics", "lyrics.html"), ("/o/{id}", "stage.html") })
            app.MapGet(path, (HttpContext c) => Stage.FromHere(c) && c.Response.Headers.Remove("X-Frame-Options") ? Results.Stream(typeof(Server).Assembly.GetManifestResourceStream(name)!, "text/html; charset=utf-8") : Results.NotFound());
        app.Map("/ows", Stage.Connect);
        app.MapGet("/o-media/{name}", (HttpContext c, string name) => Stage.FromHere(c) && Stage.Media(name) is { } file ? Results.File(file, "application/octet-stream", enableRangeProcessing: true) : Results.NotFound());
        app.MapPost("/pair", (Delegate)Pair);
        app.MapPost("/home", (Delegate)((HttpContext c) => { if (!Authed(c)) return Results.Unauthorized(); Goto("home"); return Results.Ok(); }));
        // Like the shout in the WLAN, for phones on the cable: proves that this is the PC they know.
        app.MapGet("/proof", (string n) => Guid.TryParse(n, out var nonce) ? Results.Text(Proof(Encoding.UTF8.GetBytes("s1xdeck?" + nonce))) : Results.BadRequest());
        app.Map("/ws", Connect);
        app.MapPost("/upload", (HttpContext c, string name) => Authed(c) ? Upload(c, name) : Task.FromResult(Results.Unauthorized()));
        app.MapGet("/media/{name}", (HttpContext c, string name) =>
        {
            var file = Path.Combine(Store.Media, Path.GetFileName(name));
            return !Authed(c) ? Results.Unauthorized() : !File.Exists(file) ? Results.NotFound() : Results.File(file, "application/octet-stream");
        });
        app.MapGet("/cover", (HttpContext c) => (Authed(c) || Stage.FromHere(c)) && Song.Cover is { } cover ? Results.Bytes(cover, "image/png") : Results.NotFound());
        app.MapGet("/deck", (HttpContext c) =>
        {
            if (!Authed(c)) return Results.Unauthorized();
            var all = new MemoryStream();
            Deck.Save(all);
            all.Position = 0;
            return Results.File(all, "application/octet-stream", $"Deck {DateTime.Now:yyyy-MM-dd HH.mm}.s1xdeck");
        });
        app.MapGet("/tab", (HttpContext c, string page) =>
        {
            if (!Authed(c)) return Results.Unauthorized();
            var all = new MemoryStream();
            var name = Tabs.Save(page, all);
            all.Position = 0;
            return Results.File(all, "application/octet-stream", Regex.Replace(name, @"[\\/:*?""<>|.\x00-\x1f]+", " ").Trim() + ".s1xtab");
        });
        app.MapPost("/tab", (Delegate)((HttpContext c) => Authed(c) ? Loaded(c, f => Results.Json(Tabs.Load(f, mediaTypes))) : Task.FromResult(Results.Unauthorized())));
        app.MapPost("/deck", (Delegate)((HttpContext c) => Authed(c) ? Loaded(c, f => { LoadDeck(f); return Results.Ok(); }) : Task.FromResult(Results.Unauthorized())));
        app.MapGet("/qr", (HttpContext c, string text) => !Authed(c) ? Results.Unauthorized()
            : Results.File(PngByteQRCodeHelper.GetQRCode(text, QRCodeGenerator.ECCLevel.M, 8), "image/png"));
        app.MapPost("/claudelimit", (Delegate)(async (HttpContext c) =>
        {
            if (!Authed(c)) return Results.Unauthorized();
            var text = ClaudeLimit.Take(await JsonNode.ParseAsync(c.Request.Body));
            BroadcastState();
            return Results.Text(text);
        }));
        app.MapPost("/claude", (Delegate)((HttpContext c) => Authed(c) ? AskPhone(c) : Task.FromResult(Results.Unauthorized())));

        await app.StartAsync();
        LookAround();
        NetworkChange.NetworkAddressChanged += (_, _) => LookAround(); // cable plugged in, other WLAN
        Obs.Changed += BroadcastState;
        Discord.Changed += BroadcastState;
        Background("Suche", Discovery);
        Background("OBS", Obs.Loop);
        Background("Discord", Discord.Loop);
        Background("Sensoren", Pc.Loop);
        Background("Update", Updater.Loop);
        Auto.Start();
        Speech.Start();
        Background("Warnungen", Warn.Loop);
        Background("Twitch", Twitch.Loop);
        Background("Chat", Chat.Start);
        Background("Song", Song.Loop);
        Background("Kabel", Cable.Loop);
        Background("Kameras", Cameras.Loop);
        Background("Claude", WatchClaude);
        // On its own, because slow sensors must not look like a dead connection: phones count on a report every 2 s.
        Background("Takt", async () => { while (true) { BroadcastState(); Stage.Tick(); await Task.Delay(2000); } });
    }

    static void Background(string name, Func<Task> loop) => Task.Run(async () =>
    {
        try { await loop(); } catch (Exception e) { Store.Log($"{name}: {e}"); }
    });

    static bool Authed(HttpContext c) => CryptographicOperations.FixedTimeEquals(
        Encoding.UTF8.GetBytes(c.Request.Query["t"].ToString()), Encoding.UTF8.GetBytes(Store.Cur.Token));

    // ---- pairing and discovery ----

    static async Task<IResult> Pair(HttpContext c)
    {
        // The code stays the same, so it can be written down. One attempt per second, 15 minutes after it was shown and 20 mistakes at most make guessing hopeless.
        await pairing.WaitAsync();
        try
        {
            var body = await JsonNode.ParseAsync(c.Request.Body);
            if (Store.Cur.Code != null && DateTime.UtcNow < pairUntil)
            {
                if ((string?)body?["code"] == Store.Cur.Code) return Results.Json(new { token = Store.Cur.Token });
                if (++wrong >= 20) { pairUntil = default; NewCode(); Broadcast(new { t = "pair", code = "" }); }
            }
            await Task.Delay(1000);
            return Results.Unauthorized();
        }
        catch (Exception e) when (e is JsonException or InvalidOperationException) { return Results.BadRequest(); }
        finally { pairing.Release(); }
    }

    static void NewCode() => Store.Set(c => c with { Code = RandomNumberGenerator.GetInt32(1_000_000).ToString("D6") });

    static bool Free(int port)
    {
        var l = new TcpListener(IPAddress.Loopback, port);
        try { l.Start(); l.Stop(); return true; } catch (SocketException) { return false; }
    }

    static string Proof(byte[] question) => "s1xdeck!" + Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(Store.Cur.Token), question));

    /// The app shouts "s1xdeck?<nonce>" into the WLAN. The HMAC proves to a paired phone that we are its PC,
    /// so it never hands its token to someone else.
    static async Task Discovery()
    {
        using var udp = new UdpClient(Port);
        while (true)
        {
            try
            {
                var msg = await udp.ReceiveAsync();
                var text = Encoding.UTF8.GetString(msg.Buffer);
                if (!text.StartsWith("s1xdeck?") || text.Length > 100) continue;
                await udp.SendAsync(Encoding.UTF8.GetBytes(Proof(msg.Buffer)), msg.RemoteEndPoint);
            }
            catch (SocketException) { } // Windows reports phones that vanished before the answer arrived
        }
    }

    /// Sound outputs and network addresses for the connections panel.
    static void LookAround()
    {
        devices = Sound.Devices();
        Net.Read();
        BroadcastState();
    }

    static object Named(Mixer.Device d) => new { id = d.Id, name = d.Name, on = d.On, main = d.Main };

    // ---- live connection ----

    static byte[] Bytes(object o) => JsonSerializer.SerializeToUtf8Bytes(o);
    public static void Broadcast(object o)
    {
        var bytes = Bytes(o);
        foreach (var c in clients.Keys) c.Out.Writer.TryWrite(bytes);
    }
    static void Broadcast(object o, Client except)
    {
        var bytes = Bytes(o);
        foreach (var c in clients.Keys) if (c != except) c.Out.Writer.TryWrite(bytes);
    }
    public static void BroadcastState() { if (!clients.IsEmpty) Broadcast(State()); }
    public static void BroadcastPages() => Broadcast(new { t = "pages", pages = Store.Cur.Pages });
    static void TellNews() { if (Interlocked.Exchange(ref Obs.News, null) is { } news) Broadcast(new { t = "toast", text = news }); }

    /// Pressed on the keyboard of the PC. Pages open on the phones.
    public static void PressFromKeyboard(string id) => Task.Run(async () =>
    {
        Broadcast(new { t = "pressed", id });
        try { await Actions.Press(id); TellNews(); }
        catch (Exception e) { Broadcast(new { t = "toast", text = e.Message }); }
        finally { BroadcastState(); }
    });

    /// Keeps the open Claude chats on the phones up to date.
    static async Task WatchClaude()
    {
        while (true)
        {
            foreach (var c in clients.Keys) if (c.Chat != null) ShowClaude(c);
            await Task.Delay(1000);
        }
    }
    static void ShowClaude(Client c)
    {
        try
        {
            if (c.Chat is not { } id || Claude.Read(id) is not var (stamp, content) || stamp == c.Stamp) return;
            c.Stamp = stamp;
            c.Out.Writer.TryWrite(Bytes(content));
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { } // the next look comes in a second
    }

    /// For the notification that the Android app keeps showing.
    static object? Notice()
    {
        var what = Store.Cur.Notice ?? Taskbar.Usual;
        var (first, second) = Taskbar.Lines(what);
        return first + second == "" ? null : new { parts = Taskbar.Notice(what), title = (Winter.On ? "🎄 " : "") + Program.Text("Verbunden mit ", "Connected to ") + Environment.MachineName, text = second == "" ? first : first == "" ? second : first + " · " + second };
    }

    static object State() => new
    {
        t = "state",
        obs = Obs.State,
        live = Obs.LiveSeconds, rec = Obs.RecordSeconds, play = Pc.PlaySeconds, timer = Countdown.Left, net = Pc.Speed is { } net ? new[] { net.Down, net.Up } : null, lost = Obs.Lost,
        stream = Taskbar.Stream,
        discord = Discord.State, twitch = Twitch.State, watches = Watches.State, switched = Actions.Switched.Keys, flows = Actions.Flows, panic = Panic.On, warn = Warn.Now, warnOn = Store.Cur.Warn, speak = Speech.State,
        levels = Mixer.Levels.Concat(Obs.Levels).ToDictionary(),
        stats = Pc.Stats.Concat(ClaudeLimit.Stats).ToDictionary(), claude = ClaudeLimit.State, screen = ScreenBar.State,
        games = Pc.Games,
        song = Pc.Song,
        mic = Mixer.Mic,
        mics = Mixer.Mics.Select(Named), outputs = Mixer.Outputs.Select(Named),
        update = Updater.State,
        chat = Chat.State,
        lyrics = Lyrics.State,
        overlays = Overlays.State,
        cams = Obs.AllCameras().Select(c => new { id = c.Id, name = c.Name, also = c.Also }),
        look = new { lang = Store.Cur.Lang, accent = Store.Cur.Accent, background = Store.Cur.Background, picture = Store.Cur.Picture ?? "", dim = Store.Cur.Dim, winter = Winter.Now, taskbar = Store.Cur.Taskbar ?? Taskbar.Usual, moved = Store.Cur.TaskbarAt != null, bar = BarStyle.Now.State, notice = Store.Cur.Notice ?? Taskbar.Usual },
        notice = Notice(),
        app = new
        {
            name = Environment.MachineName, paired = Store.Cur.Code != null, cable = Cable.State,
            version = Updater.Version, ram = (Environment.WorkingSet >> 20) / 10 * 10, // rounded, or the panel would redraw all the time
            admin = Environment.IsPrivilegedProcess, driverMissing = Pc.DriverMissing, driverProblem = Pc.DriverProblem, claude = ClaudeHook.On,
            dark = Dark.On, phones = Phones, names = PhoneNames, links = Net.Links, mobileData = Net.MobileData, devices, device = Store.Cur.Device, device2 = Store.Cur.Device2, autostart = Program.Autostart, before = File.Exists(Deck.Before),
        },
        asks = asks.Values.Select(a => new { id = a.Id, tool = a.Tool, input = a.Input, folder = a.Folder }),
    };

    static async Task Connect(HttpContext http)
    {
        if (!http.WebSockets.IsWebSocketRequest) { http.Response.StatusCode = 400; return; }
        using var ws = await http.WebSockets.AcceptWebSocketAsync();
        if (!Authed(http)) { await ws.CloseAsync((WebSocketCloseStatus)4401, "token", default); return; }

        var me = new Client(IPAddress.IsLoopback(http.Connection.RemoteIpAddress!) && http.Connection.LocalPort == Port, Channel.CreateUnbounded<byte[]>());
        me.Out.Writer.TryWrite(Bytes(new { t = "hello", local = me.Local, pages = Store.Cur.Pages }));
        me.Out.Writer.TryWrite(Bytes(Chat.Recent));
        me.Out.Writer.TryWrite(Bytes(Song.State));
        me.Out.Writer.TryWrite(Bytes(Stage.State));
        me.Out.Writer.TryWrite(Bytes(Auto.State));
        clients[me] = 0;
        BroadcastState();
        var writer = Task.Run(async () =>
        {
            await foreach (var m in me.Out.Reader.ReadAllAsync()) await ws.SendAsync(m, WebSocketMessageType.Text, true, default);
        });
        try
        {
            var buffer = new byte[16384];
            using var all = new MemoryStream();
            while (true)
            {
                var part = await ws.ReceiveAsync(buffer, default);
                if (part.MessageType == WebSocketMessageType.Close) break;
                all.Write(buffer, 0, part.Count);
                if (all.Length > 256 << 20) break; // far beyond any deck, only stops a runaway sender
                if (!part.EndOfMessage) continue;
                var msg = all.ToArray();
                all.SetLength(0);
                _ = Handle(me, msg);
            }
        }
        catch (WebSocketException) { }
        finally
        {
            clients.TryRemove(me, out _);
            me.Out.Writer.Complete();
            BroadcastState();
        }
        try { await writer; } catch (WebSocketException) { }
    }

    static async Task Handle(Client me, byte[] raw)
    {
        try
        {
            var m = JsonNode.Parse(raw)!;
            switch ((string?)m["t"])
            {
                case "press":
                    try { await Actions.Press((string?)m["id"], (string?)m["pick"] ?? "", (string?)m["way"] ?? "", (bool?)m["on"]); } finally { BroadcastState(); }
                    TellNews();
                    break;
                // shortcut: the last save wins if PC and phone edit in the same second, merge per tile if that ever hurts
                case "save" when Store.ValidPages(m["pages"]):
                    var pages = m["pages"]!.DeepClone().AsArray();
                    Store.Set(c => c with { Pages = pages });
                    Broadcast(new { t = "pages", pages }, except: me);
                    me.Out.Writer.TryWrite(Bytes(new { t = "saved" }));
                    break;
                case "device": Store.Set(c => c with { Device = (string?)m["id"] }); BroadcastState(); break;
                case "device2": Store.Set(c => c with { Device2 = (string?)m["id"] }); BroadcastState(); break;
                case "level":
                    var (key, percent) = ((string)m["key"]!, (int)m["value"]!);
                    if (key.StartsWith("obs:")) await Obs.SetLevel(key[4..], percent); else Mixer.Set(key, percent);
                    break;
                case "mixmute":
                    if ((string)m["key"]! is var which && which.StartsWith("obs:")) await Obs.Run("mute", which[4..], "toggle"); else Mixer.Change(which, "toggle");
                    BroadcastState();
                    break;
                // Chosen from a list instead of with a button of its own.
                case "pick" when (string?)m["type"] is "scene" or "cam" or "view" or "dcamdev" or "micdev" or "outdev" or "dsound" or "overlay":
                    try { await Actions.Run(new JsonObject { ["type"] = (string?)m["type"], ["name"] = (string?)m["name"], ["mode"] = (string?)m["mode"] }, ""); if ((string?)m["type"] is "cam" or "dcamdev" && (string?)m["on"] is { } on) await Actions.Camera(on); } finally { BroadcastState(); }
                    TellNews();
                    break;
                case "tabcode":
                    var (tab, code) = Tabs.Code((string?)m["page"] ?? "");
                    me.Out.Writer.TryWrite(Bytes(new { t = "tabcode", name = tab, code }));
                    break;
                case "tabread": me.Out.Writer.TryWrite(Bytes(new { t = "tab", page = Tabs.Read((string?)m["code"] ?? "") })); break;
                case "lyrics": Lyrics.Set(m); break;
                case "overlays":
                    var set = (string?)m["name"] ?? "";
                    switch ((string?)m["do"])
                    {
                        case "save": Overlays.Save(set); break;
                        case "load": Overlays.Load(set); break;
                        case "rename": Overlays.Rename(set, (string?)m["to"] ?? ""); break;
                        case "delete": Overlays.Delete(set); break;
                        case "add": me.Out.Writer.TryWrite(Bytes(new { t = "toast", text = $"„{Overlays.Add((string?)m["code"] ?? "")}“ ist gespeichert. Tippe darauf, um es zu laden." })); break;
                        case "code": me.Out.Writer.TryWrite(Bytes(new { t = "overlaycode", name = set, code = Overlays.Code(set), file = (bool?)m["file"] == true })); break;
                    }
                    BroadcastState();
                    break;
                case "iam":
                    (me.Name, me.Main, me.Title) = (Regex.Replace((string?)m["name"] ?? "", @"[\p{C}]", "").Trim() is { Length: > 0 } called ? called[..Math.Min(40, called.Length)] : null, me.Local && (bool?)m["main"] == true, (string?)m["title"]);
                    BroadcastState();
                    break;
                case "claudelimit" when me.Local: ClaudeLimit.Set((bool)m["on"]!); BroadcastState(); break;
                case "learn":
                    var learned = await Hotkeys.Learn();
                    me.Out.Writer.TryWrite(Bytes(new { t = "learned", id = (string?)m["id"], keys = learned?.Keys, name = learned?.Name }));
                    break;
                case "chat": await Chat.Set(m); break;
                case "overlaylook": Chat.SetOverlay((int?)m["size"], (int?)m["seconds"]); break;
                case "signin" when (string?)m["site"] is "youtube" or "tiktok": await Chat.SignInAgain((string)m["site"]!); break;
                case "overlay": await Obs.AddOverlay("s1xdeck Chat", $"http://127.0.0.1:{Port}/overlay", 576, 648, .02, .38, .6); break;
                case "twitch" when (string?)m["do"] == "run" && m["action"] is JsonObject act: await Twitch.Run(act, ""); break;
                case "twitch": await Twitch.Set(m, o => me.Out.Writer.TryWrite(Bytes(o))); break;
                case "rules" when m["test"] is { } tried: Auto.Test((string)tried!); break;
                case "rules" when m["list"] is JsonArray rules: Auto.Set(rules); break;
                case "speak": if ((string?)m["say"] is { } words) Speech.Say(words, own: true); else if ((bool?)m["stop"] == true) Speech.Stop(); else Speech.Set(m); BroadcastState(); break;
                case "warn": Store.Set(c => c with { Warn = (bool?)m["on"] ?? true }); BroadcastState(); break;
                case "stage": await Stage.Set(m, o => me.Out.Writer.TryWrite(Bytes(o))); break;
                case "lyricsoverlay": await Obs.AddOverlay("s1xdeck Songtext", $"http://127.0.0.1:{Port}/lyrics", Store.Cur.Lyrics?.Spread == true ? 1920 : 1240, Store.Cur.Lyrics?.Spread == true ? 1080 : 330, Store.Cur.Lyrics?.Spread == true ? 0 : .177, Store.Cur.Lyrics?.Spread == true ? 0 : .69, Store.Cur.Lyrics?.Spread == true ? 1 : .306); break;
                case "numbersoverlay": await Obs.AddOverlay("s1xdeck Anzeige", $"http://127.0.0.1:{Port}/numbers", 1200, 700, .02, .02, .65); break;
                case "songoverlay": await Obs.AddOverlay("s1xdeck Song", $"http://127.0.0.1:{Port}/song", 680, 680, .02, .03, .5); break;
                case "songlook": Song.Set(m); break;
                case "person": await Chat.OpenPerson((string?)m["id"] ?? ""); break;
                case "window" when me.Local && (string?)m["page"] is { } own && Store.Cur.Pages.Any(p => (string?)p!["id"] == own): Program.OpenWindow(own); break;
                case "look":
                    if ((string?)m["lang"] is { } lang) Store.SetLanguage(lang);
                    // "" is the color s1xdeck comes with.
                    if ((string?)m["accent"] is { } accent && Regex.IsMatch(accent, "^(#[0-9a-f]{6})?$")) Store.Set(c => c with { Accent = accent });
                    if ((string?)m["background"] is { } back && Regex.IsMatch(back, "^(#[0-9a-f]{6})?$")) Store.Set(c => c with { Background = back });
                    if ((string?)m["picture"] is { } picture && (picture == "" || File.Exists(Path.Combine(Store.Media, Path.GetFileName(picture))))) Store.Set(c => c with { Picture = Path.GetFileName(picture) });
                    if ((string?)m["winter"] is "snow" or "still" or "off") Store.Set(c => c with { Winter = (string)m["winter"]! });
                    if ((int?)m["dim"] is { } dim) Store.Set(c => c with { Dim = Math.Clamp(dim, 0, 90) });
                    if ((string?)m["taskbar"] is { } bar) Store.Set(c => c with { Taskbar = Taskbar.Known(bar) });
                    if ((string?)m["screen"] is { } screen) Store.Set(c => c with { Screen = Taskbar.Known(screen) });
                    if ((bool?)m["movescreen"] is { } move) ScreenBar.Move(move);
                    if ((string?)m["notice"] is { } notice) Store.Set(c => c with { Notice = Taskbar.Known(notice) });
                    if ((string?)m["stream"] is { } stream) Store.Set(c => c with { Stream = Taskbar.Known(stream) });
                    if (m["streambar"] is JsonObject inStream) Store.Set(c => c with { StreamStyle = BarStyle.InStream.With(inStream) });
                    if (m["bar"] is JsonObject s) Store.Set(c => c with { BarStyle = (c.BarStyle ?? new()).With(s) });
                    if (m["screenbar"] is JsonObject over) Store.Set(c => c with { ScreenStyle = BarStyle.OnScreen.With(over) });
                    if ((bool?)m["back"] == true) Store.Set(c => c with { TaskbarAt = null });
                    BroadcastState();
                    break;
                case "deckback":
                    using (var before = new MemoryStream(await File.ReadAllBytesAsync(Deck.Before))) LoadDeck(before);
                    break;
                case "chats": me.Out.Writer.TryWrite(Bytes(new { t = "chats", list = Claude.Chats().Select(c => new { id = c.Id, title = c.Title, folder = c.Folder, changed = c.Changed }) })); break;
                case "openchat": me.Chat = (string?)m["id"]; me.Stamp = null; ShowClaude(me); break;
                case "say":
                    var to = (string?)m["id"] ?? "";
                    try { await Claude.Send(to, (string?)m["text"] ?? "", (bool?)m["copy"] == true, other => me.Out.Writer.TryWrite(Bytes(new { t = "moved", from = to, to = other }))); }
                    catch (Exception e) when (e.Message == Claude.OpenOnPc) { me.Out.Writer.TryWrite(Bytes(new { t = "openonpc", id = to, text = (string?)m["text"] })); }
                    break;
                case "autostart": Program.Autostart = (bool)m["on"]!; BroadcastState(); break;
                case "discord" when me.Local: Discord.Setup(((string?)m["id"] ?? "").Trim(), ((string?)m["secret"] ?? "").Trim()); break;
                case "dsounds": await Discord.LoadSounds(); break;
                case "claude":
                    if (asks.TryGetValue((string?)m["id"] ?? "", out var ask)) ask.Answer.TrySetResult((bool?)m["allow"]);
                    break;
                case "hook": ClaudeHook.Set((bool)m["on"]!); BroadcastState(); break;
                case "pair" when me.Local:
                    if (Store.Cur.Code == null || (bool?)m["new"] == true) NewCode();
                    (pairUntil, wrong) = (DateTime.UtcNow.AddMinutes(15), 0);
                    me.Out.Writer.TryWrite(Bytes(new { t = "pair", code = Store.Cur.Code }));
                    break;
                case "admin" when me.Local: Program.RestartAsAdmin(); break;
                case "quit" when me.Local: Application.Exit(); break;
                case "obs": Obs.Setup(); break;
                case "checkupdate":
                    await Updater.Check();
                    BroadcastState();
                    if (Updater.State == null) me.Out.Writer.TryWrite(Bytes(new { t = "toast", text = "Du hast schon die neueste Version." }));
                    break;
                case "update":
                    var install = Updater.Install();
                    BroadcastState(); // "is loading"
                    try { await install; } finally { BroadcastState(); }
                    break;
                case "windows": me.Out.Writer.TryWrite(Bytes(new { t = "windows", list = Pc.Open().Select(w => new { id = w!.Value.Program, name = w.Value.Title }) })); break;
                case "apps": me.Out.Writer.TryWrite(Bytes(new { t = "apps", list = Apps.Find().Select(a => new { name = a.Name, path = a.Path }) })); break;
                case "icon" when Apps.Find().Find(a => a.Path == (string?)m["path"]) is { } app:
                    me.Out.Writer.TryWrite(Bytes(new { t = "icon", path = app.Path, file = Apps.SaveIcon(app) }));
                    break;
                case "lookaround": LookAround(); Obs.LookForCameras(); break;
                case "cable" when me.Local: await Cable.Switch((bool)m["on"]!); break;
                case "usb" when me.Local: await Net.PrepareUsb(); BroadcastState(); break;
            }
        }
        catch (Exception e)
        {
            Store.Log(e.ToString());
            me.Out.Writer.TryWrite(Bytes(new { t = "toast", text = e.Message }));
        }
    }

    // ---- uploads and Claude ----

    static async Task<IResult> Upload(HttpContext c, string name)
    {
        name = Path.GetFileName(name);
        var ext = Path.GetExtension(name).ToLowerInvariant();
        if (!mediaTypes.Contains(ext)) return Results.BadRequest("Diese Dateiart geht nicht. Nimm mp3, wav oder ein Bild.");
        var stem = string.Concat(Path.GetFileNameWithoutExtension(name).Split(Path.GetInvalidFileNameChars()));
        var target = stem + ext;
        for (var i = 2; File.Exists(Path.Combine(Store.Media, target)); i++) target = $"{stem} {i}{ext}";
        var path = Path.Combine(Store.Media, target);
        try
        {
            await using var f = File.Create(path);
            await c.Request.Body.CopyToAsync(f, c.RequestAborted);
        }
        catch { File.Delete(path); throw; }
        return Results.Json(new { file = target });
    }

    static async Task<IResult> Loaded(HttpContext c, Func<Stream, IResult> use)
    {
        c.Features.Get<IHttpMaxRequestBodySizeFeature>()!.MaxRequestBodySize = 1 << 30; // many sounds
        using var file = new FileStream(Path.GetTempFileName(), FileMode.Open, FileAccess.ReadWrite, FileShare.None, 81920, FileOptions.DeleteOnClose);
        await c.Request.Body.CopyToAsync(file, c.RequestAborted);
        file.Position = 0;
        try { return use(file); }
        catch (Exception e) { Store.Log(e.ToString()); return Results.BadRequest(e.Message); }
    }
    static void LoadDeck(Stream from)
    {
        Deck.Load(from, mediaTypes);
        BroadcastPages();
        BroadcastState();
    }

    /// Claude Code waits here until someone taps. An empty answer means "ask on the PC as usual".
    static async Task<IResult> AskPhone(HttpContext c)
    {
        var body = await JsonNode.ParseAsync(c.Request.Body);
        var tool = (string?)body?["tool_name"] ?? "?";
        // These two need a real answer, not just a yes.
        if (Phones == 0 || tool is "AskUserQuestion" or "ExitPlanMode") return Results.Ok();
        var ask = new Ask(Guid.NewGuid().ToString(), tool, body!["tool_input"], (string?)body["cwd"], new(TaskCreationOptions.RunContinuationsAsynchronously));
        asks[ask.Id] = ask;
        BroadcastState();
        try
        {
            if (await ask.Answer.Task.WaitAsync(c.RequestAborted) is not { } allow) return Results.Ok();
            return Results.Json(new
            {
                hookSpecificOutput = new
                {
                    hookEventName = "PermissionRequest",
                    decision = allow ? (object)new { behavior = "allow" } : new { behavior = "deny", message = "Am Handy abgelehnt." },
                },
            });
        }
        catch (OperationCanceledException) { return Results.Ok(); } // answered on the PC
        finally { asks.TryRemove(ask.Id, out _); BroadcastState(); }
    }
}
