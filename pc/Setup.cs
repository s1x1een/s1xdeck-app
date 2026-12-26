using System.Diagnostics;
using System.Drawing.Drawing2D;
using Microsoft.Win32;

namespace S1xDeck;

/// The downloaded file installs itself: ask for the language, copy to the program folder, start menu, desktop, entry under "Installed apps".
static class Setup
{
    static readonly string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "s1xdeck");
    static readonly string exe = Path.Combine(dir, "s1xdeck.exe");
    static string Link(Environment.SpecialFolder folder) => Path.Combine(Environment.GetFolderPath(folder), "s1xdeck.lnk");
    static readonly string[] links = [Link(Environment.SpecialFolder.Programs), Link(Environment.SpecialFolder.DesktopDirectory)];
    const string entry = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\s1xdeck";

    public static bool Installed => string.Equals(Environment.ProcessPath, exe, StringComparison.OrdinalIgnoreCase);

    /// Shows the window. A click on a language installs.
    public static void Ask()
    {
        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Application.EnableVisualStyles();
        using var window = new Form
        {
            Text = "s1xdeck", FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false, StartPosition = FormStartPosition.CenterScreen,
            AutoScaleMode = AutoScaleMode.Dpi, AutoScaleDimensions = new SizeF(96, 96), ClientSize = new Size(460, 300), BackColor = Color.FromArgb(14, 14, 17), ForeColor = Color.White, Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!),
        };
        var title = new Label { Text = "s1xdeck", Font = new Font("Segoe UI Semibold", 22), TextAlign = ContentAlignment.MiddleCenter, Bounds = new(0, 18, 460, 46) };
        var text = new Label { Text = "Which language?  ·  Welche Sprache?", Font = new Font("Segoe UI", 11), ForeColor = Color.FromArgb(190, 190, 198), TextAlign = ContentAlignment.MiddleCenter, Bounds = new(0, 66, 460, 30) };
        Winter.Dress(window, title);
        window.Controls.AddRange([title, text]);
        foreach (var (lang, name, x) in new[] { ("de", "Deutsch", 40), ("en", "English", 240) })
        {
            var b = new Button
            {
                Text = name, Name = lang, AccessibleName = name, Font = new Font("Segoe UI Semibold", 12), Image = Flag(lang), TextImageRelation = TextImageRelation.ImageAboveText, Padding = new(0, 20, 0, 0),
                FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(32, 32, 38), Bounds = new(x, 112, 180, 150), Cursor = Cursors.Hand,
            };
            b.FlatAppearance.BorderColor = Color.FromArgb(70, 70, 80);
            b.FlatAppearance.MouseOverBackColor = Color.FromArgb(120, 16, 36);
            b.Click += async (_, _) =>
            {
                foreach (var other in window.Controls.OfType<Button>()) other.Enabled = false;
                text.Text = lang == "de" ? "Wird installiert …" : "Installing …";
                try { await Task.Run(() => Install(lang)); window.Close(); }
                catch (Exception e)
                {
                    MessageBox.Show(window, (lang == "de" ? "Das hat nicht geklappt: " : "That did not work: ") + e.Message, "s1xdeck");
                    foreach (var other in window.Controls.OfType<Button>()) other.Enabled = true;
                }
            };
            window.Controls.Add(b);
        }
        Application.Run(window);
    }

    public static void Install(string lang)
    {
        Stop();
        Directory.CreateDirectory(dir);
        File.Copy(Environment.ProcessPath!, exe, overwrite: true);
        Store.Load();
        Store.SetLanguage(lang);
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell")!)!;
        foreach (var path in links)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            var link = shell.CreateShortcut(path);
            link.TargetPath = exe;
            link.WorkingDirectory = dir;
            link.Save();
        }
        using (var k = Registry.CurrentUser.CreateSubKey(entry))
        {
            foreach (var (name, value) in new[] { ("DisplayName", "s1xdeck"), ("DisplayVersion", Updater.Version), ("Publisher", "s1xdeck"), ("DisplayIcon", exe), ("InstallLocation", dir), ("UninstallString", $"\"{exe}\" --uninstall") })
                k.SetValue(name, value);
            k.SetValue("EstimatedSize", (int)(new FileInfo(exe).Length / 1024));
            k.SetValue("NoModify", 1);
            k.SetValue("NoRepair", 1);
        }
        Process.Start(new ProcessStartInfo(exe) { UseShellExecute = true, WorkingDirectory = dir });
    }

    /// Asks, then removes everything the setup made. quiet: for tests, keeps the buttons.
    public static void Uninstall(bool quiet)
    {
        Store.Load();
        var answer = quiet ? DialogResult.No : MessageBox.Show(Program.Text("Auch deine Knöpfe, Sounds und Einstellungen löschen?", "Also delete your buttons, sounds and settings?"),
            Program.Text("s1xdeck deinstallieren", "Uninstall s1xdeck"), MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2);
        if (answer == DialogResult.Cancel) return;
        Stop();
        if (ClaudeHook.On) ClaudeHook.Set(false);
        if (ClaudeLimit.On) ClaudeLimit.Set(false);
        Program.Autostart = false;
        foreach (var path in links) File.Delete(path);
        Registry.CurrentUser.DeleteSubKeyTree(entry, false);
        Remove(ChatBrowser.Folder); // the sign-ins of the chat
        Cable.Remove();
        if (answer == DialogResult.Yes) Remove(Store.Dir);
        // A running exe cannot delete itself, so a small command does it a moment later. The folder only goes if it is empty.
        if (Installed) Process.Start(new ProcessStartInfo("cmd.exe", $"/d /c ping -n 3 127.0.0.1 >nul & del \"{exe}\" \"{exe}.alt\" 2>nul & rmdir \"{dir}\"") { CreateNoWindow = true, WorkingDirectory = Path.GetTempPath() });
    }

    /// The chat windows of Edge end a little later than s1xdeck and hold on to their files until then.
    internal static void Remove(string folder)
    {
        for (var i = 0; Directory.Exists(folder); i++)
            try { Directory.Delete(folder, true); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                if (i == 40) { MessageBox.Show(Program.Text("Diesen Ordner konnte ich nicht löschen, lösch ihn bitte selbst: ", "I could not delete this folder, please delete it yourself: ") + folder, "s1xdeck"); return; }
                Thread.Sleep(250);
            }
    }

    static void Stop()
    {
        foreach (var p in Process.GetProcesses().Where(p => p.Id != Environment.ProcessId && p.ProcessName.StartsWith("s1xdeck", StringComparison.OrdinalIgnoreCase)))
            try { p.Kill(); p.WaitForExit(5000); }
            catch (System.ComponentModel.Win32Exception)
            {
                throw new Exception(Program.Text("Das alte s1xdeck läuft noch mit Admin-Rechten. Beende es zuerst: unten rechts neben der Uhr Rechtsklick auf das Symbol → Beenden.",
                    "The old s1xdeck is still running as admin. Close it first: right-click its icon next to the clock → Quit."));
            }
    }

    static Bitmap Flag(string lang)
    {
        var b = new Bitmap(96, 60);
        using var g = Graphics.FromImage(b);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        if (lang == "de")
        {
            foreach (var (color, i) in new[] { (Color.Black, 0), (Color.FromArgb(221, 0, 0), 1), (Color.FromArgb(255, 206, 0), 2) }) { using var brush = new SolidBrush(color); g.FillRectangle(brush, 0, i * 20, 96, 20); }
            return b;
        }
        g.Clear(Color.FromArgb(1, 33, 105));
        void Lines(Color color, float width, params (int, int, int, int)[] lines) { using var pen = new Pen(color, width); foreach (var (a, c, d, e) in lines) g.DrawLine(pen, a, c, d, e); }
        Lines(Color.White, 12, (0, 0, 96, 60), (0, 60, 96, 0));
        Lines(Color.FromArgb(200, 16, 46), 4, (0, 0, 96, 60), (0, 60, 96, 0));
        Lines(Color.White, 20, (48, 0, 48, 60), (0, 30, 96, 30));
        Lines(Color.FromArgb(200, 16, 46), 12, (48, 0, 48, 60), (0, 30, 96, 30));
        return b;
    }
}
