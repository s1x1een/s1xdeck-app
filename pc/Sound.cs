using System.Collections.Concurrent;
using NAudio.CoreAudioApi;
using NAudio.Wave;
using NAudio.Wave.SampleProviders;

namespace S1xDeck;

static class Sound
{
    static readonly ConcurrentDictionary<WasapiPlayer, MediaFoundationReader> playing = new();

    public static void Play(string name, float volume)
    {
        var path = Path.Combine(Store.Media, Path.GetFileName(name));
        if (!File.Exists(path)) throw new Exception("Bei diesem Knopf fehlt die Sound-Datei.");
        var devices = Active();
        // An unplugged headset falls back to the default, an unplugged second output is skipped.
        Play(path, volume, devices.Find(d => d.ID == Store.Cur.Device) ?? Default());
        if (devices.Find(d => d.ID == Store.Cur.Device2) is { } second) Play(path, volume, second);
    }

    static void Play(string path, float volume, MMDevice device)
    {
        MediaFoundationReader reader;
        try { reader = new MediaFoundationReader(path); }
        catch (Exception e) { throw new Exception($"Windows kann „{Path.GetFileName(path)}“ nicht abspielen. Nimm eine mp3 oder wav.", e); }
        WasapiPlayer? output = null;
        try
        {
            output = new WasapiPlayerBuilder().WithDevice(device).WithSharedMode().Build();
            output.Init(new VolumeSampleProvider(reader.ToSampleProvider()) { Volume = Math.Clamp(volume, 0, 2) });
            output.PlaybackStopped += (_, _) => { playing.TryRemove(output, out var _); output.Dispose(); reader.Dispose(); };
            playing[output] = reader;
            output.Play();
        }
        catch
        {
            if (output != null) { playing.TryRemove(output, out var _); output.Dispose(); }
            reader.Dispose();
            throw;
        }
    }

    /// Plays until the end or until it is told to stop, on the same outputs as the sounds of the deck.
    public static async Task Speak(WaveStream sound, float volume, CancellationToken stop)
    {
        var done = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        using var output = new WasapiPlayerBuilder().WithDevice(Active().Find(d => d.ID == Store.Cur.Device) ?? Default()).WithSharedMode().Build();
        output.Init(new VolumeSampleProvider(sound.ToSampleProvider()) { Volume = volume });
        output.PlaybackStopped += (_, _) => done.TrySetResult();
        using var _ = stop.Register(output.Stop);
        output.Play();
        await done.Task;
        stop.ThrowIfCancellationRequested();
    }

    public static void StopAll() { foreach (var o in playing.Keys) o.Stop(); }

    public static object[] Devices()
    {
        try { return [.. Active().Select(d => new { id = d.ID, name = d.FriendlyName })]; }
        catch (Exception e) { Store.Log("Audio: " + e.Message); return []; }
    }

    static List<MMDevice> Active()
    {
        using var all = new MMDeviceEnumerator();
        return [.. all.EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active)];
    }

    static MMDevice Default()
    {
        using var all = new MMDeviceEnumerator();
        return all.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
    }
}
