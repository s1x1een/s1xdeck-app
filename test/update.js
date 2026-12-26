// From an old version to the next one: old pages are kept, the update window, replacing the exe, switching on OBS, quitting.
// Usage: node test/update.js <lan-ip> <s1xdeck.exe> [screenshot-folder]. Starts s1xdeck itself, so none may be running; close OBS on Windows.
// Works on a copy of the exe, and gives back the user's settings of s1xdeck and OBS at the end.
const { chromium, devices } = require("playwright"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), crypto = require("crypto"), assert = require("assert"), { spawn, execSync } = require("child_process");
const { data, config, wait, ok, until, alive, connect } = require("./env.js"), [, , ip, source, shots] = process.argv;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "s1xdeck-update-")), exe = path.join(dir, "s1xdeck.exe"), size = f => fs.existsSync(f) ? fs.statSync(f).size : 0; // gone for a moment while it is replaced
const obs = path.join(data, "../obs-studio/plugin_config/obs-websocket/config.json"), file = path.join(data, "config.json");
const mine = new Map([file, file + ".vorher", obs].map(f => [f, fs.existsSync(f) ? fs.readFileSync(f) : null]));
const giveBack = () => { for (const [f, was] of mine) if (was) fs.writeFileSync(f, was); else fs.rmSync(f, { force: true }); };
const picture = name => execSync(process.platform === "win32" ? `powershell -NoProfile -Command "Add-Type -A System.Windows.Forms, System.Drawing; $r = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $b = New-Object Drawing.Bitmap $r.Width, $r.Height; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0, 0, 0, 0, $b.Size); $b.Save('${path.resolve(shots, name + ".png")}')"` : `import -window root "${shots}/${name}.png"`);
const runs = () => fetch("http://127.0.0.1:7619/").then(() => true, () => false);
const start = async (...args) => {
  const env = { ...process.env, S1XDECK_SITE: "http://127.0.0.1:7701" };
  process.platform === "win32" ? spawn(exe, ["--tray", ...args], { env }) : spawn(process.env.S1XDECK_WINE ?? "wine", [exe, "--tray", ...args], { env, stdio: "ignore" });
  await until(runs, "s1xdeck startet", 30000);
};
// The window on the PC. Clicks a button in it by its place from the left, and says whether the window is there.
const popup = click => {
  if (process.platform === "win32") return execSync("powershell -NoProfile -Command -", { input: `Add-Type -A UIAutomationClient, UIAutomationTypes; $a = [Windows.Automation.AutomationElement]; $find = { param($from, $scope, $name) $from.FindFirst($scope, (New-Object Windows.Automation.PropertyCondition $a::NameProperty, $name)) }
    $w = & $find $a::RootElement Children 's1xdeck Update'; if ($w) { 'da'; ${click ? `(& $find $w Descendants '${click}').GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()` : ""} }\n` }).toString().includes("da");
  const id = execSync('xdotool search --onlyvisible --name "^s1xdeck Update$" || true').toString().trim();
  if (id && click) execSync(`xdotool mousemove --window ${id} ${click === "Später" ? 306 : 114} 184 click 1`);
  return !!id;
};
const quit = async () => { const c = await connect("127.0.0.1"); c.send({ t: "quit" }); await until(async () => !await alive(), "s1xdeck beendet sich"); await wait(1500); };

(async () => {
  assert(!await runs(), "s1xdeck läuft noch. Beende es für diesen Test.");
  const next = Buffer.concat([fs.readFileSync(source), Buffer.from("neu")]); // the same program, but recognizable
  let release = null;
  const served = [];
  http.createServer((q, r) => {
    served.push(q.url);
    if (q.url === "/version.json") { r.writeHead(release ? 200 : 404); r.end(JSON.stringify(release)); }
    else r.end(next);
  }).listen(7701, "127.0.0.1");
  const publish = (version, sha256) => release = { version, sha256, news: { de: ["Neue Knöpfe", "Schneller"], en: ["New buttons", "Faster"] } };
  fs.copyFileSync(source, exe);
  fs.chmodSync(exe, 0o755);

  // ---- settings of version 1.0 ----
  const token = "a".repeat(32), old = JSON.parse(fs.readFileSync(path.join(__dirname, "pages.json")));
  const of = name => old.find(p => p.name === name);
  of("Musik").tiles[0].label = "Meins";
  of("Emojis").tiles[0].label = "Auch meins";
  old.push({ id: "discord", name: "Discord", cols: 3, game: "", tiles: [] }, { id: "start-alt", name: "Start (alt)", cols: 3, game: "", tiles: [] }); // what 1.2 and 1.3.0 had
  old.push({ id: "eigene", name: "Eigene", cols: 3, game: "", tiles: [] });
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ Token: token, Admin: false, Device: null, Pages: old }));
  const theirs = mine.get(obs) && JSON.parse(mine.get(obs).toString().replace(/^\uFEFF/, ""));
  if (theirs) fs.writeFileSync(obs, JSON.stringify({ ...theirs, server_enabled: false }));
  await start();
  const pages = config().Pages, names = pages.map(p => p.name);
  assert.equal(config().Token, token, "Handys bleiben gekoppelt");
  assert.equal(names[0], "Start");
  assert(fs.existsSync(path.join(data, "deck-vorher.s1xdeck")), "das alte Deck lässt sich zurückholen");
  assert(!names.includes("Stream"), "die unveränderte alte Seite macht Platz");
  assert.deepEqual(names.slice(0, 6), ["Start", "Live", "Live-Chat", "Discord", "Mischpult", "PC"]);
  assert.equal(pages.find(p => p.name === "Musik").tiles[0].label, "Meins", "die geänderte bleibt hinter den neuen: " + names);
  assert.equal(pages.filter(p => p.name === "Emojis").length, 1);
  assert.equal(pages.find(p => p.name === "Emojis").tiles[0].label, "Auch meins");
  assert.equal(names.at(-1), "Eigene");
  assert(!names.some(n => n.includes("alt")) && names.filter(n => n === "Discord").length === 1, "nichts doppelt: " + names);
  assert.deepEqual(JSON.parse(fs.readFileSync(file + ".vorher")).Pages, old);
  ok("Aus 1.0 übernommen: neue Seiten zuerst, geänderte und eigene bleiben, Sicherung liegt daneben");

  let me = await connect("127.0.0.1");
  assert.equal(me.state.update, null);
  if (theirs) {
    await until(() => me.state.obs.setup, "OBS-Fernsteuerung ist aus");
    me.send({ t: "obs" });
    await until(() => /Starte OBS wieder|läuft gerade nicht/.test(me.state.obs.hint) || me.state.obs.connected, "Fernsteuerung eingeschaltet");
    assert.deepEqual(JSON.parse(fs.readFileSync(obs)), { ...theirs, server_enabled: true });
    ok("OBS-Fernsteuerung eingeschaltet, sonst nichts an OBS geändert");
  } else console.log("-- OBS nicht geprüft, hier ist keins eingerichtet");
  const phone = await connect(ip);
  phone.send({ t: "quit" });
  await wait(1000);
  assert(await runs(), "ein Handy kann s1xdeck nicht beenden");
  await quit();
  assert.equal(JSON.stringify(config().Pages), JSON.stringify(pages));
  ok("Beenden geht am PC, nicht am Handy");

  // ---- update ----
  publish("1.0.0", "0".repeat(64)); // older than this one
  await start();
  assert.equal(JSON.stringify(config().Pages), JSON.stringify(pages), "zweiter Start ändert die Seiten nicht mehr");
  me = await connect("127.0.0.1");
  await until(() => served.length > 1, "Suche");
  await wait(2500);
  assert.equal(me.state.update, null, "eine ältere Version ist kein Update");
  const b = await chromium.launch({ args: ["--no-proxy-server"] });
  const page = async () => {
    const p = await (await b.newContext({ ...devices["Pixel 7"], locale: "de-DE" })).newPage();
    p.setDefaultTimeout(9000);
    await p.goto(`http://${ip}:7619/?t=${token}`);
    await p.waitForSelector(".tile");
    return p;
  };
  const [hand, second] = [await page(), await page()];
  me.send({ t: "look", lang: "de" });
  await wait(1500);
  assert.equal(await hand.locator("#note[open]").count(), 0);
  assert(!popup(), "am PC ist noch kein Fenster");

  publish("9.9.9", "0".repeat(64)); // does not match the file. s1xdeck is running the whole time
  await second.waitForSelector("#note[open]");
  await until(popup, "Fenster am PC", 9000);
  await hand.waitForSelector("#note[open]");
  assert.match(await hand.textContent("#note"), /Version 9\.9\.9.*Neue Knöpfe/s);
  if (shots) await hand.screenshot({ path: shots + "/handy-update.png" });
  await hand.click("#notelater");
  await wait(2500);
  assert.equal(await hand.locator("#note[open]").count(), 0, "Später heißt später");
  assert.equal(await second.locator("#note[open]").count(), 1, "aber nur an diesem Handy");
  if (shots) await picture("pc-update");
  const log = path.join(data, "log.txt"), broken = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8") : "").split("unvollständig angekommen").length, was = broken();
  popup("Jetzt installieren");
  await until(() => broken() > was, "kaputte Datei bemerkt", 15000);
  assert.equal(size(exe), size(source), "eine kaputte Datei wird nicht eingebaut");
  await wait(1500);
  if (shots) await picture("pc-update-kaputt");
  popup("Später");
  await until(() => !popup(), "Später gilt auch am PC", 5000);
  await wait(3000);
  assert(!popup(), "und bleibt zu");
  ok("Neue Version: Fenster geht im laufenden Betrieb an beiden Handys und am PC auf, „Später“ gilt, eine kaputte Datei wird abgelehnt");

  await second.close();
  await quit();
  publish("9.9.9", crypto.createHash("sha256").update(next).digest("hex"));
  await start();
  await hand.reload();
  await hand.evaluate(() => { for (const k in put) delete put[k]; localStorage.clear(); });
  await hand.click("#notego");
  await until(() => size(exe) === next.length, "neue Datei liegt da", 20000);
  await until(async () => !(await runs()), "die alte Version hört auf", 30000);
  await until(runs, "startet neu", 90000); // Windows looks through a new file first
  const again = await connect("127.0.0.1");
  await hand.waitForFunction(() => ws.readyState === 1 && document.querySelector(".tile"));
  await until(() => !fs.existsSync(exe + ".neu"), "aufgeräumt");
  assert.equal(JSON.stringify(config().Pages), JSON.stringify(pages));
  again.close();
  ok("Update vom Handy aus: geladen, geprüft, ausgetauscht, neu gestartet, das Handy ist wieder verbunden, alle Knöpfe da");
  await b.close();
  await quit();
})().then(() => 0, e => (console.error(e), 1)).then(async code => {
  if (await alive()) await quit().catch(() => { });
  giveBack();
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(code);
});
