using System.Text.Json.Nodes;

namespace S1xDeck;

/// Used: percent of what the plan allows. Until: seconds since 1970, when it starts anew.
record Window(int Used, long Until);

/// How much of the Claude plan is used, in the last 5 hours and this week. Claude Code hands these numbers to a "status line" command, the one official way to get them.
// shortcut: they only come while Claude Code runs in a terminal on this PC, use in the cloud or the app shows up the next time it does.
static class ClaudeLimit
{
    static readonly string marker = $"127.0.0.1:{Server.Port}/claudelimit";

    public static bool On { get; private set; } = ClaudeHook.Settings()?["statusLine"]?.ToJsonString().Contains(marker) == true;

    public static void Set(bool on)
    {
        ClaudeHook.Change(root =>
        {
            if (root["statusLine"] is { } line && !line.ToJsonString().Contains(marker)) throw new Exception("Du hast in Claude Code schon eine eigene Statuszeile. Die lasse ich in Ruhe, deshalb kann ich die Limits nicht lesen.");
            root.Remove("statusLine");
            // Works in Git Bash and in PowerShell, Claude Code takes the one it finds.
            if (on) root["statusLine"] = new JsonObject { ["type"] = "command", ["command"] = $"curl.exe -s -m 2 --data-binary \"@-\" \"http://{marker}?t={Store.Cur.Token}\"" };
        });
        On = on;
        if (!on) Store.Set(c => c with { ClaudeFive = null, ClaudeWeek = null });
    }

    /// Returns what Claude Code then shows below its input.
    public static string Take(JsonNode? body)
    {
        Window? One(string name) => body?["rate_limits"]?[name] is JsonObject w && (double?)w["used_percentage"] is { } used ? new((int)Math.Round(used), (long?)(double?)w["resets_at"] ?? 0) : null;
        var (five, week) = (One("five_hour"), One("seven_day"));
        // Missing until the first answer of a session: then the old numbers still count.
        if (five != null && five != Store.Cur.ClaudeFive || week != null && week != Store.Cur.ClaudeWeek) Store.Set(c => c with { ClaudeFive = five ?? c.ClaudeFive, ClaudeWeek = week ?? c.ClaudeWeek });
        return string.Join(" · ", new[] { five == null ? null : Program.Text($"5 Std.: {five.Used} %", $"5 h: {five.Used} %"), week == null ? null : Program.Text($"Woche: {week.Used} %", $"week: {week.Used} %") }.OfType<string>());
    }

    static bool Over(Window w) => w.Until > 0 && DateTimeOffset.UtcNow.ToUnixTimeSeconds() >= w.Until;
    public static Dictionary<string, int?> Stats => new() { ["claude5"] = Percent(Store.Cur.ClaudeFive), ["claudeWeek"] = Percent(Store.Cur.ClaudeWeek) };
    static int? Percent(Window? w) => !On || w == null ? null : Over(w) ? 0 : w.Used;
    public static object State => new { on = On, until = new { claude5 = Until(Store.Cur.ClaudeFive), claudeWeek = Until(Store.Cur.ClaudeWeek) } };
    static long? Until(Window? w) => w == null || Over(w) || w.Until == 0 ? null : w.Until;
}
