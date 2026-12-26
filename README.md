# s1xdeck

A free stream deck on your phone. `s1xdeck` runs on your Windows PC, your phone shows the buttons: Android with an app, iPhone and iPad in Safari.

**[Download at s1xdeck.pages.dev](https://s1xdeck.pages.dev)** · [Discord](https://discord.gg/b2mmFze74r) · [Deutsch](README.de.md)

![s1xdeck on the PC](site/public/bilder/en-pc.webp)

## What it does

- **Live with OBS:** one button starts the stream and the recording and stops your sounds, another ends both. All your scenes as a list or one button each, switch mics. Your stream key stays in OBS, s1xdeck never needs it.
- **Stream overlays for OBS and TikTok LIVE Studio:** alerts, goal, countdown that switches the scene, counters, latest people, wheel, camera frame, social bar and a poll in the chat. Each with its own address that only works on your PC, with preview and “Test”.
- **Twitch:** title and category, marker, poll, prediction, raid, shoutout, ads with the time left, chat rules and ready-made messages by button. Connect once under Settings → Twitch.
- **One live chat** from Twitch, YouTube and TikTok, on the phone, in its own window and as a see-through overlay for the stream. Right-click a person to see only their messages, or to ban them or time them out in the platform's own view.
- **Music:** Spotify in the stream as an overlay with cover, song, artist and time left. Lyrics on your own screen over your game: line by line, as karaoke or as single words over the whole screen, in seven styles.
- **Overlays of your own:** save lyrics, numbers and song under a name, for example one per game. Load them with one tap, pass them on as a code or a file. A grid helps when you move them.
- **Camera mixer:** a button for every camera of the PC, plus small, full camera, reaction and off. Press again and the camera goes back to exactly where it was. Stream and Discord switch separately.
- **Discord:** mute, deafen, camera, screen share, hang up, soundboard. Switch between several cameras with one key, even in the middle of a call.
- **Mixer:** a slider for the PC, the mic and every program that makes a sound right now. The channels of OBS stand below. Delete channels and whole categories or change their order. Mute all mics at once, choose mic and output from a list.
- **Claude Code:** read and write your chats on the phone, see what Claude is doing, allow or deny. Keep an eye on the limit of your plan.
- **Panic button, runs, automation:** one press mutes the mic, turns the camera off and shows the pause scene. Start and end of the stream run as one chain. Rules like “a raid comes, a sound plays”. Reads chat and bits aloud with a word filter. Warns on the phone about a muted mic or lost frames.
- **As many buttons as you like**, in any size, with your own pictures and several actions each. Also triggered by keys on the PC, for example the number pad. Right-click once to choose quickly, twice to edit. On the phone: tap, drag, pull bigger.
- **Send pages:** hold a page at the top or right-click it, then send it to friends as a code or a file. Programs, devices and keys of your PC do not go along, and whoever adds it sees first what every button does.
- **Several phones**, each with its own dashboard and its own choice of what s1xdeck opens with. Android phones also work by cable without Wi-Fi, as many as you have ports. The app remembers several PCs. Save your deck as a file and load it on another PC.
- **In the Windows taskbar and over your game:** connected phones, temperature, load, volume. Right-click it for everything important without opening a window.
- **Screen off, PC keeps running:** music pauses, sound is muted, the PC goes on working. A key, the mouse or the button on the phone brings everything back.
- **Christmas edition** from December to February: snow, fairy lights and hats everywhere. Switch it off in the settings.
- German and English, your own colors. New versions announce themselves and install with one click.

## What it does not do

- Switch the camera in Discord without OBS: Discord does not allow that. With OBS it works: the first press sets it up (not while you are live), then you choose “OBS Virtual Camera” in Discord once. OBS stays open beside the clock for that.
- Read YouTube and TikTok without their web page: you sign in once in a browser window on your PC, and s1xdeck reads the chat that stands there. If the page changes, this can break until the next version.
- Work over the internet. PC and phone must be in the same Wi-Fi or connected by USB. The connection is not encrypted (http), so only use it in your own network.
- Counting TikTok gifts, likes and followers by itself. TikTok gives them to no other program. There are goals and counters by button instead.
- Polls, predictions and ads on Twitch without being an Affiliate. Twitch does not allow it. The poll in the chat always works.

## Privacy

No account, no ads, no tracking. The program talks to your phone, to the services you connect (OBS, Discord, your chat platforms, Claude Code), if you turn on lyrics it sends title and artist to [lrclib.net](https://lrclib.net), and once a minute it asks s1xdeck.pages.dev whether there is a new version. The QR code for pairing leads over s1xdeck.pages.dev so the app opens, but address and code stand behind the #, which browsers never send. Settings stay in `%APPDATA%\s1xdeck`, chat sign-ins in a browser profile of their own on your PC.

Windows shows a warning at the first start, because the program has no paid signature: **More info → Run anyway**. What the program does stands here in the code, and the checks below run on a real Windows for everybody to see.

Access to Discord and Twitch is stored only on your PC, encrypted by Windows. It never gets to the phone, into an overlay or into a shared deck.

## How it is built

You need the [.NET 10 SDK](https://dotnet.microsoft.com/download), and for the app the Android SDK.

```bash
cd pc && dotnet publish -c Release -o ../dist
```

```bash
cd android && ANDROID_HOME=/path/to/sdk ./build.sh
```

| Folder | What is in it |
| --- | --- |
| `pc` | The Windows program (C#, Windows Forms, a small web server). `pc/web` is the interface that the phones load from it. |
| `android` | The Android app, a frame around the same interface |
| `site` | The website with the downloads. `site/publish.sh` puts it online on Cloudflare Pages |
| `test` | Tests that click through the running program. The first lines of each file say what it needs. |

Every push builds the program and tests it on a real Windows, see `.github/workflows`.

To publish a version: raise `<Version>` in `pc/s1xdeck.csproj`, write what is new in `site/versionen.json`, build, run `site/publish.sh`. Every running s1xdeck offers it within a minute. `android/s1xdeck.keystore`, the signing key of the app, is not in the repository.

## Licence

The code is here to be read. You may use the finished program for free, but not copy, change or pass on the code. See [LICENSE](LICENSE).

## Thanks

Icons by [Lucide](https://lucide.dev) (ISC). Temperature driver by [PawnIO](https://github.com/namazso/PawnIO.Setup), included unchanged. QR codes in the app are read by [ZXing](https://github.com/zxing/zxing) (Apache License 2.0). Lyrics from [LRCLIB](https://lrclib.net).
