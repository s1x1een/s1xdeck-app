using System.Drawing.Drawing2D;

namespace S1xDeck;

/// The Christmas look of everything s1xdeck draws itself. Its web pages have the same in cap.svg and hat.svg.
static class Winter
{
    /// "snow", "still" (nothing moves) or "off". By itself from December to February.
    public static string Now => Store.Cur?.Winter ?? (DateTime.Now.Month is 12 or 1 or 2 ? "snow" : "off");
    public static bool On => Now != "off";

    /// Snow lying along an upper edge.
    public static void Snow(Graphics g, float x, float y, float width, float scale)
    {
        using var snow = new GraphicsPath();
        snow.AddLine(x, y + 5 * scale, x, y);
        snow.AddLine(x, y, x + width, y);
        // Bumps of different depth, always the same ones, so nothing flickers when it is drawn anew.
        var edge = new List<PointF> { new(x + width, y + 5 * scale) };
        for (var (at, i) = (width - 12 * scale, 0); at > 7 * scale; at -= (11 + i * 5 % 7) * scale, i++) edge.Add(new(x + at, y + (i % 2 == 0 ? 7 + i * 3 % 3 : 3.5f) * scale));
        edge.Add(new(x, y + 5 * scale));
        snow.AddCurve([.. edge]);
        g.FillPath(Brushes.White, snow);
    }

    /// A Santa hat. x, y: upper left corner, it is three quarters as high as wide.
    public static void Hat(Graphics g, float x, float y, float wide)
    {
        var old = g.Save();
        g.TranslateTransform(x, y);
        g.ScaleTransform(wide / 64, wide / 64);
        g.TranslateTransform(4, 6);
        g.RotateTransform(-9);
        using var cone = new GraphicsPath();
        cone.AddBezier(9, 35, 12, 17, 25, 5, 39, 6);
        cone.AddBezier(39, 6, 48, 7, 54, 15, 56, 26);
        cone.AddBezier(56, 26, 51, 21, 47, 18, 43, 18);
        cone.AddBezier(43, 18, 46, 23, 48, 29, 49, 35);
        using var red = new SolidBrush(Color.FromArgb(211, 21, 47));
        using var edge = new Pen(Color.FromArgb(150, 45, 0, 8), 4); // visible on red too
        g.DrawPath(edge, cone);
        g.FillPath(red, cone);
        using var brim = new GraphicsPath();
        brim.AddArc(3, 32, 12, 12, 90, 180);
        brim.AddArc(41, 32, 12, 12, 270, 180);
        g.FillPath(Brushes.White, brim);
        g.FillEllipse(Brushes.White, 49.5f, 22.5f, 13, 13);
        g.Restore(old);
    }

    /// For the few plain windows: snow on top, some flakes and a hat on the first letter of the title.
    public static void Dress(Form window, Label title)
    {
        if (!On) return;
        title.BackColor = Color.Transparent;
        window.Paint += (_, e) =>
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            var (scale, size) = (window.DeviceDpi / 96f, window.ClientSize);
            using var flake = new SolidBrush(Color.FromArgb(90, 255, 255, 255));
            for (var i = 0; i < 40; i++) e.Graphics.FillEllipse(flake, i * 97 % 100 / 100f * size.Width, i * 61 % 100 / 100f * size.Height, (2 + i % 3) * scale, (2 + i % 3) * scale);
            Snow(e.Graphics, 0, 0, size.Width, 1.4f * scale);
        };
        title.Paint += (_, e) =>
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            var wide = TextRenderer.MeasureText(e.Graphics, title.Text, title.Font).Width;
            var hat = title.Font.Height * .62f;
            Hat(e.Graphics, Math.Max(0, (title.TextAlign == ContentAlignment.MiddleCenter ? (title.Width - wide) / 2f : 0) - hat * .28f), 0, hat);
        };
    }
}
