// A window that writes down every key and text it receives (test/pc.js reads it). The title makes it count as a running game.
using System.Text;

static class Program
{
    [STAThread]
    static void Main()
    {
        static void Log(string line) => File.AppendAllText(@"Z:\tmp\s1xdeck-keys.txt", line + "\n", new UTF8Encoding(false));
        var form = new Form { Text = "Minecraft Testfenster", Width = 500, Height = 300, TopMost = true };
        var box = new TextBox { Multiline = true, Dock = DockStyle.Fill };
        box.KeyDown += (_, e) => Log("DOWN " + e.KeyData);
        box.KeyUp += (_, e) => Log("UP " + e.KeyCode);
        box.TextChanged += (_, _) => Log("TEXT " + box.Text.Replace("\r\n", "|"));
        form.Controls.Add(box);
        Application.Run(form);
    }
}
