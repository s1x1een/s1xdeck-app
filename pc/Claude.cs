using System.Collections.Concurrent;
using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace S1xDeck;

/// Shows the chats of Claude Code on this PC and continues them with the official command "claude -p --resume".
// shortcut: reads Claude's own chat files, whose format is not documented and may change; unknown lines are skipped.
static class Claude
{
    static readonly string projects = Path.Combine(ClaudeHook.Dir, "projects");
    public record Chat(string Id, string Title, string Folder, DateTime Changed, string File);
    record Mine(string Id, string Text);

    static readonly ConcurrentDictionary<string, (long Length, Chat Chat)> known = new();
    static readonly ConcurrentDictionary<string, List<Mine>> sent = new(); // chat → messages from the phone that Claude has not read yet
    static readonly ConcurrentDictionary<string, SemaphoreSlim> turns = new();
    static readonly ConcurrentDictionary<string, int> running = new();

    public static List<Chat> Chats()
    {
        if (!Directory.Exists(projects)) return [];
        return [.. new DirectoryInfo(projects).EnumerateDirectories().SelectMany(d => d.EnumerateFiles("*.jsonl")).Where(f => Guid.TryParse(Path.GetFileNameWithoutExtension(f.Name), out _))
            .OrderByDescending(f => f.LastWriteTimeUtc).Take(40).Select(Describe).OfType<Chat>().Take(30)];
    }

    static Chat? Describe(FileInfo f)
    {
        if (known.TryGetValue(f.FullName, out var k) && k.Length == f.Length) return k.Chat with { Changed = f.LastWriteTimeUtc };
        try
        {
            string? title = null, folder = null;
            foreach (var d in Lines(f.FullName, 0, 256 << 10))
            {
                folder ??= (string?)d["cwd"];
                if (title == null && (string?)d["type"] == "user" && (bool?)d["isMeta"] != true && Said(d) is { Length: > 0 } first) title = first.Split('\n')[0];
            }
            // Later names win: the one Claude made up, or the one the user gave.
            foreach (var d in Lines(f.FullName, Math.Max(0, f.Length - (256 << 10)), 256 << 10))
                title = (string?)d["customTitle"] ?? (string?)d["aiTitle"] ?? ((string?)d["type"] == "summary" ? (string?)d["summary"] : null) ?? title;
            if (title == null) return null; // nothing was ever said in it
            var chat = new Chat(Path.GetFileNameWithoutExtension(f.Name), title.Length > 80 ? title[..80] + "…" : title, folder ?? "", f.LastWriteTimeUtc, f.FullName);
            known[f.FullName] = (f.Length, chat);
            return chat;
        }
        catch (IOException) { return null; }
    }

    /// The complete lines in this part of a file that Claude may be writing right now.
    static List<JsonNode> Lines(string file, long from, int length)
    {
        using var s = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        s.Position = from;
        var buffer = new byte[Math.Min(length, s.Length - from)];
        var text = Encoding.UTF8.GetString(buffer, 0, s.ReadAtLeast(buffer, buffer.Length, false));
        var all = new List<JsonNode>();
        foreach (var line in text.Split('\n'))
            try { if (line.StartsWith('{') && JsonNode.Parse(line) is JsonObject o) all.Add(o); } catch (JsonException) { } // cut off at the start or end
        return all;
    }

    /// What a person typed, without the notes programs add.
    static string Said(JsonNode line)
    {
        var c = line["message"]?["content"];
        var text = c is JsonValue v && v.TryGetValue<string>(out var s) ? s : string.Join("\n", (c as JsonArray ?? []).Where(b => (string?)b!["type"] == "text").Select(b => (string?)b!["text"]));
        text = System.Text.RegularExpressions.Regex.Replace(text, @"<(system-reminder|local-command-[a-z]+|command-[a-z]+|task-notification)>.*?</\1>", "", System.Text.RegularExpressions.RegexOptions.Singleline);
        return text.Trim();
    }

    /// The end of a chat, ready to show. Stamp changes whenever something in it does.
    public static (string Stamp, object Content)? Read(string id)
    {
        if (Chats().Find(c => c.Id == id) is not { } chat) return null;
        var info = new FileInfo(chat.File);
        var mine = sent.GetValueOrDefault(id) ?? [];
        string stamp;
        lock (mine) stamp = $"{id} {info.Length} {running.ContainsKey(id)} {string.Concat(mine.Select(m => m.Id))} {DateTime.UtcNow - info.LastWriteTimeUtc < TimeSpan.FromMinutes(5)}";
        var items = new List<JsonObject>();
        var tools = new Dictionary<string, JsonObject>();
        var open = false;
        foreach (var d in Lines(chat.File, Math.Max(0, info.Length - (1 << 20)), 1 << 20))
        {
            if ((bool?)d["isSidechain"] == true || d["message"] is not JsonObject message) continue;
            if ((string?)d["type"] == "user")
            {
                foreach (var r in (message["content"] as JsonArray ?? []).Where(b => (string?)b!["type"] == "tool_result"))
                    if (tools.TryGetValue((string?)r!["tool_use_id"] ?? "", out var t)) t["state"] = (bool?)r["is_error"] == true ? "failed" : "done";
                open = true; // Claude has something to answer
                if ((bool?)d["isMeta"] == true || Said(d) is not { Length: > 0 } text) continue;
                items.Add(new() { ["who"] = "me", ["text"] = Cut(text), ["at"] = (string?)d["timestamp"] });
                lock (mine) if (mine.Find(m => m.Text.Trim() == text) is { } read) mine.Remove(read);
            }
            else if ((string?)d["type"] == "assistant")
            {
                open = (string?)message["stop_reason"] is not ("end_turn" or "stop_sequence" or "refusal");
                foreach (var b in message["content"] as JsonArray ?? [])
                    if ((string?)b!["type"] == "text" && (string?)b["text"] is { Length: > 0 } text) items.Add(new() { ["who"] = "claude", ["text"] = Cut(text), ["at"] = (string?)d["timestamp"] });
                    else if ((string?)b["type"] == "tool_use")
                    {
                        var i = b["input"];
                        var what = new[] { "description", "command", "file_path", "url", "query", "pattern", "prompt", "skill" }.Select(k => i?[k] is JsonValue v && v.TryGetValue<string>(out var s) ? s : null).FirstOrDefault(s => !string.IsNullOrWhiteSpace(s)) ?? "";
                        var t = new JsonObject { ["who"] = "tool", ["tool"] = (string?)b["name"], ["text"] = what.Length > 200 ? what[..200] + "…" : what, ["state"] = "running" };
                        items.Add(tools[(string?)b["id"] ?? ""] = t);
                    }
            }
        }
        var busy = running.ContainsKey(id) || open && DateTime.UtcNow - info.LastWriteTimeUtc < TimeSpan.FromMinutes(5);
        lock (mine) return (stamp, new { t = "claudechat", id, title = chat.Title, folder = chat.Folder, busy, items = items.TakeLast(80), sent = mine.Select(m => new { id = m.Id, text = m.Text }) });
    }
    static string Cut(string s) => s.Length > 6000 ? s[..6000] + " …" : s;

    /// Continues a chat. copy: in a new chat with the same past, because the old one is open on the PC.
    public static async Task Send(string id, string text, bool copy, Action<string> moved)
    {
        text = text.Trim();
        if (text == "") return;
        var chat = Chats().Find(c => c.Id == id) ?? throw new Exception("Diesen Chat gibt es nicht mehr.");
        if (!Directory.Exists(chat.Folder)) throw new Exception($"Den Ordner dieses Chats gibt es nicht mehr: {chat.Folder}");
        var exe = Find() ?? throw new Exception("Ich finde Claude Code auf diesem PC nicht. Installiere es einmal: claude.com/claude-code");
        if (!copy && !running.ContainsKey(id) && await OpenElsewhere(exe, id)) throw new Exception(OpenOnPc);
        var mine = sent.GetOrAdd(id, _ => []);
        var me = new Mine(Guid.NewGuid().ToString("N"), text);
        lock (mine) mine.Add(me);
        var turn = turns.GetOrAdd(id, _ => new(1));
        await turn.WaitAsync(); // one after the other: two at once would mix up the chat
        running.AddOrUpdate(id, 1, (_, n) => n + 1);
        try
        {
            var hook = Path.Combine(Store.Dir, "claude-einstellungen.json");
            await File.WriteAllTextAsync(hook, ClaudeHook.On ? "{}" : new JsonObject { ["hooks"] = new JsonObject { ["PermissionRequest"] = new JsonArray(ClaudeHook.Entry()) } }.ToJsonString());
            string[] args = ["-p", "--resume", id, "--output-format", "stream-json", "--verbose", "--settings", hook, .. copy ? new[] { "--fork-session" } : []];
            var (code, error) = await Run(exe, args, chat.Folder, text, line =>
            {
                if (copy && JsonNode.Parse(line)?["session_id"] is { } other && (string?)other != id) { copy = false; moved((string)other!); }
            }, null);
            if (code != 0) throw new Exception("Claude meldet: " + (error.Length > 300 ? error[..300] + "…" : error));
        }
        finally
        {
            lock (mine) mine.Remove(me);
            if (running.AddOrUpdate(id, 0, (_, n) => n - 1) <= 0) running.TryRemove(id, out _);
            turn.Release();
        }
    }
    public const string OpenOnPc = "Dieser Chat ist gerade am PC offen. Schließ ihn dort, oder schreib in einer Kopie weiter.";

    static async Task<bool> OpenElsewhere(string exe, string id)
    {
        var list = new StringBuilder();
        var (code, _) = await Run(exe, ["agents", "--json"], ClaudeHook.Dir, "", l => list.AppendLine(l), TimeSpan.FromSeconds(15));
        try { return code == 0 && JsonNode.Parse(list.ToString()) is JsonArray all && all.Any(a => (string?)a!["sessionId"] == id && a["pid"] != null); }
        catch (JsonException) { return false; } // an old Claude Code without this list
    }

    static async Task<(int Code, string Error)> Run(string exe, string[] args, string folder, string input, Action<string> line, TimeSpan? limit)
    {
        var script = exe.EndsWith(".cmd", StringComparison.OrdinalIgnoreCase);
        var start = new ProcessStartInfo(script ? "cmd.exe" : exe, script ? ["/d", "/c", exe, .. args] : args)
        {
            WorkingDirectory = folder, CreateNoWindow = true, UseShellExecute = false, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardInputEncoding = new UTF8Encoding(false), StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
        };
        using var p = Process.Start(start)!;
        using var stop = new CancellationTokenSource(limit ?? TimeSpan.FromHours(6));
        try
        {
            await p.StandardInput.WriteAsync(input);
            p.StandardInput.Close();
            var errors = p.StandardError.ReadToEndAsync(stop.Token);
            var last = "";
            while (await p.StandardOutput.ReadLineAsync(stop.Token) is { } l) { if (l != "") last = l; try { line(l); } catch (JsonException) { } }
            await p.WaitForExitAsync(stop.Token);
            var error = (await errors).Trim();
            if (error == "" && last.StartsWith('{')) try { error = (string?)JsonNode.Parse(last)?["result"] ?? ""; } catch (Exception e) when (e is JsonException or InvalidOperationException) { }
            return (p.ExitCode, error != "" ? error : "Fehler " + p.ExitCode);
        }
        catch (OperationCanceledException) { p.Kill(true); return (-1, "Zeit abgelaufen."); }
    }

    /// The command as it is usually installed, else the one the Claude desktop app brings along.
    static string? Find()
    {
        if (Environment.GetEnvironmentVariable("S1XDECK_CLAUDE") is { } test) return test;
        var (home, roaming) = (Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData));
        var folders = (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';', StringSplitOptions.RemoveEmptyEntries).Append(Path.Combine(home, ".local", "bin")).Append(Path.Combine(roaming, "npm"));
        foreach (var f in folders) foreach (var name in new[] { "claude.exe", "claude.cmd" })
            try { if (Path.Combine(f.Trim('"'), name) is var path && File.Exists(path)) return path; } catch (ArgumentException) { }
        var app = new DirectoryInfo(Path.Combine(roaming, "Claude", "claude-code"));
        return app.Exists ? app.EnumerateDirectories().OrderByDescending(d => d.LastWriteTimeUtc).Select(d => Path.Combine(d.FullName, "claude.exe")).FirstOrDefault(File.Exists) : null;
    }
}
