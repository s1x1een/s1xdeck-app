using System.Security.Cryptography;
using System.Text;

namespace S1xDeck;

/// Credentials in the file of s1xdeck. Windows encrypts them for this user on this PC, so a copy of the file is worth nothing elsewhere.
static class Secret
{
    const string mark = "dpapi:";
    public static bool Hidden(string? text) => string.IsNullOrEmpty(text) || text.StartsWith(mark);
    public static string? Hide(string? plain) => Hidden(plain) ? plain : mark + Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(plain!), null, DataProtectionScope.CurrentUser));

    /// Null if it cannot be read, for example because the file came from another PC. Then one signs in again.
    public static string? Show(string? stored)
    {
        if (stored?.StartsWith(mark) != true) return stored;
        try { return Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(stored[mark.Length..]), null, DataProtectionScope.CurrentUser)); }
        catch (Exception e) when (e is CryptographicException or FormatException) { Store.Log("Zugangsdaten: " + e.Message); return null; }
    }
}
