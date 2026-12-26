using System.Drawing.Imaging;
using System.Text.Json.Nodes;
using Windows.Media.Control;

namespace S1xDeck;

/// What the overlay with the running song shows. Look: "plain", "dark" or "color". Layout: "side" or "below" (the picture above the text). Time: "left", "both" or "".
record SongLook(bool Cover = true, bool Title = true, bool Artist = true, bool Bar = true, string Time = "left", string Look = "dark", string Layout = "side", bool HidePaused = true, bool AnyPlayer = false)
{
    /// With what stands in m, as far as it makes sense.
    public SongLook With(JsonNode m)
    {
        bool B(string key, bool was) => (bool?)m[key] ?? was;
        string S(string key, string was, params string[] known) => (string?)m[key] is { } v && known.Contains(v) ? v : was;
        return new(B("cover", Cover), B("title", Title), B("artist", Artist), B("bar", Bar), S("time", Time, "left", "both", ""), S("look", Look, "plain", "dark", "color"), S("layout", Layout, "side", "below"), B("hidePaused", HidePaused), B("anyPlayer", AnyPlayer));
    }
}

/// The running song with picture and time, from the media controls of Windows. Spotify reports there by itself, no sign-in needed.
static class Song
{
    record Playing(string Title, string Artist, bool On, double At, double Length, int Picture, long Seen);

    static Playing? now;
    static byte[]? cover;
    static int pictures;
    public static byte[]? Cover => cover;
    public static SongLook Look => Store.Cur.Song ?? new();
    /// At counts on by itself.
    public static (string Title, string Artist, bool On, double At, double Length)? Now => now is { } s ? (s.Title, s.Artist, s.On, s.On ? Math.Min(s.Length, s.At + (Environment.TickCount64 - s.Seen) / 1000.0) : s.At, s.Length) : null;

    /// At is the place in the song at the moment of sending.
    static void Tell() { Server.Broadcast(State); Stage.Send("song", State); }
    public static object State => new { t = "song", look = Look is var l ? new { cover = l.Cover, title = l.Title, artist = l.Artist, bar = l.Bar, time = l.Time, look = l.Look, layout = l.Layout, hidePaused = l.HidePaused, anyPlayer = l.AnyPlayer } : null, song = now is not { } s ? null
        : (object)new { title = s.Title, artist = s.Artist, on = s.On, length = s.Length, picture = s.Picture, at = s.On ? Math.Min(s.Length, s.At + (Environment.TickCount64 - s.Seen) / 1000.0) : s.At } };

    static GlobalSystemMediaTransportControlsSessionManager? manager;

    /// Unlike the media key, "pause" never starts music that was off.
    public static async Task Control(string mode)
    {
        var all = manager?.GetSessions().ToList() ?? [];
        var player = all.Find(s => s.SourceAppUserModelId.Contains("spotify", StringComparison.OrdinalIgnoreCase)) ?? manager?.GetCurrentSession();
        if (player == null) { if (mode == "pause") return; throw new Exception("Windows findet gerade keine Musik. Starte sie einmal von Hand."); }
        _ = mode switch { "play" => await player.TryPlayAsync(), "next" => await player.TrySkipNextAsync(), "previous" => await player.TrySkipPreviousAsync(), "toggle" => await player.TryTogglePlayPauseAsync(), _ => await player.TryPauseAsync() };
    }

    /// Every player, browsers too.
    public static async Task PauseAll()
    {
        foreach (var s in manager?.GetSessions() ?? [])
            try { if (s.GetPlaybackInfo()?.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing) await s.TryPauseAsync(); }
            catch (Exception e) { Store.Log("Pause: " + e.Message); }
    }

    public static async Task Loop()
    {
        manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();
        while (true)
        {
            try { await Read(manager); } catch (Exception e) { Store.Log("Song: " + e.Message); }
            await Task.Delay(1000);
        }
    }

    static async Task Read(GlobalSystemMediaTransportControlsSessionManager manager)
    {
        // Other players only if the user wants them: nobody expects a private video in the stream.
        var all = manager.GetSessions().Where(s => Look.AnyPlayer || s.SourceAppUserModelId.Contains("spotify", StringComparison.OrdinalIgnoreCase)).ToList();
        bool On(GlobalSystemMediaTransportControlsSession s) => s.GetPlaybackInfo()?.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
        var session = all.Find(On) ?? all.FirstOrDefault();
        var media = session == null ? null : await session.TryGetMediaPropertiesAsync();
        if (session == null || media == null || string.IsNullOrEmpty(media.Title)) { Show(null); return; }

        var (on, line) = (On(session), session.GetTimelineProperties());
        // The player only reports its place now and then, in between it is counted on.
        var at = line.Position - line.StartTime + (on && line.LastUpdatedTime.Year > 2000 ? DateTimeOffset.Now - line.LastUpdatedTime : TimeSpan.Zero);
        var length = Math.Max(0, (line.EndTime - line.StartTime).TotalSeconds);
        var next = new Playing(media.Title, media.Artist ?? "", on, Math.Clamp(at.TotalSeconds, 0, length), length, now?.Picture ?? 0, Environment.TickCount64);
        if (now?.Title != next.Title || now.Artist != next.Artist || now.Picture == 0)
        {
            var found = await Picture(media);
            // Right after a change some players still show the old picture. The next look brings the new one.
            if (found != null && cover != null && found.AsSpan().SequenceEqual(cover)) next = next with { Picture = now?.Title == next.Title ? now.Picture : 0 };
            else { cover = found; next = next with { Picture = found == null ? 0 : ++pictures }; }
        }
        Show(next);
    }

    static void Show(Playing? next)
    {
        var old = now;
        now = next;
        if (old == null && next == null) return;
        // The pages count the seconds themselves.
        if (old != null && next != null && old with { At = 0, Seen = 0 } == next with { At = 0, Seen = 0 }
            && Math.Abs((old.On ? old.At + (next.Seen - old.Seen) / 1000.0 : old.At) - next.At) < 1.5) { now = old; return; }
        Tell();
    }

    static async Task<byte[]?> Picture(GlobalSystemMediaTransportControlsSessionMediaProperties media)
    {
        if (media.Thumbnail == null) return null;
        using var stream = await media.Thumbnail.OpenReadAsync();
        using var bytes = new MemoryStream();
        await stream.AsStreamForRead().CopyToAsync(bytes);
        return Crop(bytes.ToArray());
    }

    /// Spotify hands over 300x300 with an empty border and its own logo below. Only the picture itself is wanted.
    internal static byte[] Crop(byte[] picture)
    {
        try
        {
            using var b = new Bitmap(new MemoryStream(picture));
            if (b.Size != new Size(300, 300) || b.GetPixel(5, 5).A != 0) return picture;
            using var part = b.Clone(new Rectangle(33, 0, 234, 234), b.PixelFormat);
            using var to = new MemoryStream();
            part.Save(to, ImageFormat.Png);
            return to.ToArray();
        }
        catch (ArgumentException) { return picture; } // a format this cannot read, the page may
    }

    public static void Set(JsonNode m)
    {
        Store.Set(c => c with { Song = (c.Song ?? new()).With(m) });
        Tell();
    }
}
