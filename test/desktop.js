// What only a real Windows desktop shows: the setup, the right-click menu, a page in its own window, the running song, the chat window for YouTube and TikTok, uninstalling.
// Usage: node test/desktop.js <s1xdeck.exe> <lan-ip> [screenshot-folder]. Installs and removes s1xdeck and clicks around, so it is meant for the test machine of GitHub.
const assert = require("assert"), fs = require("fs"), path = require("path"), http = require("http"), { spawn, spawnSync } = require("child_process"), { chromium } = require("playwright");
const { data, config, wait, ok, until, alive, connect, powershell } = require("./env.js"), [, , exe, ip, shots] = process.argv;
const RED = "4278190335", BLUE = "4294901760"; // cameras without cameras: color sources in OBS
const installed = path.join(process.env.LOCALAPPDATA, "Programs/s1xdeck/s1xdeck.exe"), links = [path.join(process.env.APPDATA, "Microsoft/Windows/Start Menu/Programs/s1xdeck.lnk"), path.join(process.env.USERPROFILE, "Desktop/s1xdeck.lnk")];
const entry = () => spawnSync("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\s1xdeck"]).status === 0;
const env = { ...process.env, S1XDECK_SITE: "http://127.0.0.1:1", S1XDECK_TWITCH: "ws://127.0.0.1:7701", S1XDECK_TWITCH_API: "http://127.0.0.1:7703", S1XDECK_CLAUDE: path.join(__dirname, "fakeclaude.cmd"), S1XDECK_TEST_KEYS: "1", S1XDECK_CAMERAS: "Testkamera A|Testkamera B|Testkamera C", S1XDECK_CHAT_PAGES: "http://127.0.0.1:7702", S1XDECK_LYRICS: "http://127.0.0.1:7702" };

const screen = `Add-Type -A System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes; Add-Type -Name M -Namespace W -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, IntPtr e);'
$a = [Windows.Automation.AutomationElement]
function Named($from, $scope, $name) { $from.FindFirst($scope, (New-Object Windows.Automation.PropertyCondition $a::NameProperty, $name)) }
function Find($name) { foreach ($p in Get-Process s1xdeck -ErrorAction SilentlyContinue) { foreach ($w in $a::RootElement.FindAll('Children', (New-Object Windows.Automation.PropertyCondition $a::ProcessIdProperty, $p.Id))) { if ($w.Current.Name -eq $name) { return $w }; if ($e = Named $w Descendants $name) { return $e } } } }
function Click($e, $right) { $r = $e.Current.BoundingRectangle; [W.M]::SetCursorPos($r.X + $r.Width / 2, $r.Y + $r.Height / 2); Start-Sleep -m 200; if ($right) { [W.M]::mouse_event(8, 0, 0, 0, 0); [W.M]::mouse_event(16, 0, 0, 0, 0) } else { [W.M]::mouse_event(2, 0, 0, 0, 0); [W.M]::mouse_event(4, 0, 0, 0, 0) }; Start-Sleep -m 700 }
function Shot($name) { ${shots ? `$r = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $b = New-Object Drawing.Bitmap $r.Width, $r.Height; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0, 0, 0, 0, $b.Size); $b.Save("${path.resolve(shots ?? ".")}\\$name.png")` : ""} }
`;
/** Runs PowerShell with the helpers above and gives back what it prints. */
const VERSE = ["Schnee fällt leise auf die Stadt", "und der Stream geht wieder an", "tausend Lichter, alle wach", "keiner von uns schläft heut Nacht", "drück den Knopf und wir sind live", "mitten in der Winterzeit", "alle Freunde sind dabei", "bis der Morgen wieder scheint"];
const ps = script => powershell(screen + script).trim();
const there = name => ps(`if (Find '${name}') { 'da' }`) === "da", click = name => ps(`$e = Find '${name}'; if ($e) { Click $e; 'da' }`) === "da";
const windows = () => ps(`$a::RootElement.FindAll('Children', [Windows.Automation.Condition]::TrueCondition) | % { $_.Current.Name }`).split(/\r?\n/);

/** Pages like the ones of YouTube, with a chat that goes on, and a page with music. */
const wav = (seconds, rate = 8000) => { const b = Buffer.alloc(44 + seconds * rate, 128); b.write("RIFF", 0); b.writeUInt32LE(b.length - 8, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write("data", 36); b.writeUInt32LE(b.length - 44, 40); for (let i = 44; i < b.length; i++) b[i] = 128 + 60 * Math.sin(i * .2); return b; };
const picture = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const served = [], pages = {
  "/login": ["text/html", "<h1>Anmelden</h1>"], "/youtube/kanal": ["text/html", `<script>window.ytInitialPlayerResponse = { videoDetails: { isLive: true, videoId: "abcdefghijk" } }</script>`],
  "/live_chat/abcdefghijk": ["text/html", `<meta charset=utf-8><body style="background:#fff;font:18px sans-serif"><yt-live-chat-item-list-renderer></yt-live-chat-item-list-renderer><script>let n = 0; setInterval(() => { if (n > 5) return; const e = document.createElement("yt-live-chat-text-message-renderer"); e.id = "m" + n; e.style.display = "block";
    e.innerHTML = '<span id="author-name">Zuschauer ' + n++ + '</span> <span id="message">hallo ü</span> <span id="menu"><button>⋮</button></span>'; e.querySelector("button").onclick = () => e.append(" [Menü: Nutzer ausblenden]"); document.body.append(e); }, 300)</script>`],
  "/musik": ["text/html", `<meta charset=utf-8><title>Musik</title><audio src="/ton.wav" autoplay></audio><script>navigator.mediaSession.metadata = new MediaMetadata({ title: "Testlied ä", artist: "Testband", artwork: [{ src: "/bild.png", sizes: "512x512", type: "image/png" }] })</script>`],
  "/ton.wav": ["audio/wav", wav(300)], "/bild.png": ["image/png", picture],
  "/api/search": ["application/json", JSON.stringify([{ duration: 120, syncedLyrics: "[00:00.00] falsche Länge" }, { duration: 300.4, syncedLyrics: Array.from({ length: 100 }, (_, i) => `[0${i * 3 / 60 | 0}:${String(i * 3 % 60).padStart(2, "0")}.00] ${VERSE[i % VERSE.length]}`).join("\n") }])],
};

(async () => {
  http.createServer((q, r) => { served.push(q.url); const [type, body] = pages[q.url.split("?")[0]] ?? ["text/plain", ""]; if (!pages[q.url.split("?")[0]]) r.statusCode = 404; r.setHeader("content-type", type); r.end(body); }).listen(7702, "127.0.0.1");
  assert(!alive(), "s1xdeck läuft noch");
  if (shots) fs.mkdirSync(shots, { recursive: true });

  // ---- setup ----
  spawn(path.resolve(exe), [], { env });
  await until(() => there("Deutsch"), "Fenster mit der Sprache", 30000);
  ps("Shot 'setup'");
  click("Deutsch");
  await until(() => fetch("http://127.0.0.1:7619/").then(() => true, () => false), "installiert und gestartet", 60000);
  assert(fs.existsSync(installed) && links.every(l => fs.existsSync(l)) && entry(), "Programm, Startmenü, Desktop und Eintrag");
  assert.equal(config().Lang, "de");
  await until(() => windows().some(n => /s1xdeck/.test(n) && !/Taskleiste/.test(n)), "Fenster geht auf", 20000);
  await wait(2500);
  ps("Shot 'gestartet'");
  ok("Installiert mit einem Klick, startet auf Deutsch, liegt in Startmenü, Desktop und unter „Installierte Apps“");

  // ---- the parts that run everywhere ----
  for (const f of ["neu.js", "seiten.js"]) if (spawnSync(process.execPath, [path.join(__dirname, f), ip], { stdio: "inherit" }).status) process.exitCode = 1;
  let me = await connect("127.0.0.1");
  const own = me.hello.pages;

  // ---- right click in the taskbar ----
  const part = async (name, f) => { try { await f(); } catch (e) { process.exitCode = 1; console.error(name + ":", e); ps(`Shot 'fehler-${name}'`); } ps("[Windows.Forms.SendKeys]::SendWait('{ESC}{ESC}{ESC}')"); };
  await part("Menü", async () => {
    await until(() => there("s1xdeck Taskleiste"), "Anzeige in der Taskleiste");
    const right = (...rest) => ps(`for ($i = 0; $i -lt 4 -and !(Find 'Beenden'); $i++) { Click (Find 's1xdeck Taskleiste') $true }; ${rest.join("; ")}`); // Edge likes to push a window of its own in between
    right("Shot 'menue'", "Click (Find 'In der Taskleiste zeigen')", "Click (Find 'Lautstärke')", "Click (Find 'Mikro an oder stumm')", "Shot 'menue-taskleiste'");
    assert.match(config().Taskbar, /volume,mic$/, "zwei Haken in einem Zug");
    await wait(900);
    ps("[Windows.Forms.SendKeys]::SendWait('{ESC}{ESC}{ESC}')");
    right("Click (Find 'Stil')", "Click (Find 'Farbiges Feld')");
    await until(() => config().BarStyle?.Look === "color", "Stil");
    await wait(900);
    ps("Shot 'taskleiste'");
    const loud = me.state.levels.master;
    right("Click (Find 'PC-Ton aus')");
    await until(() => me.state.levels.master === 0, "Ton aus");
    right("Click (Find 'PC-Ton aus')");
    await until(() => Math.abs(me.state.levels.master - loud) <= 1, "Ton wieder an");
    right("Click (Find 'In eigenem Fenster')", "Shot 'menue-fenster'", "Click (Find 'Live')");
    await until(() => windows().some(n => n.startsWith("Live – s1xdeck")), "eigenes Fenster", 15000);
    await wait(1500);
    const wide = ps(`$a::RootElement.FindAll('Children', [Windows.Automation.Condition]::TrueCondition) | ? { $_.Current.Name -like 'Live*s1xdeck' } | % { [int]$_.Current.BoundingRectangle.Width }`);
    ps("Shot 'eigenes-fenster'");
    assert(+wide > 300 && +wide < 700, "schmales Fenster: " + wide);
    // It must not stay open when the user goes on elsewhere.
    right();
    assert(there("Beenden"), "Menü ist offen");
    ps("[W.M]::SetCursorPos(400, 300); [W.M]::mouse_event(2, 0, 0, 0, 0); [W.M]::mouse_event(4, 0, 0, 0, 0); Start-Sleep -m 500");
    assert(!there("Beenden"), "ein Klick daneben schließt das Menü");
    ok("Rechtsklick in der Taskleiste: Anzeigen, Stil, Ton und eigenes Fenster ohne das große Fenster");
  });

  // ---- a click in the taskbar, and the display on the screen ----
  await part("Anzeigen", async () => {
    const main = () => windows().filter(n => n === "s1xdeck").length, before = main();
    assert.equal(before, 1, "ein Hauptfenster");
    me.send({ t: "iam", main: true });
    me.send({ t: "look", taskbar: "phones,cpu,ram", bar: { look: "plain", size: 12, oneLine: false, color: "", icons: true }, screen: "cpu,ram,volume" });
    // It must never lie over the programs, also when there is hardly any room. Measured with the interface for screen readers, like s1xdeck does.
    const apart = async (width, height) => {
      ps(`Set-DisplayResolution -Width ${width} -Height ${height} -Force`);
      await wait(5000);
      const said = ps(`"Bildschirm $([Windows.Forms.Screen]::PrimaryScreen.Bounds.Width)"; $e = Find 's1xdeck Taskleiste'; if (!$e) { 'kein Platz'; return }; $d = $e.Current.BoundingRectangle; "breit $($d.Width)"
        $a = [Windows.Automation.AutomationElement]; $bar = $a::RootElement.FindFirst('Children', (New-Object Windows.Automation.PropertyCondition $a::ClassNameProperty, 'Shell_TrayWnd'))
        $bar.FindAll('Descendants', (New-Object Windows.Automation.PropertyCondition $a::ControlTypeProperty, ([Windows.Automation.ControlType]::Button))) | % { $b = $_.Current.BoundingRectangle; if ($b.Width -gt 0 -and $b.Left -lt $d.Right - 1 -and $b.Right -gt $d.Left + 1) { 'liegt auf ' + $_.Current.Name } }; Shot 'taskleiste-${width}'`).replace(/\s+/g, " ");
      console.log("Taskleiste:", said);
      assert(!said.includes("liegt auf"), "Anzeige in der Taskleiste: " + said);
      return said;
    };
    assert.match(await apart(1024, 768), /^Bildschirm 1024/);
    assert.match(await apart(1920, 1080), /breit \d\d/, "mit Platz ist sie da");
    const phone = await connect(ip);
    phone.send({ t: "iam", name: "Test-Handy" });
    await wait(1500);
    ps(`$r = (Find 's1xdeck Taskleiste').Current.BoundingRectangle; [W.M]::SetCursorPos($r.X + 14, $r.Y + $r.Height / 2); Start-Sleep -m 900; Shot 'taskleiste-namen'`);
    assert(there("s1xdeck Details: Verbundene Handys, Test-Handy"), "Name beim Drüberfahren: " + windows().filter(n => /s1xdeck/.test(n)));
    ps(`$r = (Find 's1xdeck Taskleiste').Current.BoundingRectangle; [W.M]::SetCursorPos($r.X + $r.Width - 14, $r.Y + $r.Height / 2); Start-Sleep -m 900; Shot 'taskleiste-ram'; [W.M]::mouse_event(2, 0, 0, 0, 0); [W.M]::mouse_event(4, 0, 0, 0, 0)`);
    await until(() => me.goto?.to === "pc", "RAM führt zur PC-Seite: " + JSON.stringify(me.goto));
    me.goto = null; spawn(installed, [], { env }); await until(() => me.goto?.to === "home", "vom Desktop geöffnet: Startbildschirm", 25000);
    await wait(2500);
    assert.equal(main(), before, "kein neues Fenster");
    ps("Shot 'taskleiste-klick'");
    assert(there("s1xdeck Anzeige"), "Anzeige auf dem Bildschirm");
    me.send({ t: "look", movescreen: true });
    await until(() => me.state.screen.moving, "verschiebbar");
    ps(`$r = (Find 's1xdeck Anzeige').Current.BoundingRectangle; $x = $r.X + $r.Width / 2; $y = $r.Y + $r.Height / 2; [W.M]::SetCursorPos($x, $y); Start-Sleep -m 200; [W.M]::mouse_event(2, 0, 0, 0, 0); 1..10 | % { [W.M]::SetCursorPos($x - 30 * $_, $y + 20 * $_); Start-Sleep -m 30 }; [W.M]::mouse_event(4, 0, 0, 0, 0); Start-Sleep -m 400; Shot 'anzeige'`);
    assert(config().ScreenAt, "gemerkt");
    click("s1xdeck Anzeige");
    await until(() => !me.state.screen.moving, "Klick beendet das Verschieben");
    me.send({ t: "look", screen: "" });
    await until(() => !there("s1xdeck Anzeige"), "Anzeige weg");
    phone.close();
    ok("Taskleiste: Namen beim Drüberfahren, ein Klick springt im offenen Fenster dorthin; Anzeige auf dem Bildschirm lässt sich ziehen");
  });

  await part("Tasten und Kabel", async () => {
    const press = (id, ...actions) => ({ id, x: 0, y: 0, w: 1, h: 1, label: "", icon: "", color: "", widget: "", actions });
    me.send({ t: "save", pages: [...own, { id: "X", name: "X", cols: 4, game: "", tiles: [press("med", { type: "medal", keys: "F8" })] }] });
    await wait(400);
    // Looks only now and then, like a program that polls the keyboard.
    const watch = spawn("powershell", ["-NoProfile", "-Command", `Add-Type -Name K -Namespace W -MemberDefinition '[DllImport("user32.dll")] public static extern short GetAsyncKeyState(int k);'; 'bereit'; for ($i = 0; $i -lt 100; $i++) { if ([W.K]::GetAsyncKeyState(0x77) -lt 0) { 'gedrueckt'; exit }; Start-Sleep -m 60 }`]);
    let said = "";
    watch.stdout.on("data", d => said += d);
    await until(() => /bereit/.test(said), "Beobachter", 20000);
    me.toasts = [];
    me.send({ t: "press", id: "med" });
    await until(() => /gedrueckt/.test(said), "F8 kommt an", 8000);
    await until(() => me.toasts.some(t => /Medal läuft gerade nicht/.test(t)), "Hinweis ohne Medal");
    me.send({ t: "windows" });
    await until(() => me.windows?.list.length, "offene Programme");
    console.log("  offen:", me.windows.list.map(w => w.id).join(", "));
    assert(me.windows.list.some(w => w.id === "msedge") && !me.windows.list.some(w => /Program Manager|Taskleiste/.test(w.name)));
    ok("Medal-Taste kommt auch bei Programmen an, die selten nachsehen; offene Programme zum Teilen gefunden");
    me.send({ t: "cable", on: true });
    await until(() => me.state.app.cable.on && !me.state.app.cable.busy, "adb geladen: " + JSON.stringify([me.state.app.cable, me.toasts]), 60000);
    await wait(5000);
    assert.deepEqual([me.state.app.cable.hint, me.state.app.cable.phones, spawnSync("tasklist").stdout.toString().includes("adb.exe")], ["", [], true]);
    me.send({ t: "cable", on: false });
    ok("Werkzeug für das Kabel von Google geladen und gestartet");
  });

  // ---- the running song, also in a real OBS ----
  const obsExe = "C:/Program Files/obs-studio/bin/64bit/obs64.exe", obsHome = path.join(process.env.APPDATA, "obs-studio");
  if (fs.existsSync(obsExe)) {
    fs.mkdirSync(path.join(obsHome, "plugin_config/obs-websocket"), { recursive: true });
    fs.writeFileSync(path.join(obsHome, "plugin_config/obs-websocket/config.json"), JSON.stringify({ alerts_enabled: false, auth_required: true, first_load: false, server_enabled: true, server_password: "nur-ein-test", server_port: 4455 }));
    for (const f of ["global.ini", "user.ini"]) fs.writeFileSync(path.join(obsHome, f), "[General]\nFirstRun=true\nEnableAutoUpdates=false\n");
    await part("Kamera", () => require("./kamera.js")());
    // With the made-up OBS and the made-up Twitch, each as a program of its own.
    for (const [test, ...args] of [["anzeige", shots], ["buehne", ip, shots], ["twitch", ip, shots], ["knoepfe", ip, shots], ["extras", ip, shots]])
      await part(test, async () => assert.equal(await new Promise(done => spawn(process.execPath, [path.join(__dirname, test + ".js"), ...args.filter(Boolean)], { stdio: "inherit", timeout: 150000 }).on("exit", done)), 0, test));
    spawn(obsExe, ["--multi", "--disable-shutdown-check", "--disable-updater"], { cwd: path.dirname(obsExe), stdio: "ignore" });
  }
  await part("Song", async () => {
    const b = await chromium.launch({ headless: false, args: ["--no-proxy-server", "--autoplay-policy=no-user-gesture-required"] }), p = await b.newPage({ viewport: null });
    try {
      await p.goto("http://127.0.0.1:7702/musik");
      await wait(4000);
      assert.equal(me.song.song, null, "ohne Erlaubnis zählt nur Spotify");
      me.send({ t: "songlook", anyPlayer: true });
      await until(() => me.song.song?.title === "Testlied ä" && me.song.song.picture && me.song.song.length > 0, "Lied erkannt: " + JSON.stringify(me.song), 15000);
      const s = me.song.song;
      assert.deepEqual([s.artist, s.on, Math.round(s.length)], ["Testband", true, 300]);
      assert(s.at > 2 && s.at < 40, "Zeit: " + s.at);
      const cover = await fetch(`http://127.0.0.1:7619/cover?t=${config().Token}`);
      assert(cover.ok && (await cover.arrayBuffer()).byteLength > 50, "Bild");
      const over = await b.newPage();
      await over.goto(`http://127.0.0.1:7619/song?t=${config().Token}`);
      await over.waitForSelector("text=Testlied ä");
      await until(() => over.evaluate(() => document.querySelector(".song img").naturalWidth > 0), "Bild im Overlay");
      if (shots) await over.screenshot({ path: path.join(shots, "song.png") });
      // A heart is made of two signs. A program like WhatsApp takes the first one for the emoji, so it has to come in one piece, and what was copied before must stay.
      const chat = await b.newPage();
      await chat.setContent('<div contenteditable style="font-size:40px;height:200px"></div>');
      await chat.evaluate(() => { window.seen = []; const d = document.querySelector("div"); d.focus(); d.addEventListener("input", () => seen.push(d.textContent)); });
      ps("Set-Clipboard 'vorher kopiert'; (New-Object -ComObject Shell.Application).MinimizeAll()");
      const front = async (page, state) => { const c = await page.context().newCDPSession(page), { windowId } = await c.send("Browser.getWindowForTarget"); await c.send("Browser.setWindowBounds", { windowId, bounds: { windowState: state } }); await wait(700); };
      await front(chat, "normal"); await front(chat, "fullscreen");
      ps("[W.M]::SetCursorPos(300, 100); [W.M]::mouse_event(2, 0, 0, 0, 0); [W.M]::mouse_event(4, 0, 0, 0, 0)"); // keys go to the window in front, so a real click
      await until(() => chat.evaluate(() => document.hasFocus()), "Testfenster vorne");
      const pages = structuredClone(config().Pages), heart = structuredClone(pages);
      heart[0].tiles.push({ id: "herz", x: 0, y: 50, w: 1, h: 1, label: "", icon: "", color: "", widget: "", actions: [{ type: "text", text: "❤️" }] }, { id: "lachen", x: 1, y: 50, w: 1, h: 1, label: "", icon: "", color: "", widget: "", actions: [{ type: "text", text: "😂" }] }, { id: "nacht", x: 2, y: 50, w: 1, h: 1, label: "", icon: "", color: "", widget: "", actions: [{ type: "pc", name: "dark" }] });
      me.send({ t: "save", pages: heart });
      for (const id of ["herz", "herz", "lachen", "herz"]) me.send({ t: "press", id }); // as fast as a finger can
      await wait(3500);
      const typed = await chat.evaluate(() => [document.querySelector("div").textContent, seen]);
      assert.equal(typed[0], "❤️❤️😂❤️", "ohne Lücken: " + JSON.stringify(typed));
      assert(!typed[1].some(s => /\u2764(?!\uFE0F)/.test(s)), "nie ein halbes Herz: " + JSON.stringify(typed[1]));
      assert.equal(ps("Get-Clipboard"), "vorher kopiert");
      await chat.close(); await p.bringToFront();
      ok("Emojis aus mehreren Zeichen kommen am Stück, die Zwischenablage bleibt");

      // Only the screens off: music pauses, sound off, any key brings it back.
      await until(() => me.song.song?.on, "Musik läuft");
      const loud = me.state.levels.master;
      me.send({ t: "press", id: "nacht" });
      await until(() => me.state.app.dark && me.state.levels.master === 0 && me.song.song?.on === false, "Bildschirm aus, Musik und Ton auch: " + JSON.stringify([me.state.app.dark, me.state.levels.master]), 15000);
      await wait(4000);
      assert(me.state.app.dark, "bleibt aus, solange niemand etwas drückt");
      ps("[W.M]::mouse_event(1, 3, 3, 0, 0)");
      await until(() => !me.state.app.dark && me.state.levels.master === loud, "wieder da", 15000);
      me.send({ t: "press", id: "nacht" }); await until(() => me.state.app.dark, "noch einmal"); await wait(2600);
      me.send({ t: "press", id: "nacht" }); await until(() => !me.state.app.dark && me.state.levels.master === loud, "auch mit dem Knopf wieder an", 15000);
      me.send({ t: "save", pages });
      await p.evaluate(() => document.querySelector("audio").play());
      await until(() => me.song.song?.on, "Musik läuft wieder");
      ok("Bildschirm aus: Musik pausiert, Ton stumm, eine Taste oder der Knopf holt alles zurück");

      // The words on top of the screen.
      me.send({ t: "lyrics", on: true, look: "plain" });
      await until(() => me.state.lyrics.on && me.state.lyrics.hint === "", "Songtext gefunden: " + JSON.stringify(me.state.lyrics), 15000);
      await until(() => there("s1xdeck Songtext"), "Songtext-Fenster");
      await p.bringToFront();
      // A full screen like a game, so the pictures show how it looks there.
      const cdp = await p.context().newCDPSession(p), { windowId } = await cdp.send("Browser.getWindowForTarget"), size = windowState => cdp.send("Browser.setWindowBounds", { windowId, bounds: { windowState } });
      ps("(New-Object -ComObject Shell.Application).MinimizeAll()"); await wait(800); await p.bringToFront(); await size("normal");
      await size("fullscreen");
      await p.evaluate(() => { const d = document.createElement("div"); d.style.cssText = "position:fixed;inset:0;background:url(http://127.0.0.1:7619/night.svg) center bottom/cover,linear-gradient(#0a0f2c,#33184a 60%,#6b2347)"; document.body.append(d); });
      await wait(6000); // the hint of the browser how to leave the full screen
      ps("Shot 'songtext'");
      me.send({ t: "lyrics", look: "xmas", font: "Segoe Print", rows: 3 });
      await until(() => me.state.lyrics.look === "xmas" && me.state.lyrics.font === "Segoe Print" && me.state.lyrics.rows === 3, "Weihnachts-Stil");
      await wait(400);
      ps("Shot 'songtext-weihnachten'");
      me.send({ t: "lyrics", look: "karaoke", font: "Arial Black", rows: 2 });
      await wait(700);
      ps("Shot 'songtext-karaoke'");
      me.send({ t: "lyrics", look: "outline", font: "", spread: true });
      await wait(2500);
      const spot = ps("Shot 'songtext-woerter'; $r = (Find 's1xdeck Songtext').Current.BoundingRectangle; $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; \"$($r.Left) $($r.Top) $($b.Width - $r.Right) $($b.Height - $r.Bottom)\"").split(" ").map(Number);
      console.log("Wörter, Abstand links, oben, rechts, unten:", spot.join(" "));
      assert(spot.length === 4 && spot.every(n => n > -40) && spot[1] < 600, "Wörter fangen oben an und bleiben auf dem Bildschirm: " + spot);
      await size("normal");
      me.send({ t: "lyrics", spread: false });
      me.send({ t: "lyrics", move: true, look: "dark" });
      await until(() => me.state.lyrics.moving, "verschiebbar");
      ps(`$r = (Find 's1xdeck Songtext').Current.BoundingRectangle; $x = $r.X + $r.Width / 2; $y = $r.Y + $r.Height / 2; [W.M]::SetCursorPos($x, $y); Start-Sleep -m 200; [W.M]::mouse_event(2, 0, 0, 0, 0); 1..10 | % { [W.M]::SetCursorPos($x + 6, $y - 25 * $_); Start-Sleep -m 30 }; Start-Sleep -m 3400 <# the next line comes meanwhile, with another width #>; Shot 'songtext-verschieben'; [W.M]::mouse_event(4, 0, 0, 0, 0); Start-Sleep -m 400`);
      assert(config().Lyrics.Y != null, "Platz gemerkt");
      assert(there("s1xdeck Raster"), "Raster beim Verschieben");
      const middle = +ps("Add-Type -A System.Windows.Forms; [Windows.Forms.Screen]::PrimaryScreen.Bounds.Width / 2");
      assert(Math.abs(config().Lyrics.X - middle) <= 1, `rastet in der Mitte ein: ${config().Lyrics.X} statt ${middle}`);
      me.send({ t: "lyrics", move: false });
      await until(() => !me.state.lyrics.moving && !there("s1xdeck Raster"), "fest, Raster weg");
      // In the stream stands the very picture of the screen: the same size to the pixel, also when it changes, and on when the screen shows none.
      const ly = await b.newPage(), stood = () => ly.evaluate(() => { const i = document.querySelector("img"); return i ? [i.naturalWidth, i.naturalHeight, i.className, i.style.left, i.src.length] : null; });
      await ly.goto("http://127.0.0.1:7619/lyrics"); await until(stood, "Songtext im Stream");
      await until(async () => { const r = ps(`$r = (Find 's1xdeck Songtext').Current.BoundingRectangle; "$($r.Width) $($r.Height)"`).split(" ").map(Number), s = await stood(); return s && s[0] === r[0] && s[1] === r[1]; }, "genau so groß wie auf dem Bildschirm", 30000);
      if (shots) { await ly.screenshot({ path: path.join(shots, "songtext-stream.png"), omitBackground: true }); ps("Shot 'songtext-vergleich'"); }
      me.send({ t: "lyrics", look: "karaoke" }); const seen = new Set(); await until(async () => seen.add((await stood())?.[4]).size > 8, "Karaoke läuft auch im Stream", 15000);
      me.send({ t: "lyrics", look: "xmas", spread: true }); await until(async () => /%$/.test((await stood())?.[3] ?? ""), "einzelne Wörter an ihrem Platz", 15000); if (shots) await ly.screenshot({ path: path.join(shots, "songtext-stream-woerter.png") });
      me.send({ t: "lyrics", look: "plain", spread: false, only: true }); await until(() => !there("s1xdeck Songtext"), "nicht mehr auf dem Bildschirm"); const [, , , , was] = await stood(); await until(async () => { const s = await stood(); return s && s[4] !== was; }, "läuft im Stream weiter", 15000);
      me.send({ t: "lyrics", only: false }); await until(() => there("s1xdeck Songtext"), "wieder auf dem Bildschirm", 9000); await ly.close(); ok("Songtext im Stream: dasselbe Bild wie auf dem Bildschirm, auch Karaoke und einzelne Wörter, auf Wunsch nur im Stream");
      me.send({ t: "lyrics", on: false });
      await until(() => !there("s1xdeck Songtext"), "Songtext aus");
      ok("Songtext über dem Bildschirm: gefunden mit passender Länge, läuft mit, lässt sich verschieben");
      if (fs.existsSync(obsExe)) {
        await until(() => me.state.obs.connected, "OBS verbunden", 60000);
        const obs = await require("./obs.js")();
        me.toasts = [];
        for (const t of ["songoverlay", "overlay", "songoverlay"]) { me.send({ t }); await wait(1500); } // twice must not make two
        assert.deepEqual(me.toasts, []);
        const { currentProgramSceneName: sceneName } = await obs("GetSceneList"), { sceneItems } = await obs("GetSceneItemList", { sceneName }), { baseWidth, baseHeight } = await obs("GetVideoSettings");
        assert.deepEqual(sceneItems.map(i => i.sourceName).sort(), ["s1xdeck Chat", "s1xdeck Song"]);
        for (const { sourceName, sceneItemTransform: at } of sceneItems)
          assert(at.positionX >= 0 && at.positionY >= 0 && at.positionX + at.width <= baseWidth && at.positionY + at.height <= baseHeight, sourceName + " ragt heraus: " + JSON.stringify(at));
        await wait(4000);
        const { imageData } = await obs("GetSourceScreenshot", { sourceName: "s1xdeck Song", imageFormat: "png" });
        if (shots) for (const [name, data] of [["obs-song", imageData], ["obs-szene", (await obs("GetSourceScreenshot", { sourceName: sceneName, imageFormat: "png" })).imageData]]) fs.writeFileSync(path.join(shots, name + ".png"), data.split(",")[1], "base64");
        // OBS first, s1xdeck later: the overlay must come by itself.
        const picture = async () => (await obs("GetSourceScreenshot", { sourceName: "s1xdeck Song", imageFormat: "png" })).imageData.length, full = await picture();
        me.send({ t: "quit" });
        await until(() => !alive(), "beendet");
        await obs("PressInputPropertiesButton", { inputName: "s1xdeck Song", propertyName: "refreshnocache" });
        await wait(3000);
        const without = await picture();
        assert(without < full / 2, `ohne s1xdeck leer: ${without} statt ${full}`);
        spawn(installed, ["--tray"], { env: { ...env, S1XDECK_CAMERAS: `Rot=${RED}|Blau=${BLUE}` } });
        await until(() => fetch("http://127.0.0.1:7619/").then(() => true, () => false), "neu gestartet", 30000);
        me = await connect("127.0.0.1");
        await until(async () => await picture() > full / 2, "Overlay kommt von selbst wieder", 20000);
        // One of the overlays for the stream, with words the real browser of OBS has to draw.
        me.send({ t: "stage", do: "add", kind: "goal", look: { what: "own", title: "Mein Ziel" } }); await until(() => me.stageadded, "Ziel angelegt");
        me.send({ t: "stage", do: "value", id: me.stageadded.id, value: 60 }); me.send({ t: "stage", do: "obs", id: me.stageadded.id }); await wait(4000);
        const drawn = (await obs("GetSourceScreenshot", { sourceName: "s1xdeck " + me.stage.list.find(o => o.id === me.stageadded.id).look.name, imageFormat: "png" })).imageData;
        assert(drawn.length > 8000, "Ziel im echten OBS: " + drawn.length);
        if (shots) fs.writeFileSync(path.join(shots, "obs-ziel.png"), drawn.split(",")[1], "base64");
        me.send({ t: "stage", do: "delete", id: me.stageadded.id });
        ok("Echtes OBS: beide Overlays mit einem Klick in der Szene, einmal und ganz im Bild. OBS darf auch zuerst starten");
      } else console.log("-- OBS nicht geprüft, hier ist keins");
      const mine = (id, mode) => ({ id, x: 0, y: 0, w: 1, h: 1, label: "", icon: "", color: "", widget: "", actions: [{ type: "music", mode }] });
      me.send({ t: "save", pages: [...own, { id: "M", name: "M", cols: 4, game: "", tiles: [mine("stop", "pause")] }] });
      await wait(400);
      me.send({ t: "press", id: "stop" });
      await until(() => me.song.song?.on === false, "Knopf pausiert die Musik");
      assert(await p.evaluate(() => document.querySelector("audio").paused));
      me.send({ t: "press", id: "stop" });
      await wait(1000);
      assert(await p.evaluate(() => document.querySelector("audio").paused), "noch einmal startet nichts");
      await until(() => me.song.song?.on === false, "Pause");
      ok("Laufendes Lied aus Windows gelesen: Name, Künstler, Zeit, Bild und Pause");
    } finally { me.send({ t: "songlook", anyPlayer: false }); await b.close(); }
  });

  // ---- two cameras in Discord and on stream, with the real OBS and its virtual camera, seen by another program ----
  await part("Discord-Kamera", async () => {
    if (!fs.existsSync(obsExe)) return console.log("-- Discord-Kamera nicht geprüft, hier ist kein OBS");
    const obs = await require("./obs.js")(), pick = (type, name, mode) => me.send({ t: "pick", type, name, mode });
    me.toasts = []; pick("dcamdev", RED);
    await until(() => me.toasts.length, "eingerichtet", 60000);
    assert(me.toasts[0].includes("Wähl jetzt in Discord einmal"), me.toasts.join(" | "));
    const b = await chromium.launch({ headless: false, args: ["--no-proxy-server", "--use-fake-ui-for-media-stream"] }), p = await b.newPage();
    try {
      await p.goto("http://127.0.0.1:7619/");
      console.log("Kameras in Windows:", await p.evaluate(async () => {
        const all = async () => (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput");
        (await navigator.mediaDevices.getUserMedia({ video: true })).getTracks().forEach(t => t.stop());
        const cam = (await all()).find(d => d.label.startsWith("OBS Virtual Camera"));
        window.video = Object.assign(document.createElement("video"), { muted: true, srcObject: await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: cam.deviceId } } }) });
        await video.play();
        return (await all()).map(d => d.label).join(", ");
      }));
      const seen = () => p.evaluate(() => { const c = new OffscreenCanvas(9, 9).getContext("2d"); c.drawImage(video, 0, 0, 9, 9); const [r, g, b] = c.getImageData(4, 4, 1, 1).data; return r > 180 && b < 90 ? "rot" : b > 180 && r < 90 ? "blau" : [r, g, b].join(); });
      const shows = async (color, what) => { let last; await until(async () => (last = await seen()) === color, what, 15000).catch(e => { throw new Error(`${e.message}: ${last}`); }); };
      await shows("rot", "erste Kamera kommt an");
      await wait(1000); me.toasts = []; pick("dcamdev", "next"); const start = Date.now(); await shows("blau", "Taste gedrückt, andere Kamera"); console.log(`Gewechselt nach ${Date.now() - start} ms`); assert.deepEqual(me.toasts, [], "nur beim ersten Mal eingerichtet");
      pick("dcamdev", "next"); await shows("rot", "und zurück");
      // The stream is something else: full screen there, and Discord keeps its picture.
      const { currentProgramSceneName: scene } = await obs("GetSceneList"), corner = async () => { const { imageData } = await obs("GetSourceScreenshot", { sourceName: scene, imageFormat: "png", imageWidth: 64, imageHeight: 36 }); return p.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); const c = new OffscreenCanvas(64, 36).getContext("2d"); c.drawImage(i, 0, 0); const at = (x, y) => { const [r, , b, a] = c.getImageData(x, y, 1, 1).data; return !a || r + b < 60 ? "-" : r > b ? "rot" : "blau"; }; return [at(2, 18), at(60, 30)]; }, imageData); };
      const is = async (want, what) => { let last; await until(async () => String(last = await corner()) === want, what, 15000).catch(e => { throw new Error(`${e.message}: ${last}`); }); };
      pick("view", BLUE, "full"); await is("blau,blau", "Fullcam"); assert.equal(await seen(), "rot");
      pick("cam", RED); await is("rot,rot", "andere Kamera, auch groß");
      pick("view", "now", "off"); await is("-,-", "Kamera aus"); assert.deepEqual(me.toasts, []);
      ok("Zwei Kameras, echtes OBS: ein anderes Programm sieht in der virtuellen Kamera den Wechsel, der Stream wechselt unabhängig davon, Fullcam füllt das Bild");
    } finally { await b.close(); }
  });

  // ---- the chat window ----
  await part("Chat", async () => {
    me.send({ t: "chat", twitch: "", youtube: "@kanal", tiktok: "", on: true });
    // It waits beside the screen until Edge is ready.
    const seen = () => ps(`$e = Find 'Fertig'; if ($e -and $e.Current.BoundingRectangle.X -lt [Windows.Forms.SystemInformation]::VirtualScreen.Right) { 'da' }`) === "da";
    await until(seen, "Fenster zum Anmelden", 40000);
    await wait(1000);
    ps("Shot 'anmelden'");
    click("Fertig");
    await until(() => /Zuschauer 5/.test(me.all), "Nachrichten von YouTube", 40000);
    const one = JSON.parse(me.all.match(/\{[^{}]*"name":"Zuschauer 2"[^{}]*\}/)[0]);
    assert.deepEqual([one.platform, one.mark, one.parts], ["youtube", "m2", ["hallo ü"]]);
    me.send({ t: "person", id: one.id });
    await until(() => there("Zuschauer 2 bei YouTube: such dir im Menü aus, was passieren soll. Danach „Fertig“."), "Fenster mit dem Menü der Person", 15000);
    await wait(800);
    ps("Shot 'person'");
    click("Fertig");
    await until(() => !seen(), "Fenster geht wieder weg");
    me.send({ t: "chat", twitch: "", youtube: "", tiktok: "", on: false });
    ok("YouTube (nachgebaut): anmelden, mitlesen und das Menü einer Person öffnen");
  });

  // ---- removing it ----
  me.send({ t: "save", pages: own });
  await wait(800);
  spawnSync(installed, ["--uninstall", "--quiet"]);
  await until(() => !alive() && !fs.existsSync(installed), "Programm ist weg", 20000);
  assert(!links.some(l => fs.existsSync(l)) && !entry(), "Startmenü, Desktop und Eintrag sind weg");
  assert(!fs.existsSync(path.join(data, "adb")), "adb ist weg");
  assert(fs.existsSync(path.join(data, "config.json")), "die Knöpfe bleiben, wenn man will");
  ok("Deinstalliert: nichts bleibt übrig außer den eigenen Knöpfen");
  process.exit();
})().catch(e => { console.error(e); try { ps("Shot 'fehler'"); } catch { } process.exit(1); });
