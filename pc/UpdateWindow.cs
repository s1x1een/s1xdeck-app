namespace S1xDeck;

/// Pops up over everything as soon as there is a new version, even if only the tray icon is there. It never takes the keyboard away.
sealed class UpdateWindow : Form
{
    readonly Label title = new() { Font = new("Segoe UI Semibold", 14), Bounds = new(22, 18, 376, 30) },
        text = new() { Font = new("Segoe UI", 10), ForeColor = Color.FromArgb(190, 190, 198), Bounds = new(22, 54, 376, 96), AutoEllipsis = true, UseMnemonic = false };
    readonly Button install = Make(22), later = Make(214);
    readonly System.Windows.Forms.Timer timer = new() { Interval = 1000 };
    string? postponed, problem; // the version that waits, and what went wrong
    DateTime until;

    protected override bool ShowWithoutActivation => true;
    protected override CreateParams CreateParams { get { var p = base.CreateParams; p.ExStyle |= 0x8 /* topmost */; return p; } }

    static Button Make(int x)
    {
        var b = new Button { Font = new("Segoe UI Semibold", 10.5f), FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(40, 40, 47), Bounds = new(x, 162, 184, 44), Cursor = Cursors.Hand };
        b.FlatAppearance.BorderColor = Color.FromArgb(70, 70, 80);
        return b;
    }

    public UpdateWindow()
    {
        (Text, FormBorderStyle, MaximizeBox, MinimizeBox, StartPosition) = ("s1xdeck Update", FormBorderStyle.FixedDialog, false, false, FormStartPosition.Manual);
        (AutoScaleMode, AutoScaleDimensions, ClientSize) = (AutoScaleMode.Dpi, new SizeF(96, 96), new Size(420, 226));
        (BackColor, ForeColor, Icon) = (Color.FromArgb(14, 14, 17), Color.White, Icon.ExtractAssociatedIcon(Environment.ProcessPath!));
        Winter.Dress(this, title);
        Controls.AddRange([title, text, install, later]);
        install.Click += async (_, _) =>
        {
            problem = null;
            try { var work = Updater.Install(); Look(); await work; }
            catch (Exception e) { Store.Log(e.ToString()); problem = Program.Text("Das hat nicht geklappt: ", "That did not work: ") + e.Message; }
            Look();
        };
        later.Click += (_, _) => Later();
        FormClosing += (_, e) => { if (e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; Later(); } };
        timer.Tick += (_, _) => Look();
        timer.Start();
    }

    void Later() { (postponed, until, problem) = (Updater.Found?.Version, DateTime.Now.AddDays(1), null); Hide(); }

    void Look()
    {
        if (Updater.Found is not { } r || !Updater.Busy && postponed == r.Version && DateTime.Now < until) { if (Visible) Hide(); return; }
        if (!Visible && Taskbar.FullScreen) return; // comes when the game is closed or minimized
        title.Text = Program.Text($"Neues Update: Version {r.Version}", $"New update: version {r.Version}");
        text.Text = Updater.Busy ? Program.Text("Wird geladen. s1xdeck startet danach von selbst neu …", "Loading. s1xdeck then restarts by itself …")
            : problem ?? (r.Notes != "" ? r.Notes : Program.Text("s1xdeck wird geladen und neu gestartet. Deine Knöpfe bleiben.", "s1xdeck is loaded and restarted. Your buttons stay."));
        install.Text = Program.Text("Jetzt installieren", "Install now");
        later.Text = Program.Text("Später", "Later");
        install.BackColor = ColorTranslator.FromHtml(Store.Cur.Accent is { Length: 7 } own ? own : "#c4122b");
        install.ForeColor = install.BackColor.GetBrightness() > .62 ? Color.Black : Color.White;
        install.Enabled = later.Enabled = !Updater.Busy;
        if (Visible) return;
        Show();
        var free = Screen.PrimaryScreen!.WorkingArea; // beside the clock, where Windows shows its own news
        Location = new(free.Right - Width - 14, free.Bottom - Height - 14);
    }
}
