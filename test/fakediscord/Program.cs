// Stand-in for the Discord app, for test/discord.js: same frames, same quirks (default sounds need guild "0", an event brings the new voice state).
// The test steers it with files in /tmp/s1xdeck-discord: deny, noscope, novideo, nosounds, novoice, mute, ping, quit. It writes what it receives to log.txt there.
using System.IO.Pipes;
using System.Text;
using System.Text.Json.Nodes;

const string dir = @"Z:\tmp\s1xdeck-discord\";
bool mute = false, deaf = false, video = false, share = false;
bool Has(string file) => File.Exists(dir + file);
bool Take(string file) { if (!Has(file)) return false; File.Delete(dir + file); return true; }
void Log(string line) => File.AppendAllText(dir + "log.txt", line + "\n");

while (true)
{
    using var pipe = new NamedPipeServerStream("discord-ipc-0", PipeDirection.InOut, 4, PipeTransmissionMode.Byte, PipeOptions.Asynchronous);
    await pipe.WaitForConnectionAsync();
    var gate = new SemaphoreSlim(1);
    var stop = new CancellationTokenSource();
    var subscribed = false;

    async Task Send(int op, JsonNode message)
    {
        var body = Encoding.UTF8.GetBytes(message.ToJsonString());
        await gate.WaitAsync();
        try
        {
            await pipe.WriteAsync(BitConverter.GetBytes(op));
            await pipe.WriteAsync(BitConverter.GetBytes(body.Length));
            await pipe.WriteAsync(body);
        }
        finally { gate.Release(); }
    }
    async Task<(int Op, JsonNode Message)> Read()
    {
        var head = new byte[8];
        await pipe.ReadExactlyAsync(head, stop.Token);
        var body = new byte[BitConverter.ToInt32(head, 4)];
        await pipe.ReadExactlyAsync(body, stop.Token);
        return (BitConverter.ToInt32(head), JsonNode.Parse(body)!);
    }
    Task Voice() => !subscribed ? Task.CompletedTask
        : Send(1, new JsonObject { ["cmd"] = "DISPATCH", ["evt"] = "VOICE_SETTINGS_UPDATE", ["data"] = new JsonObject { ["mute"] = mute, ["deaf"] = deaf } });

    Task Active(string what, bool on) => Send(1, new JsonObject { ["cmd"] = "DISPATCH", ["evt"] = what + "_STATE_UPDATE", ["data"] = new JsonObject { ["active"] = on } });

    _ = Task.Run(async () =>
    {
        while (!stop.IsCancellationRequested)
        {
            await Task.Delay(50);
            if (Take("mute")) { mute = !mute; await Voice(); }
            if (Take("ping")) await Send(3, new JsonObject { ["x"] = 1 });
            if (Take("quit")) { await Send(2, new JsonObject { ["code"] = 1000, ["message"] = "bye" }); stop.Cancel(); }
        }
    });
    try
    {
        var (op, hello) = await Read();
        Log($"HELLO {op} {hello.ToJsonString()}");
        if (((string)hello["client_id"]!).StartsWith('9')) { await Send(2, new JsonObject { ["code"] = 4000, ["message"] = "Invalid Client ID" }); continue; }
        await Send(1, new JsonObject { ["cmd"] = "DISPATCH", ["evt"] = "READY", ["data"] = new JsonObject { ["v"] = 1 } });
        while (true)
        {
            var (o, m) = await Read();
            Log($"{o} {m.ToJsonString()}");
            if (o != 1) continue;
            var a = m["args"]!;
            JsonNode data = new JsonObject();
            string? error = null;
            switch ((string)m["cmd"]!)
            {
                case "AUTHORIZE":
                    if (Has("deny")) error = "OAuth2 Error: access_denied: The resource owner or authorization server denied the request";
                    else if (Has("noscope") && a["scopes"]!.AsArray().Count > 1) error = "OAuth2 Error: invalid_scope: The requested scope is invalid, unknown, or malformed.";
                    else if (Has("novideo") && a["scopes"]!.AsArray().Count > 3) error = "OAuth2 Error: invalid_scope: The requested scope is invalid, unknown, or malformed.";
                    else data = new JsonObject { ["code"] = "code1" };
                    break;
                case "AUTHENTICATE": if (!((string)a["access_token"]!).StartsWith("acc")) error = "Invalid token"; break;
                case "GET_VOICE_SETTINGS": data = new JsonObject { ["mute"] = mute, ["deaf"] = deaf }; break;
                case "SUBSCRIBE": subscribed = true; break;
                case "GET_SOUNDBOARD_SOUNDS":
                    if (Has("nosounds")) { error = "Not authorized"; break; }
                    var list = new JsonArray(
                        new JsonObject { ["name"] = "quack", ["sound_id"] = "1", ["guild_id"] = null, ["emoji_name"] = "🦆", ["available"] = true },
                        new JsonObject { ["name"] = "weg", ["sound_id"] = "2", ["guild_id"] = "77", ["available"] = false });
                    for (var i = 0; i < 400; i++) list.Add(new JsonObject { ["name"] = "Sound " + i, ["sound_id"] = "10" + i, ["guild_id"] = "77", ["emoji_name"] = null, ["available"] = true });
                    data = list;
                    break;
                case "PLAY_SOUNDBOARD_SOUND": error = a["guild_id"] == null ? "Invalid sound" : Has("novoice") ? "Not in a voice channel" : null; break;
                case "TOGGLE_VIDEO": await Active("VIDEO", video = !video); break;
                case "TOGGLE_SCREENSHARE": await Active("SCREENSHARE", share = !share); break;
                case "SET_VOICE_SETTINGS": // answered only by the event, as Discord often does
                    mute = (bool?)a["mute"] ?? mute;
                    deaf = (bool?)a["deaf"] ?? deaf;
                    await Voice();
                    continue;
            }
            await Send(1, new JsonObject
            {
                ["cmd"] = (string)m["cmd"]!, ["nonce"] = (string)m["nonce"]!, ["evt"] = error == null ? null : "ERROR",
                ["data"] = error == null ? data : new JsonObject { ["code"] = 4000, ["message"] = error },
            });
        }
    }
    catch (Exception e) when (e is IOException or OperationCanceledException) { Log("BYE"); }
    finally { stop.Cancel(); }
}
