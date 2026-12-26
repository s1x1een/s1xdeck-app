using Windows.Devices.Enumeration;

namespace S1xDeck;

/// Every camera that is plugged into this PC. OBS only knows them once it has a camera source, so Windows is asked.
static class Cameras
{
    public record Camera(string Id, string Name);
    static readonly string? made = Environment.GetEnvironmentVariable("S1XDECK_CAMERAS"); // tests invent some
    public static List<Camera> All { get; private set; } = [];

    public static async Task Loop()
    {
        while (true)
        {
            try
            {
                List<Camera> now = made != null ? [.. made.Split('|').Select(n => new Camera(n, n))] : [.. (await DeviceInformation.FindAllAsync(DeviceClass.VideoCapture)).Where(d => d.IsEnabled).Select(d => new Camera(d.Id, d.Name))];
                if (!now.SequenceEqual(All)) { All = now; Obs.LookForCameras(); Server.BroadcastState(); }
            }
            catch (Exception e) { Store.Log("Kameras: " + e.Message); }
            await Task.Delay(8000);
        }
    }

    /// The same camera in the list of OBS. It writes "Name:\\?\usb#22vid_…", Windows "\\?\USB#VID_…#{…}". Two of the same kind only differ there.
    public static string? InObs(string id, Dictionary<string, string> list)
    {
        if (list.ContainsKey(id)) return id;
        if (All.Find(c => c.Id == id) is not { } mine) return null;
        var place = mine.Id.Split(@"\\?\").Last().Split("#{")[0].Replace("#", "#22");
        return list.Keys.FirstOrDefault(k => k.Contains(place, StringComparison.OrdinalIgnoreCase)) ?? list.FirstOrDefault(p => p.Value == mine.Name).Key;
    }
}
