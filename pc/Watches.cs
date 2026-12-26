using System.Collections.Concurrent;

namespace S1xDeck;

/// Timers and stopwatches, each on a button of its own. A press starts and pauses it, holding the button sets it back.
/// shortcut: they live as long as s1xdeck runs, keep them in the file if somebody misses them after a restart.
static class Watches
{
    record Watch(DateTime? Since, double Before, double Length); // Length: seconds of a timer, 0 for a stopwatch
    static readonly ConcurrentDictionary<string, Watch> all = new();

    static double Gone(Watch w) => w.Before + (w.Since is { } t ? (DateTime.UtcNow - t).TotalSeconds : 0);
    /// s: seconds to show, on: running. A timer that is over stays at zero until it is pressed again.
    public static object State => all.ToDictionary(w => w.Key, w => new { s = w.Value.Length > 0 ? Math.Max(0, w.Value.Length - Gone(w.Value)) : Gone(w.Value), on = w.Value.Since != null, down = w.Value.Length > 0 });

    public static void Press(string id, bool down, double minutes)
    {
        var length = down ? Math.Clamp(minutes, .05, 1440) * 60 : 0;
        if (all.TryGetValue(id, out var w) && w.Length == length && !(down && Gone(w) >= length)) all[id] = w.Since != null ? w with { Since = null, Before = Gone(w) } : w with { Since = DateTime.UtcNow };
        else all[id] = new(DateTime.UtcNow, 0, length);
        if (down && all[id] is { Since: not null } now) _ = Ring(id, now);
    }

    public static void Reset(string id) => all.TryRemove(id, out _);

    static async Task Ring(string id, Watch w)
    {
        await Task.Delay(TimeSpan.FromSeconds(Math.Max(0, w.Length - Gone(w))));
        if (!all.TryUpdate(id, w with { Since = null, Before = w.Length }, w)) return; // paused, started anew or set back meanwhile
        System.Media.SystemSounds.Exclamation.Play();
        Server.Broadcast(new { t = "alarm", id });
        Server.BroadcastState();
    }
}
