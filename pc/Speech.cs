using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using NAudio.Wave;
using Windows.Media.SpeechSynthesis;

namespace S1xDeck;

/// Reads the chat, gifts and own texts out with the voices Windows brings along. Nothing leaves the PC.
static class Speech
{
    public record Look(bool Chat = false, bool Events = false, bool Names = true, string Voice = "", double Rate = 1, double Volume = .8, int Most = 150, string Words = "");
    static Look Now => Store.Cur.Speak ?? new();
    const int waiting = 5; // more than that nobody wants to hear

    static readonly object gate = new();
    static readonly Queue<string> queue = new();
    static CancellationTokenSource stop = new();
    static bool busy;
    static string speaking = "";

    static object[]? voices;
    public static object State => new { chat = Now.Chat, events = Now.Events, names = Now.Names, voice = Now.Voice, rate = Now.Rate, volume = Now.Volume, most = Now.Most, words = Now.Words, now = speaking, more = queue.Count, voices = voices ??= Voices() };
    static object[] Voices()
    {
        try { return [.. SpeechSynthesizer.AllVoices.Select(v => new { id = v.Id, name = $"{v.DisplayName} ({v.Language})" })]; }
        catch (Exception e) { Store.Log("Stimmen: " + e.Message); return []; }
    }

    public static void Set(JsonNode m)
    {
        static double Between(double? v, double low, double high, double other) => Math.Clamp(v is { } d && double.IsFinite(d) ? d : other, low, high);
        var words = (string?)m["words"];
        Store.Set(c => c with { Speak = new((bool?)m["chat"] ?? Now.Chat, (bool?)m["events"] ?? Now.Events, (bool?)m["names"] ?? Now.Names, (string?)m["voice"] ?? Now.Voice, Between((double?)m["rate"], .5, 3, Now.Rate), Between((double?)m["volume"], 0, 1, Now.Volume), (int)Between((double?)m["most"], 10, 500, Now.Most), words?[..Math.Min(words.Length, 4000)] ?? Now.Words) });
        if (!Now.Chat && !Now.Events) Stop();
    }

    // ---------- what is read ----------

    /// How it is said. Null: better not. Links, long rows of the same sign and everything beyond the length go.
    public static string? Clean(string text, Look look)
    {
        text = Regex.Replace(text, @"\b(https?://|www\.)\S+|\b[\w-]+\.(com|de|net|org|tv|gg|io|me)(/\S*)?\b", "Link", RegexOptions.IgnoreCase);
        text = Regex.Replace(text, @"(.)\1{3,}", "$1$1$1");
        text = Regex.Replace(text, @"[\p{Cc}\p{Cf}\p{So}\p{Cs}]+|\s+", " ").Trim();
        // A blocked word also counts with other signs in between or with digits instead of letters.
        var plain = Plain(text);
        if (look.Words.Split([',', '\n', ';'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Select(Plain).Any(w => w != "" && plain.Contains(w))) return null;
        if (text.Length > look.Most) { var cut = text[..look.Most]; text = cut.LastIndexOf(' ') is > 5 and var at ? cut[..at] : cut; }
        return text.Any(char.IsLetterOrDigit) ? text : null;
        static string Plain(string s) => Regex.Replace(s.ToLowerInvariant().Replace('0', 'o').Replace('1', 'i').Replace('3', 'e').Replace('4', 'a').Replace('5', 's').Replace('7', 't').Replace('@', 'a').Replace('$', 's'), @"[^\p{L}\p{N}]", "");
    }

    public static void Heard(string name, JsonArray parts)
    {
        if (!Now.Chat) return;
        var text = string.Concat(parts.Select(p => (p as JsonValue)?.TryGetValue<string>(out var s) == true ? s : " ")).Trim();
        if (text.StartsWith('!')) return; // for a bot
        Say(text, Now.Names ? name : "");
    }

    public static void Start() => Stage.Heard += h =>
    {
        if (!Now.Events) return;
        var what = h.Type switch
        {
            "follow" => Program.Text("{0} folgt jetzt", "{0} is now following"), "sub" => Program.Text("{0} hat abonniert", "{0} subscribed"), "subgift" => Program.Text("{0} verschenkt {1} Subs", "{0} gifts {1} subs"),
            "bits" => Program.Text("{0} schickt {1} Bits", "{0} sends {1} bits"), "raid" => Program.Text("{0} raidet mit {1} Leuten", "{0} raids with {1} people"), _ => "{0}: {1} {2}",
        };
        Say(string.Format(what, h.Name, h.Amount, h.Item) + (h.Text != "" ? ". " + h.Text : ""), "");
    };

    /// name: who said it, "" for a text of its own.
    public static void Say(string text, string name = "", bool own = false)
    {
        var look = Now;
        if (Clean(text, own ? look with { Words = "", Most = 500 } : look) is not { } good) return;
        if (name != "") good = (Clean(name, look) ?? Program.Text("Jemand", "Somebody")) + ": " + good;
        lock (gate)
        {
            if (queue.Count >= waiting) return;
            queue.Enqueue(good);
            if (busy) return;
            busy = true;
        }
        _ = Task.Run(Work);
    }

    /// What is being said ends in the middle of the word, and nothing that waited comes after it.
    public static void Stop() { lock (gate) { queue.Clear(); stop.Cancel(); stop = new(); } }

    static async Task Work()
    {
        while (true)
        {
            CancellationToken token;
            lock (gate)
            {
                if (!queue.TryDequeue(out var next)) { (busy, speaking) = (false, ""); break; }
                (speaking, token) = (next, stop.Token);
            }
            Server.BroadcastState();
            try
            {
                using var voice = new SpeechSynthesizer();
                if (SpeechSynthesizer.AllVoices.FirstOrDefault(v => v.Id == Now.Voice) is { } chosen) voice.Voice = chosen;
                voice.Options.SpeakingRate = Now.Rate;
                using var made = await voice.SynthesizeTextToStreamAsync(speaking);
                using var sound = new MemoryStream();
                await made.AsStreamForRead().CopyToAsync(sound, token);
                sound.Position = 0;
                await Sound.Speak(new WaveFileReader(sound), (float)Now.Volume, token);
            }
            catch (OperationCanceledException) { }
            catch (Exception e)
            {
                Store.Log("Vorlesen: " + e);
                try { await Task.Delay(700, token); } catch (OperationCanceledException) { } // shown at least, and no storm of errors
            }
        }
        Server.BroadcastState();
    }
}
