using NAudio.CoreAudioApi;

namespace S1xDeck;

/// What one does not notice while playing: talking into a muted microphone, a stream that loses pictures or its connection. The phones show it.
static class Warn
{
    /// mic, frames, stream, obs
    public static string[] Now { get; private set; } = [];

    public static async Task Loop()
    {
        var loud = new Queue<bool>();
        while (true)
        {
            var live = Obs.LiveSeconds != null;
            if (!Store.Cur.Warn || !live && Obs.Vanished == null) { loud.Clear(); Show([]); await Task.Delay(2000); continue; }
            var all = new List<string>();
            if (live && (Mixer.Mic == false || Obs.MicsOff))
            {
                // Only how loud it is, nothing is recorded. Speech goes up and down, so a few loud moments within three seconds are enough.
                loud.Enqueue(Peak() > .05f);
                if (loud.Count > 12) loud.Dequeue();
                if (loud.Count(l => l) >= 4) all.Add("mic");
            }
            else loud.Clear();
            if (live && Obs.Losing) all.Add("frames");
            if (live && Obs.Reconnecting) all.Add("stream");
            if (Obs.Vanished != null) all.Add("obs");
            Show(all);
            await Task.Delay(250);
        }
    }

    static void Show(IEnumerable<string> all)
    {
        var next = all.ToArray();
        if (next.SequenceEqual(Now)) return;
        Now = next;
        Server.BroadcastState();
    }

    static MMDevice? device;
    static DateTime looked;
    static float Peak()
    {
        try
        {
            if (device == null || DateTime.UtcNow - looked > TimeSpan.FromSeconds(20))
            {
                device?.Dispose();
                using var all = new MMDeviceEnumerator();
                (device, looked) = (all.HasDefaultAudioEndpoint(DataFlow.Capture, Role.Console) ? all.GetDefaultAudioEndpoint(DataFlow.Capture, Role.Console) : null, DateTime.UtcNow);
            }
            return device?.AudioMeterInformation.MasterPeakValue ?? 0;
        }
        catch (Exception e) { Store.Log("Mikro-Pegel: " + e.Message); device = null; return 0; }
    }
}
