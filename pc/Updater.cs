using System.Diagnostics;
using System.Net;
using System.Security.Cryptography;
using System.Text.Json.Nodes;

namespace S1xDeck;

/// Looks for a newer version on the website. The user decides, then this exe replaces itself and starts again.
static class Updater
{
    public record Release(string Version, string Notes, string Url, string Sha256);

    public static readonly string Version = typeof(Updater).Assembly.GetName().Version!.ToString(3);
    static readonly string site = Environment.GetEnvironmentVariable("S1XDECK_SITE") ?? "https://s1xdeck.pages.dev"; // tests point this at a fake
    static readonly HttpClient http = new() { DefaultRequestHeaders = { { "User-Agent", "s1xdeck" } }, Timeout = TimeSpan.FromMinutes(15) };
    static readonly string exe = Environment.ProcessPath!, old = exe + ".alt", next = exe + ".neu";
    static Release? release;
    static bool busy;
    public static Release? Found => release;
    public static bool Busy => busy;

    public static object? State => release is { } r ? new { version = r.Version, notes = r.Notes, busy } : null;

    public static async Task Loop()
    {
        try { File.Delete(old); File.Delete(next); } catch (Exception e) { Store.Log("Update: " + e.Message); }
        while (true)
        {
            try { await Check(); } catch (Exception e) { Store.Log("Update-Suche: " + e.Message); }
            await Task.Delay(TimeSpan.FromSeconds(site.StartsWith("http://127.0.0.1") ? 2 : 60)); // everybody who has s1xdeck open shall see a new version right away
        }
    }

    public static async Task Check() => release = await Newer();

    static async Task<Release?> Newer()
    {
        using var answer = await http.GetAsync(site + "/version.json");
        if (answer.StatusCode == HttpStatusCode.NotFound) return null; // nothing published yet
        var r = JsonNode.Parse(await answer.EnsureSuccessStatusCode().Content.ReadAsStringAsync())!;
        var version = (string)r["version"]!;
        if (System.Version.Parse(version) <= System.Version.Parse(Version)) return null;
        var news = r["news"]?[Store.Cur.Lang == "en" ? "en" : "de"]?.AsArray().Select(n => "• " + n);
        return new(version, string.Join("\n", news ?? []), $"{site}/s1xdeck-Setup.exe?{version}", (string)r["sha256"]!);
    }

    public static async Task Install()
    {
        if (busy || release is not { } r) return;
        busy = true;
        try
        {
            await using (var from = await http.GetStreamAsync(r.Url))
            await using (var to = File.Create(next)) await from.CopyToAsync(to);
            await using (var file = File.OpenRead(next))
                if (!Convert.ToHexString(await SHA256.HashDataAsync(file)).Equals(r.Sha256, StringComparison.OrdinalIgnoreCase))
                    throw new Exception(Program.Text("Die Datei ist unvollständig angekommen. Versuch es noch einmal.", "The file did not arrive completely. Try again."));
            // Windows lets a running exe be renamed, but not overwritten.
            File.Move(exe, old, overwrite: true);
            try { File.Move(next, exe); }
            catch { File.Move(old, exe); throw; }
        }
        catch (UnauthorizedAccessException e)
        {
            throw new Exception(Program.Text("s1xdeck darf in seinem Ordner nichts ändern. Leg s1xdeck.exe z. B. auf den Desktop.", "s1xdeck may not change anything in its folder. Put s1xdeck.exe on the desktop, for example."), e);
        }
        finally { busy = false; }
        Process.Start(new ProcessStartInfo(exe, "--restarted --tray") { UseShellExecute = true });
        Application.Exit();
    }
}
