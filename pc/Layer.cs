using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Runtime.InteropServices;

namespace S1xDeck;

/// A see-through window without a frame that lies on top of everything, shows one picture and never takes the focus.
abstract class Layer : Form
{
    protected Layer(string title)
    {
        (FormBorderStyle, ShowInTaskbar, StartPosition, Text) = (FormBorderStyle.None, false, FormStartPosition.Manual, title);
        _ = Handle;
    }
    protected override CreateParams CreateParams
    {
        get { var p = base.CreateParams; p.ExStyle |= 0x80000 /* see-through */ | 0x8000000 /* never takes the focus */ | 0x80 /* not in Alt+Tab */ | 8 /* on top */; return p; }
    }

    /// It comes and goes with every song. That must never take a game out of the foreground.
    protected override bool ShowWithoutActivation => true;

    /// True: the mouse reaches what lies below, such as a game.
    protected bool ClicksThrough { set { var style = GetWindowLong(Handle, -20); _ = SetWindowLong(Handle, -20, value ? style | 0x20 : style & ~0x20); } }

    /// Again and again: a click on the taskbar, for example, puts that above every other window.
    protected void ToFront(int x, int y) => SetWindowPos(Handle, -1, x, y, 0, 0, 0x11 /* keep size and focus */);

    /// Where Draw has put it. Left and Top still say the old place for a moment.
    protected Point Spot { get; private protected set; }

    /// How strong it is as a whole, in percent.
    protected int Strong { get; set; } = 100;
    /// Uses the transparency of the picture, and that of the whole on top.
    int Blend => 0x01000000 | 255 * Strong / 100 << 16;

    /// Only how strong it is and where, without painting again.
    protected void Fade(int strong, int x, int y)
    {
        (Strong, Spot) = (strong, new(x, y));
        var blend = Blend;
        UpdateLayeredWindow(Handle, 0, 0, 0, 0, 0, 0, ref blend, 2);
        ToFront(x, y);
    }

    /// Picture, size and place change in one go, or a wider picture would stick out for a moment.
    protected void Draw(Bitmap picture, Point at)
    {
        Spot = at;
        var (screen, memory) = (GetDC(0), CreateCompatibleDC(0));
        var bits = picture.GetHbitmap(Color.FromArgb(0));
        var before = SelectObject(memory, bits);
        try
        {
            var (size, from, blend) = (picture.Size, Point.Empty, Blend);
            UpdateLayeredWindow(Handle, screen, ref at, ref size, memory, ref from, 0, ref blend, 2);
            Bounds = new(at, size);
        }
        finally { SelectObject(memory, before); DeleteObject(bits); DeleteDC(memory); _ = ReleaseDC(0, screen); }
    }

    /// An empty picture to paint on. clicks: fully transparent spots would let the mouse through.
    protected static (Bitmap, Graphics) Canvas(float width, float height, bool clicks)
    {
        var b = new Bitmap(Math.Max(1, (int)Math.Ceiling(width)), Math.Max(1, (int)Math.Ceiling(height)), PixelFormat.Format32bppPArgb);
        var g = Graphics.FromImage(b);
        (g.SmoothingMode, g.TextRenderingHint) = (SmoothingMode.AntiAlias, TextRenderingHint.AntiAliasGridFit);
        if (clicks) g.Clear(Color.FromArgb(1, 0, 0, 0));
        return (b, g);
    }

    protected static GraphicsPath Round(RectangleF field, float r)
    {
        var shape = new GraphicsPath();
        r = Math.Min(r, Math.Min(field.Width, field.Height) / 2);
        if (r < .5f) { shape.AddRectangle(field); return shape; }
        foreach (var (x, y, from) in new[] { (field.Left, field.Top, 180), (field.Right - 2 * r, field.Top, 270), (field.Right - 2 * r, field.Bottom - 2 * r, 0), (field.Left, field.Bottom - 2 * r, 90) }) shape.AddArc(x, y, 2 * r, 2 * r, from, 90);
        shape.CloseFigure();
        return shape;
    }

    protected static Color Accent => ColorTranslator.FromHtml(Store.Cur.Accent is { Length: 7 } own ? own : "#c4122b");

    /// The screen it stands on, or the main one.
    protected static Rectangle ScreenAt(int? x, int? y) => (x is { } a && y is { } b ? Screen.FromPoint(new(a, b + 1)) : Screen.PrimaryScreen!).Bounds;

    [DllImport("user32.dll")] protected static extern int GetDpiForWindow(nint window);
    [DllImport("user32.dll")] static extern int GetWindowLong(nint window, int what);
    [DllImport("user32.dll")] static extern int SetWindowLong(nint window, int what, int value);
    [DllImport("user32.dll")] static extern bool SetWindowPos(nint window, nint after, int x, int y, int w, int h, int flags);
    [DllImport("user32.dll")] static extern nint GetDC(nint window);
    [DllImport("user32.dll")] static extern int ReleaseDC(nint window, nint dc);
    [DllImport("user32.dll")] static extern bool UpdateLayeredWindow(nint window, nint screen, ref Point at, ref Size size, nint from, ref Point corner, int key, ref int blend, int flags);
    [DllImport("user32.dll")] static extern bool UpdateLayeredWindow(nint window, nint screen, nint at, nint size, nint from, nint corner, int key, ref int blend, int flags);
    [DllImport("gdi32.dll")] static extern nint CreateCompatibleDC(nint dc);
    [DllImport("gdi32.dll")] static extern nint SelectObject(nint dc, nint o);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(nint o);
    [DllImport("gdi32.dll")] static extern bool DeleteDC(nint dc);
}

/// Lies over games without catching a click. While Moving it can be dragged, a plain click ends that.
abstract class Floating : Layer
{
    bool moving, moved;
    Grid? grid;
    protected Point? Grabbed { get; private set; }

    protected Floating(string title) : base(title) => ClicksThrough = true;

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    public bool Moving
    {
        get => moving;
        set => BeginInvoke(() =>
        {
            moving = value;
            ClicksThrough = !value;
            if (!value) { grid?.Dispose(); grid = null; }
            Look();
            Server.BroadcastState();
        });
    }
    protected static string Tip => Program.Text("Ziehen zum Verschieben, Klick = fertig", "Drag to move, click = done");

    protected abstract void Look();
    /// The new middle of the upper edge.
    protected abstract void Keep(int x, int y);

    /// picture: a new one, or null if it only has to stay in front. x: the middle.
    protected void Place(Bitmap? picture, int x, int y, Rectangle screen)
    {
        var size = picture?.Size ?? Size;
        Point at;
        if (Grabbed is { } from)
        {
            // The next line of the song while it is being dragged: the middle stays, and stays under the hand.
            var wider = size.Width / 2 - Width / 2;
            (at, Grabbed) = (new(Left - wider, Top), new(from.X + wider, from.Y));
        }
        else at = new(Math.Clamp(x - size.Width / 2, screen.Left, Math.Max(screen.Left, screen.Right - size.Width)), Math.Clamp(y, screen.Top, Math.Max(screen.Top, screen.Bottom - size.Height)));
        if (Moving && Grabbed == null) (grid ??= new()).Show(screen, null, null);
        if (picture != null) Draw(picture, at); else Spot = at;
        if (!Visible) Show();
        ToFront(at.X, at.Y);
    }

    protected override void OnMouseDown(MouseEventArgs e) => (Grabbed, moved) = (e.Location, false);
    protected override void OnMouseMove(MouseEventArgs e)
    {
        if (Grabbed is not { } from || !moved && Math.Abs(e.X - from.X) + Math.Abs(e.Y - from.Y) < 6) return;
        moved = true;
        var (x, y) = (Left + e.X - from.X, Top + e.Y - from.Y);
        var screen = Screen.FromPoint(new(x + Width / 2, y + Height / 2)).Bounds;
        var (reach, edge) = (GetDpiForWindow(Handle) * 10 / 96, GetDpiForWindow(Handle) * 12 / 96);
        (x, var column) = Snap(x, Width, screen.X, screen.Width, edge, reach);
        (y, var row) = Snap(y, Height, screen.Y, screen.Height, edge, reach);
        grid?.Show(screen, column, row);
        ToFront(x, y);
    }
    protected override void OnMouseUp(MouseEventArgs e)
    {
        if (Grabbed == null) return;
        Grabbed = null;
        if (moved) Keep(Left + Width / 2, Top); else Moving = false;
    }

    /// Something near the middle, a quarter or the edge of the screen goes exactly there. Line: where the two meet, to show it.
    internal static (int At, int? Line) Snap(int at, int size, int start, int length, int edge, int reach)
    {
        (int At, int Line)[] places = [(start + edge, start + edge), (start + length - edge - size, start + length - edge), .. new[] { 2, 1, 3 }.Select(k => start + length * k / 4).Select(line => (line - size / 2, line))];
        var near = places.MinBy(p => Math.Abs(p.At - at));
        return Math.Abs(near.At - at) <= reach ? near : (at, null);
    }
}

/// Lines over the whole screen while something is being moved. The one it has met lights up.
sealed class Grid : Layer
{
    string drawn = "";
    public Grid() : base("s1xdeck Raster") => ClicksThrough = true;

    public void Show(Rectangle screen, int? column, int? row)
    {
        var key = $"{screen}|{column}|{row}";
        if (key == drawn) return;
        drawn = key;
        var scale = GetDpiForWindow(Handle) / 96f;
        var (b, g) = Canvas(screen.Width, screen.Height, clicks: false);
        using (b) using (g)
        {
            g.SmoothingMode = SmoothingMode.None;
            g.Clear(Color.FromArgb(70, 0, 0, 0));
            using var thin = new Pen(Color.FromArgb(46, 255, 255, 255), scale);
            using var middle = new Pen(Color.FromArgb(150, 255, 255, 255), 1.5f * scale);
            using var met = new Pen(ControlPaint.Light(Accent, .35f), 3 * scale);
            for (var i = 1; i < 16; i++) g.DrawLine(i == 8 ? middle : thin, b.Width * i / 16f, 0, b.Width * i / 16f, b.Height);
            for (var i = 1; i < 8; i++) g.DrawLine(i == 4 ? middle : thin, 0, b.Height * i / 8f, b.Width, b.Height * i / 8f);
            if (column - screen.X is { } x) g.DrawLine(met, x, 0, x, b.Height);
            if (row - screen.Y is { } y) g.DrawLine(met, 0, y, b.Width, y);
            Draw(b, screen.Location);
        }
        if (!Visible) Show();
    }
}
