using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text.Json.Nodes;

namespace S1xDeck;

/// The programs in the start menu, with their icons.
static class Apps
{
    public record App(string Name, string Path);

    static readonly string[] ignore = ["uninstall", "deinstall", "readme", "help", "hilfe", "website", "documentation", "release notes", "license"];
    // The first PC page shows those that are installed.
    static readonly string[] popular = ["Discord", "Spotify", "OBS Studio", "Medal", "Steam", "Roblox Player", "Roblox Studio", "Minecraft Launcher",
        "Epic Games Launcher", "Riot Client", "VALORANT", "League of Legends", "Battle.net", "EA", "Ubisoft Connect", "Claude", "Google Chrome", "Opera GX Browser",
        "Firefox", "Brave", "Visual Studio Code", "WhatsApp", "Telegram", "CapCut", "Blender", "NVIDIA App"];

    public static List<App> Find()
    {
        var found = new SortedDictionary<string, App>(StringComparer.CurrentCultureIgnoreCase);
        foreach (var root in new[] { Environment.SpecialFolder.Programs, Environment.SpecialFolder.CommonPrograms })
            foreach (var file in new DirectoryInfo(Environment.GetFolderPath(root)) is { Exists: true } dir
                ? dir.EnumerateFiles("*", new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true }) : [])
            {
                var name = Path.GetFileNameWithoutExtension(file.Name);
                if (file.Extension.ToLowerInvariant() is ".lnk" or ".url" && !ignore.Any(i => name.Contains(i, StringComparison.OrdinalIgnoreCase)))
                    found.TryAdd(name, new(name, file.FullName));
            }
        return [.. found.Values];
    }

    /// Saves the icon among the pictures and returns its file name, or null if there is none.
    public static string? SaveIcon(App app)
    {
        var file = $"App {app.Name}.png";
        var target = Path.Combine(Store.Media, file);
        if (File.Exists(target)) return file;
        var icon = nint.Zero;
        try
        {
            var (source, index) = Source(app.Path);
            if (PrivateExtractIconsW(source, index, 256, 256, out icon, out _, 1, 0) != 1 || icon == 0) return null;
            using var bitmap = Icon.FromHandle(icon).ToBitmap();
            bitmap.Save(target, ImageFormat.Png);
            return file;
        }
        catch (Exception e) { Store.Log($"Symbol von {app.Name}: {e.Message}"); return null; } // the button works without
        finally { if (icon != 0) DestroyIcon(icon); }
    }

    /// Which file holds the icon of a shortcut.
    static (string File, int Index) Source(string shortcut)
    {
        string icon, target = "";
        if (shortcut.EndsWith(".url", StringComparison.OrdinalIgnoreCase))
            icon = File.ReadLines(shortcut).FirstOrDefault(l => l.StartsWith("IconFile="))?[9..] ?? "";
        else
        {
            dynamic link = ((dynamic)Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell", true)!)!).CreateShortcut(shortcut);
            (icon, target) = ((string)link.IconLocation, (string)link.TargetPath);
        }
        var comma = icon.LastIndexOf(',');
        var index = 0;
        if (comma >= 0 && int.TryParse(icon[(comma + 1)..], out index)) icon = icon[..comma];
        return icon == "" ? (target, 0) : (Environment.ExpandEnvironmentVariables(icon), index);
    }

    /// Adds a button for every popular program on this PC to the page, four in a row.
    public static void AddTo(JsonNode page)
    {
        var tiles = page["tiles"]!.AsArray();
        var y = tiles.Max(t => (int)t!["y"]! + (int)t["h"]!);
        var installed = Find();
        var mine = popular.Select(p => installed.Find(a => a.Name.Equals(p, StringComparison.OrdinalIgnoreCase))).OfType<App>().ToList();
        for (var i = 0; i < mine.Count; i++)
        {
            var icon = SaveIcon(mine[i]);
            tiles.Add(new JsonObject
            {
                ["id"] = "app" + i, ["x"] = i % 4, ["y"] = y + i / 4, ["w"] = 1, ["h"] = 1, ["label"] = mine[i].Name, ["icon"] = icon == null ? "i:rocket" : "",
                ["image"] = icon, ["small"] = true, ["color"] = "", ["widget"] = "",
                ["actions"] = new JsonArray(new JsonObject { ["type"] = "open", ["target"] = mine[i].Path }),
            });
        }
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern uint PrivateExtractIconsW(string file, int index, int width, int height, out nint icon, out uint id, uint count, uint flags);
    [DllImport("user32.dll")] static extern bool DestroyIcon(nint icon);
}
