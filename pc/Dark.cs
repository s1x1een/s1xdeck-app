using System.Runtime.InteropServices;

namespace S1xDeck;

/// Like standby, only that the PC goes on working: the screens go off, music pauses, the sound is off. Any key or the mouse brings everything back.
static class Dark
{
    static volatile bool on, wake;
    public static bool On => on;

    public static async Task Switch()
    {
        if (on) { wake = true; return; }
        on = true;
        wake = false;
        try { await Song.PauseAll(); } catch (Exception e) { Store.Log("Pause: " + e.Message); }
        // Windows forgets the wish to stay awake when the thread that asked for it ends, so one stays for the whole night.
        new Thread(Night) { IsBackground = true }.Start();
    }

    static void Night()
    {
        var silent = true;
        void Loud(object? sender, EventArgs e) { if (!silent) Mixer.Silence(false); }
        AppDomain.CurrentDomain.ProcessExit += Loud; // an update from the phone in the middle of the night
        try
        {
            try { silent = Mixer.Silence(true); } catch (Exception e) { Store.Log("Bildschirm aus: " + e.Message); }
            _ = SetThreadExecutionState(0x80000000 | 1 /* the PC does not fall asleep */);
            Server.BroadcastState();
            Thread.Sleep(700); // the hand is still on the mouse
            Screens(2);
            Thread.Sleep(1500);
            var last = LastInput();
            while (!wake && LastInput() == last) Thread.Sleep(200);
            if (wake) mouse_event(1 /* move */, 0, 1, 0, 0); // from the phone: Windows only switches on for a hand at the PC
        }
        finally
        {
            AppDomain.CurrentDomain.ProcessExit -= Loud;
            _ = SetThreadExecutionState(0x80000000);
            try { Loud(null, EventArgs.Empty); } catch (Exception e) { Store.Log("Bildschirm an: " + e.Message); }
            on = false;
            Server.BroadcastState();
        }
    }

    static uint LastInput() { var i = new Input { Size = 8 }; return GetLastInputInfo(ref i) ? i.Time : 0; }
    /// 2: off. Windows only listens to a window, any will do.
    static void Screens(int state)
    {
        var w = new NativeWindow();
        w.CreateHandle(new CreateParams());
        SendMessage(w.Handle, 0x112, 0xF170, state);
        w.DestroyHandle();
    }

    [StructLayout(LayoutKind.Sequential)] struct Input { public uint Size, Time; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref Input i);
    [DllImport("user32.dll")] static extern void mouse_event(uint what, int x, int y, uint data, nint extra);
    [DllImport("user32.dll")] static extern nint SendMessage(nint window, int message, nint what, nint how);
    [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint state);
}
