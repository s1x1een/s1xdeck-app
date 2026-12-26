using System.Runtime.InteropServices;

namespace S1xDeck;

/// Where the last symbol to the left of a place in the taskbar ends. Windows 11 draws its taskbar itself, only the interface for screen readers knows what is on it.
static class TaskbarRoom
{
    static volatile int end = int.MinValue;
    static volatile bool busy, broken;
    static long asked;

    /// Asks in the background every 2 s, since that takes a few milliseconds. Until the first answer, and if Windows does not say: everything is free.
    public static int TakenUntil(nint bar, int place)
    {
        if (!busy && !broken && Environment.TickCount64 - asked > 2000)
        {
            (busy, asked) = (true, Environment.TickCount64);
            _ = Task.Run(() =>
            {
                try { end = Find(bar, place); }
                catch (COMException) { } // the taskbar is being built anew
                catch (Exception e) { broken = true; Store.Log("Platz in der Taskleiste: " + e.Message); }
                finally { busy = false; }
            });
        }
        return end;
    }

    static int Find(nint bar, int place)
    {
        var windows = (IUIAutomation)new CUIAutomation();
        var buttons = windows.ElementFromHandle(bar).FindAll(4 /* everything below */, windows.CreatePropertyCondition(30003 /* kind */, 50000 /* button */));
        var last = int.MinValue;
        for (var i = 0; i < buttons.Length; i++)
        {
            var b = buttons.GetElement(i);
            // The weather moves by itself and has its own place, see Taskbar.
            if (b.GetCurrentPropertyValue(30001 /* place */) is double[] { Length: 4 } r && r[2] > 0 && r[0] < place && !((b.GetCurrentPropertyValue(30011 /* id */) as string)?.Contains("Widgets") ?? false)) last = Math.Max(last, (int)(r[0] + r[2]));
        }
        return last;
    }

    // Only what is needed. The unnamed ones hold the place of the others, the order is fixed by Windows.
    [ComImport, Guid("ff48dba4-60ef-4201-aa87-54103eef594e")] class CUIAutomation { }
    [ComImport, Guid("30cbe57d-d9d0-452a-ab13-7ac5ac4825ee"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IUIAutomation
    {
        void _1(); void _2(); void _3();
        IElement ElementFromHandle(nint window);
        void _5(); void _6(); void _7(); void _8(); void _9(); void _10(); void _11(); void _12(); void _13(); void _14(); void _15(); void _16(); void _17(); void _18(); void _19(); void _20();
        ICondition CreatePropertyCondition(int property, [MarshalAs(UnmanagedType.Struct)] object value);
    }
    [ComImport, Guid("352ffba8-0973-437c-a61f-f64cafd81df9"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ICondition { }
    [ComImport, Guid("d22108aa-8ac5-49a5-837b-37bbb3d7591e"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IElement
    {
        void _1(); void _2(); void _3();
        IElements FindAll(int scope, ICondition condition);
        void _5(); void _6(); void _7();
        [return: MarshalAs(UnmanagedType.Struct)] object GetCurrentPropertyValue(int property);
    }
    [ComImport, Guid("14314595-b4bc-4055-95f2-58f2e42c9855"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IElements { int Length { get; } IElement GetElement(int index); }
}
