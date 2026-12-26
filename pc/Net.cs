using System.Diagnostics;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;

namespace S1xDeck;

/// How phones reach this PC: over WLAN/LAN, or over a USB cable while the phone shares its network with the PC.
static class Net
{
    record Link(string Address, bool Usb, int Index);
    // iPhone: "Apple Mobile Device Ethernet". Android: "Remote NDIS based Internet Sharing Device" or "UsbNcm Host Device".
    static readonly string[] usbNames = ["Apple Mobile Device", "Remote NDIS", "UsbNcm"];
    static Link[] links = [];

    public static object[] Links => [.. links.Select(l => new { address = l.Address, usb = l.Usb })];
    /// The PC itself goes online through the cable, which costs the phone's mobile data.
    public static bool MobileData { get; private set; }

    public static void Read()
    {
        try
        {
            var online = OnlineAddress();
            links = [.. NetworkInterface.GetAllNetworkInterfaces()
                .Where(n => n.OperationalStatus == OperationalStatus.Up && n.GetIPProperties().GatewayAddresses.Count > 0)
                .SelectMany(n => n.GetIPProperties().UnicastAddresses
                    .Where(a => a.Address.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(a.Address))
                    .Select(a => (a.Address, Usb: usbNames.Any(n.Description.Contains), n.GetIPProperties().GetIPv4Properties().Index)))
                .OrderByDescending(a => a.Address.Equals(online)) // VPNs and virtual machines come later
                .Select(a => new Link($"{a.Address}:{Server.Port}", a.Usb, a.Index))];
            MobileData = links.Any(l => l.Usb && l.Address.StartsWith(online + ":"));
        }
        catch (NetworkInformationException e) { Store.Log("Netzwerk: " + e.Message); }
    }

    /// The address Windows would use for the internet. Connecting a UDP socket only looks up the route, nothing is sent.
    static IPAddress? OnlineAddress()
    {
        using var s = new Socket(AddressFamily.InterNetwork, SocketType.Dgram, ProtocolType.Udp);
        try { s.Connect(IPAddress.Parse("1.1.1.1"), 53); return ((IPEndPoint)s.LocalEndPoint!).Address; }
        catch (SocketException) { return null; }
    }

    /// Changing the firewall and the network order needs admin rights, so Windows asks once and this exe runs Apply.
    public static async Task PrepareUsb()
    {
        var usb = links.Where(l => l.Usb).Select(l => l.Index).Distinct().ToList();
        if (usb.Count == 0) throw new Exception("Noch kein Handy per USB erkannt.");
        using var p = Program.Elevate("--usb-setup " + string.Join(",", usb)) ?? throw new Exception("Windows hat die Admin-Rechte nicht erteilt.");
        await p.WaitForExitAsync();
        Read();
        if (p.ExitCode != 0) throw new Exception("Das hat nicht geklappt. Erlaube s1xdeck in der Windows-Firewall von Hand (privat und öffentlich).");
    }

    public static int Apply(IEnumerable<int> cables)
    {
        var exe = "program=" + Environment.ProcessPath;
        // A "no" to the first firewall question left a blocking rule, which would win over ours.
        Netsh("advfirewall", "firewall", "delete", "rule", "name=all", exe);
        // Windows treats the cable as a public network, so cables are allowed everywhere, but WLAN only at home.
        var ok = true;
        foreach (var where in new[] { "profile=private", "interfacetype=lan" })
            ok &= Netsh("advfirewall", "firewall", "add", "rule", "name=s1xdeck", "dir=in", "action=allow", exe, "remoteip=localsubnet", where);
        // The highest metric is the last choice: the PC keeps using its own WLAN or LAN for the internet.
        foreach (var index in cables)
        {
            ok &= Netsh("interface", "ipv4", "set", "interface", index.ToString(), "metric=9999");
            Netsh("interface", "ipv6", "set", "interface", index.ToString(), "metric=9999");
        }
        return ok ? 0 : 1;
    }

    static bool Netsh(params string[] args)
    {
        using var p = Process.Start(new ProcessStartInfo("netsh", args) { CreateNoWindow = true })!;
        p.WaitForExit();
        return p.ExitCode == 0;
    }
}
