// Checks pc/Mixer.cs against a made-up Windows mixer: Wine has no real one. Usage: dotnet run --project test/mixer
using NAudio.CoreAudioApi;
using S1xDeck;

void Is<T>(T expected, T got, string what) { if (!Equals(expected, got)) { Console.WriteLine($"FEHLER {what}: {got} statt {expected}"); Environment.Exit(1); } }
var me = System.Diagnostics.Process.GetCurrentProcess();
var app = "app:" + me.ProcessName; // stands for Spotify
var speaker = new MMDevice { ID = "out" };
var spotify = new AudioSessionControl { GetProcessID = (uint)me.Id };
speaker.AudioSessionManager.Sessions.List.Add(spotify);
speaker.AudioEndpointVolume.MasterVolumeLevelScalar = .62f;
spotify.SimpleAudioVolume.Volume = .35f;
MMDeviceEnumerator.Out.Add(speaker);
int Now(string key) { Mixer.Read(); return Mixer.Levels[key]; }

Mixer.Change(app, "down");
Is(30, Now(app), "leiser"); Is(62, Now("master"), "der PC bleibt, wie er ist");
Mixer.Change(app, "up");
Is(35, Now(app), "lauter");
Mixer.Change(app, "toggle");
Is(0f, spotify.SimpleAudioVolume.Volume, "Regler ganz unten");
Mixer.Change(app, "off");
Mixer.Change(app, "toggle");
Is(35, Now(app), "kommt auf den alten Stand zurück");
Mixer.Change("master", "off");
Is(0, Now("master"), "PC-Ton aus");
Mixer.Change("master", "off");
Mixer.Change("master", "on");
Is(62, Now("master"), "PC-Ton wieder an");
Mixer.Change("master", "on");
Is(62, Now("master"), "an bleibt an");
Mixer.Set("master", 98); Mixer.Change("master", "up");
Is(100, Now("master"), "nicht über 100");
// Muted in Windows itself, not by us: counts as silent and comes back audible at its level.
spotify.SimpleAudioVolume.Mute = true;
Is(0, Now(app), "in Windows stumm");
Mixer.Change(app, "toggle");
Is(false, spotify.SimpleAudioVolume.Mute, "wieder hörbar"); Is(35, Now(app), "alter Stand");
try { Mixer.Change("app:Nichts", "up"); Is("Fehler", "nichts", "unbekanntes Programm"); } catch (Exception e) { Is(true, e.Message.Contains("macht gerade keinen Ton"), e.Message); }
Console.WriteLine("ok Lautstärke: lauter, leiser, ganz aus und zurück, nur das eine Programm");

Mixer.Read(); Is(null, Mixer.Mic, "kein Mikro");
try { Mixer.SetMic("off", ""); Is("Fehler", "nichts", "kein Mikro"); } catch (Exception e) { Is(true, e.Message.Contains("kein Mikrofon"), e.Message); }
MMDevice headset = new() { ID = "headset" }, webcam = new() { ID = "webcam" };
webcam.AudioEndpointVolume.Mute = true; // the user switched this one off
MMDeviceEnumerator.In.AddRange([headset, webcam]);
Mixer.Read(); Is(true, Mixer.Mic, "ein Mikro hört");
Mixer.SetMic("toggle", "");
Is((true, true), (headset.AudioEndpointVolume.Mute, webcam.AudioEndpointVolume.Mute), "alle stumm");
Mixer.Read(); Is(false, Mixer.Mic, "Anzeige stumm");
Mixer.SetMic("off", "");
Mixer.SetMic("toggle", "");
Is((false, true), (headset.AudioEndpointVolume.Mute, webcam.AudioEndpointVolume.Mute), "nur unseres kommt zurück");
headset.AudioEndpointVolume.Mute = true; // both muted by the user: the button still helps
Mixer.SetMic("on", "");
Is(false, headset.AudioEndpointVolume.Mute, "an heißt an");
Console.WriteLine("ok Mikro überall stumm und zurück, vom Nutzer ausgeschaltete bleiben aus");

webcam.AudioEndpointVolume.Mute = headset.AudioEndpointVolume.Mute = false;
Mixer.SetMic("off", "webcam");
Is((false, true), (headset.AudioEndpointVolume.Mute, webcam.AudioEndpointVolume.Mute), "nur das eine stumm");
Mixer.Read(); Is(true, Mixer.Mic, "das andere hört noch"); Is("True,False", string.Join(",", Mixer.Mics.Select(m => m.On)), "jedes mit eigener Lampe");
Mixer.SetMic("toggle", "webcam");
Is(false, webcam.AudioEndpointVolume.Mute, "wieder an");
Is("headset", Mixer.Mics.Single(m => m.Main).Id, "Standard-Mikro");
Mixer.Switch(DataFlow.Capture, "");
Is("webcam", Mixer.Mics.Single(m => m.Main).Id, "zum nächsten");
Mixer.Switch(DataFlow.Capture, "");
Is("headset", Mixer.Mics.Single(m => m.Main).Id, "und reihum zurück");
Mixer.Switch(DataFlow.Capture, "webcam");
Is("webcam", Mixer.Mics.Single(m => m.Main).Id, "ein bestimmtes");
try { Mixer.Switch(DataFlow.Capture, "weg"); Is("Fehler", "nichts", "abgezogenes Mikro"); } catch (Exception e) { Is(true, e.Message.Contains("nicht angeschlossen"), e.Message); }
try { Mixer.Switch(DataFlow.Render, ""); Is("Fehler", "nichts", "nur ein Ausgabegerät"); } catch (Exception e) { Is(true, e.Message.Contains("nur ein Ausgabegerät"), e.Message); }
Console.WriteLine("ok Einzelnes Mikro stumm, Standard-Mikro wechseln");

namespace S1xDeck { static class DefaultDevice { public static void Set(string id) => MMDeviceEnumerator.Main = id; } }
namespace S1xDeck { static class Store { public static void Log(string text) => Console.WriteLine("Log: " + text); } }

namespace NAudio.CoreAudioApi
{
    enum DataFlow { Render, Capture }
    enum Role { Console, Multimedia }
    enum DeviceState { Active }
    class AudioEndpointVolume { public float MasterVolumeLevelScalar { get; set; } = 1; public bool Mute { get; set; } }
    class SimpleAudioVolume { public float Volume { get; set; } = 1; public bool Mute { get; set; } }
    class AudioSessionControl : IDisposable { public uint GetProcessID; public bool IsSystemSoundsSession; public SimpleAudioVolume SimpleAudioVolume = new(); public void Dispose() { } }
    class SessionCollection : IDisposable { public List<AudioSessionControl> List = []; public int Count => List.Count; public AudioSessionControl this[int i] => List[i]; public void Dispose() { } }
    class AudioSessionManager : IDisposable { public SessionCollection Sessions = new(); public void Dispose() { } }
    class MMDevice { public string ID = ""; public string FriendlyName => ID; public AudioEndpointVolume AudioEndpointVolume = new(); public AudioSessionManager AudioSessionManager = new(); }
    class MMDeviceEnumerator : IDisposable
    {
        public static List<MMDevice> Out = [], In = [];
        public static string Main = "";
        List<MMDevice> Of(DataFlow f) => f == DataFlow.Render ? Out : In;
        public bool HasDefaultAudioEndpoint(DataFlow f, Role r) => Of(f).Count > 0;
        public MMDevice GetDefaultAudioEndpoint(DataFlow f, Role r) => Of(f).Find(d => d.ID == Main) ?? Of(f)[0];
        public IEnumerable<MMDevice> EnumerateAudioEndPoints(DataFlow f, DeviceState s) => Of(f);
        public void Dispose() { }
    }
}
