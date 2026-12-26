namespace S1xDeck;

/// The menu on the icon next to the clock and on the display in the taskbar: everything important without opening a window.
static class RightClick
{
    static string T(string german, string english) => Program.Text(german, english);

    public static ContextMenuStrip Menu()
    {
        var menu = new ContextMenuStrip();
        Fill(menu);
        menu.Opening += (_, e) => { Fill(menu); e.Cancel = false; }; // what is ticked changes all the time
        return menu;
    }

    static void Fill(ContextMenuStrip menu)
    {
        foreach (var old in menu.Items.Cast<ToolStripItem>().ToArray()) old.Dispose();
        ToolStripMenuItem Item(string text, Action click, bool on = false) => new(text.Replace("&", "&&"), null, (_, _) => { try { click(); } catch (Exception e) { Store.Log(e.ToString()); MessageBox.Show(e.Message, "s1xdeck"); } }) { Checked = on };
        ToolStripMenuItem More(string text, bool stays, params ToolStripItem[] items)
        {
            var m = new ToolStripMenuItem(text);
            m.DropDownItems.AddRange(items);
            if (stays) m.DropDown.Closing += (_, e) => e.Cancel = e.CloseReason == ToolStripDropDownCloseReason.ItemClicked; // several in one go
            return m;
        }
        ToolStripMenuItem Shown(string key, string text)
        {
            var i = Item(text, () => { }, (Store.Cur.Taskbar ?? Taskbar.Usual).Split(',').Contains(key));
            i.CheckOnClick = true;
            i.CheckedChanged += (_, _) =>
            {
                var rest = (Store.Cur.Taskbar ?? Taskbar.Usual).Split(',').Where(k => k != "" && k != key);
                Store.Set(c => c with { Taskbar = string.Join(",", i.Checked ? rest.Append(key) : rest) });
                Server.BroadcastState();
            };
            return i;
        }
        var style = BarStyle.Now;
        ToolStripMenuItem Style(string text, BarStyle next) => Item(text, () => { Store.Set(c => c with { BarStyle = next }); Server.BroadcastState(); }, style == next);

        menu.Items.AddRange([
            Item(T("Öffnen", "Open"), () => Program.OpenWindow()),
            More(T("In eigenem Fenster", "In its own window"), false, [.. Store.Cur.Pages.Select(p => (Id: (string)p!["id"]!, Name: (string?)p["name"] ?? "", Board: (string?)p["board"] ?? ""))
                .Select(p => Item((p.Board == "" ? "" : p.Board + ": ") + p.Name, () => Program.OpenWindow(p.Id)))]),
            new ToolStripSeparator(),
            More(T("In der Taskleiste zeigen", "Show in the taskbar"), true, Shown("phones", T("Verbundene Handys", "Connected phones")), Shown("volume", T("Lautstärke", "Volume")), Shown("mic", T("Mikro an oder stumm", "Mic on or muted")),
                Shown("cpu", T("CPU-Auslastung", "CPU load")), Shown("cpuTemp", T("CPU-Temperatur", "CPU temperature")), Shown("gpu", T("GPU-Auslastung", "GPU load")), Shown("gpuTemp", T("GPU-Temperatur", "GPU temperature")), Shown("ram", "RAM"),
                Shown("live", T("Live seit", "Live for")), Shown("game", T("Aktives Spiel", "Current game")), Shown("song", T("Spotify-Song", "Spotify song")), Shown("claude5", T("Claude-Limit (5 Stunden)", "Claude limit (5 hours)")), Shown("claudeWeek", T("Claude-Limit (Woche)", "Claude limit (week)"))),
            More(T("Stil", "Style"), false, [.. new[] { ("plain", "Durchsichtig", "See-through"), ("dark", "Dunkles Feld", "Dark field"), ("light", "Helles Feld", "Light field"), ("glass", "Glas", "Glass"), ("color", "Farbiges Feld", "Colored field"), ("outline", "Nur Rahmen", "Only a frame") }.Select(l => Style(T(l.Item2, l.Item3), style with { Look = l.Item1 })), new ToolStripSeparator(),
                Style(T("Symbole mit Zahl", "Symbols with a number"), style with { Icons = true, Numbers = true }), Style(T("Nur Symbole", "Only symbols"), style with { Icons = true, Numbers = false }),
                Style(T("Zahlen mit Namen darüber", "Numbers with the name above"), style with { Icons = false, OneLine = false }), Style(T("Name und Zahl in einer Zeile", "Name and number in one line"), style with { Icons = false, OneLine = true }), new ToolStripSeparator(),
                .. new[] { (10, "Klein", "Small"), (12, "Normal", "Normal"), (15, "Groß", "Large"), (20, "Sehr groß", "Very large"), (28, "Riesig", "Huge") }.Select(z => Style(T(z.Item2, z.Item3), style with { Size = z.Item1 })), new ToolStripSeparator(),
                Item(T("Alles einstellen …", "Set up everything …"), () => Program.OpenWindow(to: "settings:taskbar"), false)]),
            new ToolStripSeparator(),
            Item(T("PC-Ton aus", "PC sound off"), () => { Mixer.Change("master", "toggle"); Server.BroadcastState(); }, Mixer.Levels.GetValueOrDefault("master", 1) == 0),
            Item(T("Mikro überall stumm", "Mute mic everywhere"), () => { Mixer.SetMic("toggle", ""); Server.BroadcastState(); }, Mixer.Mic == false),
            new ToolStripSeparator(),
            Item(T("Bildschirm aus, PC läuft weiter", "Screen off, PC keeps running"), () => _ = Dark.Switch(), Dark.On),
            Item(T("Songtext auf dem Bildschirm", "Lyrics on the screen"), () => { Lyrics.Switch("toggle"); Server.BroadcastState(); }, Store.Cur.Lyrics?.On == true),
            Item(T("Songtext verschieben", "Move the lyrics"), () => Lyrics.Move(true)),
            Item(T("Anzeige auf dem Bildschirm verschieben", "Move the display on the screen"), () => ScreenBar.Move(true)),
            new ToolStripSeparator(),
            Item(T("Einstellungen", "Settings"), () => Program.OpenWindow(to: "settings")),
            Item(T("Mit Windows starten", "Start with Windows"), () => { Program.Autostart = !Program.Autostart; Server.BroadcastState(); }, Program.Autostart),
            new ToolStripSeparator(),
            Item(T("Beenden", "Quit"), Application.Exit),
        ]);
    }
}
