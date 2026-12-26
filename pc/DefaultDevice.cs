using System.Runtime.InteropServices;

namespace S1xDeck;

/// Makes a microphone or an output the default of Windows, like a click in the sound settings.
static class DefaultDevice
{
    public static void Set(string id)
    {
        var policy = (IPolicyConfig)new PolicyConfigClient();
        // Console, multimedia, communications: programs ask for one of them.
        for (var role = 0; role < 3; role++) Marshal.ThrowExceptionForHR(policy.SetDefaultEndpoint(id, role));
    }

    // Windows has no documented way. This interface exists since Windows 7, and other device switchers use it too.
    [ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")] class PolicyConfigClient;

    [ComImport, Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPolicyConfig
    {
        void GetMixFormat(); void GetDeviceFormat(); void ResetDeviceFormat(); void SetDeviceFormat(); void GetProcessingPeriod();
        void SetProcessingPeriod(); void GetShareMode(); void SetShareMode(); void GetPropertyValue(); void SetPropertyValue();
        [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role);
    }
}
