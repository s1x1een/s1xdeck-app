using System.Text.Json.Nodes;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace S1xDeck;

/// A normal browser window (Edge) in which the user signs in to YouTube or TikTok. Afterwards it moves off the screen,
/// and reader.js passes on the chat messages that stand on the page. Passwords and cookies stay in the browser.
sealed class ChatBrowser : Form
{
    public static readonly string Folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "s1xdeck", "browser");
    static readonly string? fake = Environment.GetEnvironmentVariable("S1XDECK_CHAT_PAGES"); // tests bring their own pages
    static readonly Dictionary<string, ChatBrowser> open = [];
    static Task<CoreWebView2Environment>? environment;

    readonly WebView2 view = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(14, 14, 17) };
    readonly Panel bar = new() { Dock = DockStyle.Top, Height = 56, BackColor = Color.FromArgb(24, 24, 29) };
    readonly Label told = new() { Dock = DockStyle.Fill, ForeColor = Color.White, Font = new Font("Segoe UI", 11), TextAlign = ContentAlignment.MiddleLeft, Padding = new(12, 0, 0, 0), UseMnemonic = false };
    readonly string site, name;
    readonly CancellationToken stop;
    TaskCompletionSource<bool>? given; // the user has the window, until "Done"
    DateTime loaded, heard;

    ChatBrowser(string site, string name, CancellationToken stop)
    {
        (this.site, this.name, this.stop) = (site, name, stop);
        Text = "s1xdeck – " + Title(site);
        Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!);
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        Size = new(1000, 760);
        Hide(this);
        var done = new Button { Text = Program.Text("Fertig", "Done"), Dock = DockStyle.Right, Width = 130, FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(180, 18, 40), ForeColor = Color.White, Font = new Font("Segoe UI Semibold", 12) };
        done.Click += (_, _) => given?.TrySetResult(true);
        bar.Controls.Add(told);
        bar.Controls.Add(done);
        Controls.Add(view);
        Controls.Add(bar);
        FormClosing += (_, e) => { if (e.CloseReason == CloseReason.UserClosing && given != null) { e.Cancel = true; given.TrySetResult(true); } };
    }

    static string Title(string site) => site == "youtube" ? "YouTube" : "TikTok";
    protected override bool ShowWithoutActivation => true;
    static void Hide(Form f) => f.Location = new(SystemInformation.VirtualScreen.Right + 200, SystemInformation.VirtualScreen.Bottom + 200);

    static async Task<ChatBrowser> Open(string site, string name, CancellationToken stop)
    {
        if (open.TryGetValue(site, out var there)) return there;
        var w = new ChatBrowser(site, name, stop);
        try
        {
            w.Show();
            // Off the screen, Edge would otherwise put the page to sleep and the chat would stand still.
            environment ??= CoreWebView2Environment.CreateAsync(null, Folder, new CoreWebView2EnvironmentOptions(
                "--disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-background-timer-throttling"));
            await w.view.EnsureCoreWebView2Async(await environment);
            var core = w.view.CoreWebView2;
            core.IsMuted = true;
            using var s = new StreamReader(typeof(ChatBrowser).Assembly.GetManifestResourceStream("reader.js")!);
            await core.AddScriptToExecuteOnDocumentCreatedAsync($"window.s1xdeckSite = '{site}';\n" + await s.ReadToEndAsync());
            core.WebMessageReceived += (_, e) => w.Heard(e);
        }
        catch (Exception e)
        {
            environment = null;
            w.Dispose();
            throw e is WebView2RuntimeNotFoundException ? new Exception("Auf diesem PC fehlt „Microsoft Edge WebView2“. Installiere es kostenlos von Microsoft und schalte den Chat noch einmal ein.") : e;
        }
        return open[site] = w;
    }

    public static Task<bool> SignIn(string site, string name, CancellationToken stop) => Program.OnWindow(async () =>
    {
        var w = await Open(site, name, stop);
        w.view.CoreWebView2.Navigate(fake != null ? $"{fake}/login" : site == "youtube" ? "https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fwww.youtube.com%2F" : "https://www.tiktok.com/login");
        return await w.Give(Program.Text($"Melde dich hier bei {Title(site)} an, dann klick auf „Fertig“. s1xdeck liest nur den Chat, nie dein Passwort.", $"Sign in to {Title(site)} here, then click “Done”. s1xdeck only reads the chat, never your password."));
    });

    /// Brings the window to the user and takes it away again after "Done".
    async Task<bool> Give(string text)
    {
        given?.TrySetResult(true);
        var mine = given = new();
        told.Text = text;
        bar.Visible = true;
        CenterToScreen();
        TopMost = true; Activate(); TopMost = false;
        using var _ = stop.Register(() => mine.TrySetCanceled());
        try { return await mine.Task; }
        finally { if (given == mine) { given = null; bar.Visible = false; Hide(this); } }
    }

    /// The chat page with the menu of this person open: YouTube and TikTok offer timeouts and bans only there.
    public static Task<bool> ShowPerson(string site, string who, string mark) => Program.OnWindow(async () =>
    {
        if (!open.TryGetValue(site, out var w) || w.view.CoreWebView2 is not { } core) throw new Exception("Schalte zuerst den Live-Chat ein.");
        static string Js(string s) => System.Text.Json.JsonSerializer.Serialize(s);
        var found = await core.ExecuteScriptAsync($"window.s1xdeckShow?.({Js(who)}, {Js(mark)})") == "true";
        var done = w.Give(found ? Program.Text($"{who} bei {Title(site)}: such dir im Menü aus, was passieren soll. Danach „Fertig“.", $"{who} on {Title(site)}: choose in the menu what should happen. Then “Done”.")
            : Program.Text($"{who} steht nicht mehr im Chat. Such die Person hier selbst. Danach „Fertig“.", $"{who} is no longer in the chat. Look for them here yourself. Then “Done”."));
        _ = done.ContinueWith(_ => core.ExecuteScriptAsync("window.s1xdeckShow?.()"), CancellationToken.None, TaskContinuationOptions.OnlyOnRanToCompletion, TaskScheduler.FromCurrentSynchronizationContext());
        return true;
    });

    public static Task<bool> Read(string site, string name, CancellationToken stop) => Program.OnWindow(async () =>
    {
        var w = await Open(site, name, stop);
        w.bar.Visible = false;
        _ = w.Loop();
        return true;
    });

    /// Loads the page of the channel, and again after a while of silence: the stream may have started or ended meanwhile.
    async Task Loop()
    {
        while (!stop.IsCancellationRequested)
        {
            loaded = DateTime.UtcNow;
            Chat.Hint(site, "Suche den Livestream …");
            view.CoreWebView2.Navigate(fake != null ? $"{fake}/{site}/{name}" : site == "youtube" ? $"https://www.youtube.com/@{Uri.EscapeDataString(name)}/live" : $"https://www.tiktok.com/@{Uri.EscapeDataString(name)}/live");
            do try { await Task.Delay(TimeSpan.FromSeconds(fake != null ? 5 : 60), stop); } catch (OperationCanceledException) { return; }
            while (given != null || DateTime.UtcNow - heard < TimeSpan.FromMinutes(5));
            if (heard < loaded) Chat.Hint(site, "Gerade kein Livestream gefunden. Ich schaue jede Minute nach.");
            try { await Task.Delay(1500, stop); } catch (OperationCanceledException) { return; } // long enough to read the hint
        }
    }

    void Heard(CoreWebView2WebMessageReceivedEventArgs e)
    {
        JsonNode? m;
        try { m = JsonNode.Parse(e.WebMessageAsJson); } catch (System.Text.Json.JsonException) { return; }
        static string Cut(JsonNode? n, int max) => (n is JsonValue v && v.TryGetValue<string>(out var s) ? s : "").Trim() is var t && t.Length > max ? t[..max] : t;
        // YouTube: the page of the stream names the video, its chat has a page of its own.
        if (Cut(m?["video"], 20) is { Length: 11 } video && video.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_'))
        {
            view.CoreWebView2.Navigate(fake != null ? $"{fake}/live_chat/{video}" : $"https://www.youtube.com/live_chat?is_popout=1&v={video}");
            return;
        }
        if ((bool?)m?["ready"] == true) { heard = DateTime.UtcNow; Chat.Hint(site, ""); return; }
        var parts = new JsonArray();
        foreach (var p in (m?["parts"] as JsonArray ?? []).Take(60))
            if (p is JsonObject) { if (Cut(p["src"], 600) is var src && src.StartsWith("https://")) parts.Add(new JsonObject { ["src"] = src, ["alt"] = Cut(p["alt"], 60) }); }
            else if (Cut(p, 500) is { Length: > 0 } text) parts.Add(text);
        var who = Cut(m?["name"], 60);
        if (who == "" || parts.Count == 0) return;
        heard = DateTime.UtcNow;
        Chat.Hint(site, "");
        // After loading again, the page shows old messages once more.
        if (DateTime.UtcNow - loaded < TimeSpan.FromSeconds(20) && Chat.Known(site, who, parts)) return;
        Chat.Add(site, who, null, parts, Cut(m?["mark"], 200));
    }

    public static Task<bool> CloseAll() => Program.OnWindow(() =>
    {
        foreach (var w in open.Values) w.Dispose();
        open.Clear();
        environment = null;
        return Task.FromResult(true);
    });
}
