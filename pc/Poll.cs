using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace S1xDeck;

/// A poll among the viewers. They write the number of an answer into the chat, on every platform the live chat reads. Or it shows a poll that runs on Twitch.
static class Poll
{
    static readonly object gate = new();
    static readonly Dictionary<string, int> votes = []; // who → which answer, so everybody counts once
    static string running = ""; // the overlay whose poll is open or just over
    static DateTime ends;
    static bool pending;
    const int shown = 20; // seconds the result stays

    record Twitch(string Question, string[] Answers, int[] Votes, DateTime Ends, bool On);
    static Twitch? theirs;

    public static object State(string id)
    {
        lock (gate)
        {
            var rows = (Store.Cur.Stage?[id]?["rows"] as JsonArray ?? []).Select(r => (string?)r?["text"] ?? "").ToArray();
            if (Stage.Of(id, "source") == "twitch")
                return theirs is { } t && t.Ends.AddSeconds(shown) > DateTime.UtcNow ? new { on = t.On, done = !t.On, question = t.Question, answers = t.Answers, votes = t.Votes, left = Left(t.Ends) } : new { on = false, done = false, question = "", answers = Array.Empty<string>(), votes = Array.Empty<int>(), left = 0 };
            var mine = running == id;
            var on = mine && DateTime.UtcNow < ends;
            return new { on, done = mine && !on, question = Stage.Of(id, "question"), answers = rows, votes = rows.Select((_, i) => mine ? votes.Values.Count(v => v == i) : 0).ToArray(), left = mine ? Left(ends) : 0 };
        }
        static int Left(DateTime t) => (int)Math.Max(0, Math.Ceiling((t - DateTime.UtcNow).TotalSeconds));
    }

    /// mode: "on" starts anew, "off" ends it and shows the result, "toggle" does what is not the case.
    public static void Switch(string id, string mode)
    {
        if (Stage.Of(id, "source") == "twitch") throw new Exception("Diese Umfrage zeigt, was auf Twitch läuft. Starte sie mit einem Twitch-Knopf.");
        lock (gate)
        {
            var on = running == id && DateTime.UtcNow < ends;
            if (mode == "off" || mode != "on" && on) { if (on) ends = DateTime.UtcNow; }
            else
            {
                votes.Clear();
                (running, ends) = (id, DateTime.UtcNow.AddSeconds((double?)Store.Cur.Stage?[id]?["seconds"] ?? 60));
            }
            _ = Watch(id, ends);
        }
    }

    /// Says when the time is up, and when the result goes.
    static async Task Watch(string id, DateTime until)
    {
        foreach (var at in new[] { until, until.AddSeconds(shown) })
        {
            await Task.Delay(at - DateTime.UtcNow is var wait && wait > TimeSpan.Zero ? wait + TimeSpan.FromMilliseconds(60) : TimeSpan.Zero);
            lock (gate) { if (running != id || ends != until) return; if (at != until) running = ""; }
            Stage.Counting(id);
        }
    }

    /// A message from the chat: "2" or "!2".
    public static void Heard(string platform, string who, JsonArray parts)
    {
        if (running == "" || parts.Count != 1 || (parts[0] as JsonValue)?.TryGetValue<string>(out var text) != true || !Regex.IsMatch(text!, @"^\s*!?[1-9]\s*$")) return;
        lock (gate)
        {
            var answer = int.Parse(text!.Trim().TrimStart('!')) - 1;
            if (DateTime.UtcNow >= ends || answer >= ((Store.Cur.Stage?[running]?["rows"] as JsonArray)?.Count ?? 0)) return;
            votes[platform + ":" + who.ToLowerInvariant()] = answer;
            if (pending) return;
            pending = true;
        }
        // Hundreds may vote at once. A few times a second is enough to see it move.
        _ = Task.Delay(300).ContinueWith(_ => { string id; lock (gate) { pending = false; id = running; } if (id != "") Stage.Counting(id); });
    }

    public static void OnTwitch(string question, string[] answers, int[] count, DateTime until, bool on)
    {
        lock (gate) theirs = new(question, answers, count, on ? until : DateTime.UtcNow, on);
        void Tell() { foreach (var o in Store.Cur.Stage ?? []) if ((string?)o.Value?["kind"] == "poll" && (string?)o.Value["source"] == "twitch") Stage.Counting(o.Key); }
        Tell();
        if (!on) _ = Task.Delay(TimeSpan.FromSeconds(shown + 1)).ContinueWith(_ => Tell());
    }
}
