namespace S1xDeck;

/// Counts down to the start of a stream, a break or a round. Shown over the game, in the stream and on a button.
static class Countdown
{
    static DateTime? until;
    static CancellationTokenSource waiting = new();
    /// The stream overlay it belongs to, "" for none.
    public static string For { get; private set; } = "";
    /// Seconds left. 0 stays for a while, so nobody misses it. Null: none is running.
    public static int? Left => until is { } t && (t - DateTime.UtcNow).TotalSeconds is var s && s > -15 ? (int)Math.Ceiling(Math.Max(0, s)) : null;

    /// mode: "on" starts anew, "off" stops, "toggle" does what is not the case, "more" adds the time to what is left.
    public static void Set(string mode, double minutes, string stage = "")
    {
        minutes = Math.Clamp(minutes, .1, 1440);
        var (before, same) = (For, For == stage && Left > 0);
        until = mode switch
        {
            "off" => null,
            "toggle" when same => null,
            "more" when Left > 0 => until!.Value.AddMinutes(minutes),
            _ => DateTime.UtcNow.AddMinutes(minutes),
        };
        For = until == null ? "" : mode == "more" && same ? For : stage;
        waiting.Cancel();
        waiting = new();
        if (until is { } end) _ = Finish(end, For, waiting.Token);
        if (before != "" && before != stage) Stage.Counting(before);
    }

    static async Task Finish(DateTime end, string stage, CancellationToken stop)
    {
        try
        {
            await Task.Delay(end - DateTime.UtcNow is var wait && wait > TimeSpan.Zero ? wait : TimeSpan.Zero, stop);
            if (stage != "") Stage.Counting(stage);
            Auto.Happened("countdown", 1, stage == "" ? "" : Stage.Of(stage, "name"));
            // "Bin gleich wieder da" is over: back to the game, if the user wants that.
            if (stage != "" && Stage.Of(stage, "scene") is { Length: > 0 } scene)
                try { await Obs.Run("scene", scene, ""); }
                catch (Exception e) { Store.Log("Countdown: " + e.Message); Server.Broadcast(new { t = "toast", text = e.Message }); }
            await Task.Delay(TimeSpan.FromSeconds(15), stop);
            if (stage != "") { For = ""; Stage.Counting(stage); }
        }
        catch (OperationCanceledException) { }
    }
}
