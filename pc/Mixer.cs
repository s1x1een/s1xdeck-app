using System.Collections.Concurrent;
using System.Diagnostics;
using NAudio.CoreAudioApi;

namespace S1xDeck;

/// Windows volume, as a whole ("master"), of the microphone in use ("mic") and per program ("app:Discord"), and all microphones at once.
static class Mixer
{
    // Where a slider stood before it went to 0, so the same button brings it back.
    static readonly ConcurrentDictionary<string, int> before = new();
    static readonly HashSet<string> silenced = [];

    public static Dictionary<string, int> Levels { get; private set; } = [];
    /// False: every microphone of this PC is muted, so no program hears anything. Null: there is none.
    public static bool? Mic { get; private set; }
    /// On: not muted. Main: the one programs use as "default".
    public record Device(string Id, string Name, bool On, bool Main);
    public static List<Device> Mics { get; private set; } = [];
    public static List<Device> Outputs { get; private set; } = [];

    public static void Read()
    {
        var levels = new Dictionary<string, int>();
        void Add(string key, float level, bool mute)
        {
            var percent = (int)Math.Round(level * 100);
            if (levels.TryAdd(key, mute ? 0 : percent) && mute && percent > 0) before[key] = percent;
        }
        // A device without its own volume must not hide the programs.
        try
        {
            using var all = new MMDeviceEnumerator();
            if (all.HasDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia))
            {
                var v = all.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia).AudioEndpointVolume;
                Add("master", v.MasterVolumeLevelScalar, v.Mute);
            }
            if (InUse(all) is { } mic) Add("mic", mic.MasterVolumeLevelScalar, mic.Mute);
            Mics = Describe(all, DataFlow.Capture);
            Mic = Mics.Count == 0 ? null : Mics.Any(m => m.On);
            Outputs = Describe(all, DataFlow.Render);
        }
        catch (Exception e) { Store.Log("Gesamtlautstärke: " + e.Message); }
        Apps((name, volume) => Add("app:" + name, volume.Volume, volume.Mute));
        Levels = levels;
    }

    public static void Set(string key, int percent)
    {
        percent = Math.Clamp(percent, 0, 100);
        var level = percent / 100f;
        if (key is "master" or "mic")
        {
            using var all = new MMDeviceEnumerator();
            if ((key == "mic" ? InUse(all) : all.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia).AudioEndpointVolume) is not { } v) return;
            v.MasterVolumeLevelScalar = level;
            if (percent > 0) v.Mute = false;
        }
        else Apps((name, volume) =>
        {
            if ("app:" + name != key) return;
            volume.Volume = level;
            if (percent > 0) volume.Mute = false;
        });
        Levels = new(Levels) { [key] = percent };
    }

    static AudioEndpointVolume? InUse(MMDeviceEnumerator all) => all.HasDefaultAudioEndpoint(DataFlow.Capture, Role.Console) ? all.GetDefaultAudioEndpoint(DataFlow.Capture, Role.Console).AudioEndpointVolume : null;

    /// mode: "up", "down", "on", "off" or "toggle". "off" pulls the slider down to 0.
    public static void Change(string key, string mode)
    {
        if (key == "mic" && mode is ("on" or "off" or "toggle")) { SetMic(mode, Mics.Find(m => m.Main)?.Id ?? ""); return; }
        Read(); // the user may have moved the slider a moment ago
        if (!Levels.TryGetValue(key, out var now)) throw new Exception(key.StartsWith("app:")
            ? $"{key[4..]} macht gerade keinen Ton. Starte dort kurz etwas, dann geht es." : key == "mic" ? "Windows findet kein Mikrofon." : "Windows hat gerade keine Tonausgabe.");
        if (mode is "off" or "toggle" && now > 0) { before[key] = now; Set(key, 0); }
        else if (mode is "on" or "toggle") { if (now == 0) Set(key, before.GetValueOrDefault(key, 30)); }
        else if (mode is "up" or "down") Set(key, now + (mode == "up" ? 5 : -5));
    }

    /// The whole PC, without touching a slider. Returns whether it was silent before.
    public static bool Silence(bool quiet)
    {
        using var all = new MMDeviceEnumerator();
        if (!all.HasDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia)) return true;
        var v = all.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia).AudioEndpointVolume;
        var was = v.Mute;
        v.Mute = quiet;
        Read();
        return was;
    }

    /// id: one microphone, or "" for all.
    public static void SetMic(string mode, string id)
    {
        using var all = new MMDeviceEnumerator();
        var mics = Active(all, DataFlow.Capture).FindAll(m => id == "" || m.ID == id);
        if (mics.Count == 0) throw new Exception(id == "" ? "Windows findet kein Mikrofon." : "Dieses Mikro ist nicht angeschlossen.");
        var on = mode == "toggle" ? mics.All(m => m.AudioEndpointVolume.Mute) : mode == "on";
        lock (silenced)
        {
            // Only what we muted comes back, a microphone the user had switched off stays off.
            var ours = mics.FindAll(m => silenced.Contains(m.ID));
            foreach (var m in on && ours.Count > 0 ? ours : mics)
            {
                if (!on && !m.AudioEndpointVolume.Mute) silenced.Add(m.ID);
                m.AudioEndpointVolume.Mute = !on;
            }
            if (on) silenced.ExceptWith(mics.Select(m => m.ID));
        }
        Read();
    }

    /// Changes the default microphone or output of Windows. id: that one, or "" for the next.
    public static void Switch(DataFlow flow, string id)
    {
        using var all = new MMDeviceEnumerator();
        var devices = Describe(all, flow);
        var to = id != "" ? devices.Find(d => d.Id == id) : devices.Count > 0 ? devices[(devices.FindIndex(d => d.Main) + 1) % devices.Count] : null;
        var what = flow == DataFlow.Capture ? "Mikro" : "Ausgabegerät";
        if (to == null) throw new Exception(id == "" ? $"Windows findet kein {what}." : $"Dieses {what} ist nicht angeschlossen.");
        if (id == "" && devices.Count == 1) throw new Exception($"Es ist nur ein {what} angeschlossen.");
        DefaultDevice.Set(to.Id);
        Read();
    }

    static List<MMDevice> Active(MMDeviceEnumerator all, DataFlow flow) => [.. all.EnumerateAudioEndPoints(flow, DeviceState.Active)];
    static List<Device> Describe(MMDeviceEnumerator all, DataFlow flow)
    {
        // Console is the role of games and most programs. Some PCs have another default for calls, a switch sets both.
        var main = all.HasDefaultAudioEndpoint(flow, Role.Console) ? all.GetDefaultAudioEndpoint(flow, Role.Console).ID : "";
        return [.. Active(all, flow).Select(d => new Device(d.ID, d.FriendlyName, !d.AudioEndpointVolume.Mute, d.ID == main))];
    }

    static void Apps(Action<string, SimpleAudioVolume> visit)
    {
        using var all = new MMDeviceEnumerator();
        foreach (var device in all.EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active))
        {
            using var manager = device.AudioSessionManager;
            using var sessions = manager.Sessions;
            for (var i = 0; i < sessions.Count; i++)
            {
                using var session = sessions[i];
                if (session.IsSystemSoundsSession) continue;
                try { visit(Process.GetProcessById((int)session.GetProcessID).ProcessName, session.SimpleAudioVolume); }
                catch (ArgumentException) { } // the program just closed
            }
        }
    }
}
