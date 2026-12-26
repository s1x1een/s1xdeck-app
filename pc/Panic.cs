using System.Text.Json;
using System.Text.Json.Nodes;

namespace S1xDeck;

/// One press and nobody hears or sees the user any more: microphones off, cameras off, the pause scene. Holding the button brings everything back as it was.
static class Panic
{
    record Before(string? Scene, bool Mic, List<string> Cams, bool DiscordCam);
    static Before? before;
    public static bool On => before != null;

    public static async Task Press(string scene)
    {
        if (before != null) throw new Exception("Der Panik-Knopf ist schon aktiv. Lange drücken stellt alles wieder her.");
        var obs = JsonSerializer.SerializeToNode(Obs.State)!;
        var cams = (obs["camSources"] as JsonArray ?? []).Select(c => (string)c!).Where(c => (bool?)obs["source"]?[c] == true).ToList();
        before = new((string?)obs["scene"], Mixer.Mic == true, cams, (bool?)JsonSerializer.SerializeToNode(Discord.State)!["dcam"] == true);
        Server.BroadcastState();
        await All([
            () => { Mixer.SetMic("off", ""); return Task.CompletedTask; }, // first, and without waiting for anything
            () => scene == "" || !Obs.Ready ? Task.CompletedTask : Obs.Run("scene", scene, ""),
            .. cams.Select(c => (Func<Task>)(() => Obs.Run("source", c, "off"))),
            () => before is { DiscordCam: true } ? Discord.Run("dcam", "", "off") : Task.CompletedTask]);
    }

    public static async Task Back()
    {
        if (before is not { } was) return;
        before = null;
        await All([
            .. was.Cams.Select(c => (Func<Task>)(() => Obs.Run("source", c, "on"))),
            () => was.Scene == null || !Obs.Ready ? Task.CompletedTask : Obs.Run("scene", was.Scene, ""),
            () => was.DiscordCam ? Discord.Run("dcam", "", "on") : Task.CompletedTask,
            () => { if (was.Mic) Mixer.SetMic("on", ""); return Task.CompletedTask; }]); // last: only when the picture is right again
        Server.BroadcastState();
    }

    /// One after the other. If one fails, the others still happen.
    static async Task All(IEnumerable<Func<Task>> steps)
    {
        var wrong = new List<string>();
        foreach (var step in steps) try { await step(); } catch (Exception e) { Store.Log("Panik: " + e.Message); wrong.Add(e.Message); }
        if (wrong.Count > 0) throw new Exception(string.Join(" · ", wrong.Distinct()));
    }
}
