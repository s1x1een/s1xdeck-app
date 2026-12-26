using System.Text.Json.Nodes;
using Windows.Devices.Enumeration;

namespace S1xDeck;

/// Every camera that is plugged into this PC. OBS only knows them once it has a camera source, so Windows is asked.
static class Cameras
{
    /// Name: as the user reads it, two of the same kind get a number. Plain: as Windows says it.
    public record Camera(string Id, string Name, string Plain);
    static readonly string? made = Environment.GetEnvironmentVariable("S1XDECK_CAMERAS"); // tests invent some: "A|B", or "Red=4278190335" for a color source
    public static List<Camera> All { get; private set; } = [];

    public static async Task Loop()
    {
        while (true)
        {
            try
            {
                List<(string Id, string Name)> found = made != null ? [.. made.Split('|').Select(n => n.Split('=')).Select(n => (n[^1], n[0]))]
                    : [.. (await DeviceInformation.FindAllAsync(DeviceClass.VideoCapture)).Where(d => d.IsEnabled && !d.Name.StartsWith("OBS Virtual")).Select(d => (d.Id, d.Name)).OrderBy(d => d.Id, StringComparer.Ordinal)];
                List<Camera> now = [.. found.Select((c, i) => new Camera(c.Id, found.Count(o => o.Name == c.Name) == 1 ? c.Name : $"{c.Name} {found.Take(i + 1).Count(o => o.Name == c.Name)}", c.Name))];
                if (!now.SequenceEqual(All))
                {
                    All = now;
                    Obs.LookForCameras();
                    AddPage();
                    Server.BroadcastState();
                }
            }
            catch (Exception e) { Store.Log("Kameras: " + e.Message); }
            await Task.Delay(8000);
        }
    }

    /// The first time there is a camera, the page for it appears by itself. Once: whoever deletes it does not get it again.
    static void AddPage()
    {
        if (All.Count == 0 || Store.Cur.CamPage) return;
        Store.Set(c =>
        {
            var pages = c.Pages.DeepClone().AsArray();
            if (!pages.Any(p => (string?)p!["id"] == "kameras"))
                pages.Insert(pages.TakeWhile(p => (string?)p!["id"] is not ("chat" or "discord" or "ton" or "pc")).Count(), new JsonObject
                {
                    ["id"] = "kameras", ["name"] = "Kameras", ["cols"] = 4, ["game"] = "", ["tiles"] = new JsonArray(
                        Tile("kameras-mix", 0, 0, 4, 4, "", "", "cams"),
                        Tile("kameras-discord", 0, 4, 2, 1, "Discord: Kamera wechseln", "i:switch-camera", "", new JsonObject { ["type"] = "dcamdev", ["name"] = "next" }),
                        Tile("kameras-dcam", 2, 4, 2, 1, "Discord-Kamera", "i:video", "", new JsonObject { ["type"] = "dcam", ["mode"] = "toggle" })),
                });
            return c with { Pages = pages, CamPage = true };
        });
        Server.BroadcastPages();
    }
    static JsonObject Tile(string id, int x, int y, int w, int h, string label, string icon, string widget, params JsonObject[] actions) => new()
    {
        ["id"] = id, ["x"] = x, ["y"] = y, ["w"] = w, ["h"] = h, ["label"] = label, ["icon"] = icon, ["color"] = "", ["widget"] = widget, ["actions"] = new JsonArray(actions),
    };

    /// The same camera in the list of OBS. It writes "Name:\\?\usb#22vid_…", Windows "\\?\USB#VID_…#{…}". Two of the same kind only differ there.
    public static string? InObs(string id, Dictionary<string, string> list)
    {
        if (list.ContainsKey(id)) return id;
        if (All.Find(c => c.Id == id) is not { } mine) return null;
        var place = mine.Id.Split(@"\\?\").Last().Split("#{")[0].Replace("#", "#22");
        return list.Keys.FirstOrDefault(k => k.Contains(place, StringComparison.OrdinalIgnoreCase)) ?? list.FirstOrDefault(p => p.Value == mine.Plain).Key;
    }
}
