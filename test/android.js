// The Android app on an emulator or phone (adb), against two PCs that are only made up here: one in the network, one on the cable.
// Usage: node test/android.js <s1xdeck.apk> [screenshot-folder]. Removes an installed s1xdeck app before. For an emulator, where 10.0.2.2 is this computer.
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads"), { execFileSync } = require("child_process"), http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto"), assert = require("assert");
const { WebSocketServer } = (() => { const { wsServer } = require(path.join(path.dirname(require.resolve("playwright-core/package.json", { paths: [require.resolve("playwright")] })), "lib/utilsBundle.js")); return { WebSocketServer: wsServer }; })();
const [, , apk, shots] = process.argv, web = path.join(__dirname, "../pc/web"), sample = require("./state.json"), wait = ms => new Promise(r => setTimeout(r, ms)), ok = t => console.log("ok", t);
// An emulator on a small machine drops out for a moment now and then. That says nothing about the app, so ask again.
const adb = (...a) => { for (let i = 0; ; i++) try { return execFileSync("adb", a, { maxBuffer: 5e7, stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { if (i > 5 || !/offline|closed|no devices/.test(String(e.stderr))) throw e; execFileSync("sleep", ["4"]); execFileSync("adb", ["wait-for-device"], { timeout: 60000 }); } }, sh = c => adb("shell", c).toString();
const until = async (f, what, ms = 60000) => { for (const end = Date.now() + ms; Date.now() < end;) { try { if (await f()) return; } catch (e) { if (e instanceof assert.AssertionError) throw e; } await wait(300); } throw new Error("Zeit um: " + what); };

/** A made-up PC with a thread of its own: this one stands still while adb works, and a phone notices when its PC goes silent. */
const pc = (...how) => {
  const me = { phones: { size: 0 }, seen: [], said: [] };
  new Worker(__filename, { workerData: how }).on("message", ([what, v]) => what === "phones" ? me.phones.size = v : me[what].push(v)).on("error", e => { throw e; });
  return me;
};
/** As much of s1xdeck.exe as a phone needs. */
function serve(name, port, host, code) {
  const me = { token: crypto.randomBytes(16).toString("hex"), phones: new Set() }, count = () => parentPort.postMessage(["phones", me.phones.size]);
  const files = { "/": "index.html", "/overlay": "overlay.html" }, types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
  const server = http.createServer((q, r) => {
    const u = new URL(q.url, "http://x"), f = path.join(web, files[u.pathname] ?? path.basename(u.pathname));
    parentPort.postMessage(["seen", q.url]);
    if (u.pathname === "/proof") return r.end("s1xdeck!" + crypto.createHmac("sha256", me.token).update("s1xdeck?" + u.searchParams.get("n")).digest("hex"));
    if (u.pathname === "/pair") { let body = ""; q.on("data", d => body += d).on("end", () => { const good = JSON.parse(body).code === code; r.statusCode = good ? 200 : 401; r.end(good ? JSON.stringify({ token: me.token }) : ""); }); return; }
    if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
    r.setHeader("content-type", types[path.extname(f)] ?? "application/octet-stream");
    r.end(fs.readFileSync(f));
  }).listen(port, host);
  new WebSocketServer({ server, path: "/ws" }).on("connection", (c, q) => {
    if (!q.url.includes(me.token)) return c.close(4401);
    me.phones.add(c); count();
    const say = m => c.readyState === 1 && c.send(JSON.stringify(m));
    say({ t: "hello", local: false, pages: JSON.parse(fs.readFileSync(path.join(web, "default.json"))) }); say(sample.chat); say(sample.song);
    const tell = () => say({ ...sample.state, app: { ...sample.state.app, name, phones: 1 }, notice: { title: "Verbunden mit " + name, text: "CPU 34 %", parts: [{ kind: "phones", name: "Handys", value: "2", more: "2", load: null, alert: false }, { kind: "cpu", name: "CPU", value: "92°", more: "34 % · 92°", load: 34, alert: true }, { kind: "gpu", name: "GPU", value: "48°", more: "71 % · 48°", load: 71, alert: false }, { kind: "ram", name: "RAM", value: "57 %", more: "57 %", load: 57, alert: false }, { kind: "volume", name: "Ton", value: "62", more: "62 %", load: null, alert: false }, { kind: "song", name: "Song", value: "", more: "Die Beispielband – Nachtfahrt", load: null, alert: false }] } });
    tell(); const t = setInterval(tell, 2000);
    c.on("message", d => parentPort.postMessage(["said", JSON.parse(d)])); c.on("close", () => { clearInterval(t); me.phones.delete(c); count(); });
  });
}

/** What is on the screen: [text, x, y]. */
const screen = () => [...sh("uiautomator dump /data/local/tmp/ui.xml >/dev/null 2>&1; cat /data/local/tmp/ui.xml").matchAll(/<node [^>]*?text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)].map(m => [m[1] || m[2], (+m[3] + +m[5]) / 2, (+m[4] + +m[6]) / 2]).filter(n => n[0]);
const at = text => screen().find(n => text instanceof RegExp ? text.test(n[0]) : n[0].toLowerCase() === text.toLowerCase()); // some Androids write the buttons of a dialog in capitals
const shows = (text, ms) => until(() => at(text), "zu sehen: " + text, ms);
/** Where it is. A second look may come up empty, so there is only one. */
const find = async text => { let n; await until(() => n = at(text), "zu sehen: " + text); return n; };
const tap = async text => { const [, x, y] = await find(text); sh(`input tap ${x} ${y}`); };
// This emulator paints about one picture a second and loses a tap now and then.
const leads = async (text, to) => { for (let i = 0; ; i++) { await tap(text); try { return await shows(to, 12000); } catch (e) { if (i > 3) throw e; } } };
const hold = async text => { const [, x, y] = await find(text); sh(`input swipe ${x} ${y} ${x} ${y} 900`); };
const shot = name => { if (shots) try { fs.writeFileSync(path.join(shots, name + ".png"), adb("exec-out", "screencap", "-p")); } catch (e) { console.log("  kein Bild:", name, e.message.split("\n")[1]); execFileSync("adb", ["wait-for-device"], { timeout: 60000 }); } }; // emulators drop out now and then
const start = () => sh("am start -n de.s1x.deck/.MainActivity"), stop = () => sh("am force-stop de.s1x.deck");

if (!isMainThread) serve(...workerData); else (async () => {
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const desk = pc("SCHREIBTISCH", 7619, "0.0.0.0", "123456"), couch = pc("LAPTOP", 7620, "127.0.0.1", "654321");
  try { adb("uninstall", "de.s1x.deck"); } catch { }
  adb("install", "-r", apk);
  for (const p of ["POST_NOTIFICATIONS", "CAMERA"]) sh(`pm grant de.s1x.deck android.permission.${p}`);

  sh("settings put secure immersive_mode_confirmations confirmed"); // else Android first explains full screen
  adb("logcat", "-c");
  const page = () => adb("logcat", "-d", "-s", "chromium:*", "cr_*:*").toString().split("\n").filter(l => /CONSOLE|Uncaught|SyntaxError/.test(l));

  // ---- the QR code, seen by the camera of the phone ----
  sh(`am start -a android.intent.action.VIEW -d 'https://s1xdeck.pages.dev/c#10.0.2.2:7619/123456' de.s1x.deck`);
  await until(() => desk.phones.size === 1, "QR-Code verbindet", 120000);
  await until(() => desk.said.some(m => m.t === "iam" && m.name.length > 2), "Name vom Handy");
  await until(() => at("Medal-Clip"), "Kacheln erscheinen", 90000);
  await wait(5000); // the pictures of the winter come after the tiles
  shot("app-deck");
  console.log("  Browser-Teil:", /versionName=(\S+)/.exec(sh("dumpsys package com.android.webview") + sh("dumpsys package com.android.chrome"))?.[1], page().join("\n") || "keine Fehler");
  await until(() => screen().filter(n => /^(Live gehen|Medal-Clip|Weiter|Mikro überall)$/.test(n[0])).length === 4, "Kacheln sind zu sehen", 60000);
  assert(!page().some(l => /Uncaught/.test(l)), "Fehler auf der Seite");
  console.log("  heißt:", desk.said.find(m => m.t === "iam").name);
  ok("QR-Code öffnet die App und verbindet ohne Tippen");

  // ---- the notification: symbols in a row, unfolded a list with bars ----
  await wait(12000); // Android may hold back the notification of a service for ten seconds
  sh("cmd statusbar expand-notifications");
  await until(() => at("71 % · 48°") || at("92°"), "Benachrichtigung", 30000);
  if (!at("71 % · 48°")) await tap("Expand");
  await shows("71 % · 48°");
  await shows("Die Beispielband – Nachtfahrt"); await shows("RAM");
  shot("app-benachrichtigung-offen");
  await tap("Collapse");
  await shows("92°");
  await wait(600);
  const row = screen().filter(n => ["92°", "48°", "57 %"].includes(n[0]));
  shot("app-benachrichtigung");
  assert(row.length === 3 && new Set(row.map(n => Math.round(n[2] / 8))).size === 1, "die Zahlen in einer Reihe: " + JSON.stringify(row));
  sh("cmd statusbar collapse");
  await until(() => at("Medal-Clip"), "wieder das Deck");
  ok("Benachrichtigung: Symbole mit Zahl in einer Reihe, aufgeklappt eine Liste mit Balken");
  const strange = desk.seen.length;
  sh(`am start -a android.intent.action.VIEW -d 'https://s1xdeck.pages.dev/c#8.8.8.8:7619/123456' de.s1x.deck`);
  await wait(1500);
  assert.equal(desk.phones.size, 1, "eine fremde Adresse ändert nichts");
  assert(desk.seen.length >= strange);

  // ---- started again, it finds its PC alone ----
  stop();
  await until(() => !desk.phones.size, "getrennt");
  start();
  await until(() => desk.phones.size === 1, "findet den PC wieder");
  ok("Nach dem Neustart verbindet sich die App von selbst");

  // ---- a second PC, on the cable ----
  adb("reverse", "tcp:7619", "tcp:7620");
  stop();
  sh(`am start -a android.intent.action.VIEW -d 's1xdeck://connect#10.0.2.2:7619/123456' de.s1x.deck`);
  await until(() => desk.phones.size === 1, "Knopf der Webseite");
  await wait(1500);
  sh("input keyevent 4"); // must not break anything
  await until(() => !desk.phones.size || !/de\.s1x\.deck/.test(sh("dumpsys activity activities | grep -i topResumed")), "zurück schließt die App");
  await wait(1500);
  start();
  await until(() => desk.phones.size === 1, "wieder da");
  await wait(1500);
  await leads(/^(Einstellungen|Settings)$/, /^Handys und Geräte/);
  await leads(/^Handys und Geräte/, "SCHREIBTISCH");
  await shows("SCHREIBTISCH");
  shot("app-pcs");
  for (let i = 0; i < 6 && !at("+ Weiteren PC verbinden"); i++) { const [w, h] = /(\d+)x(\d+)/.exec(sh("wm size")).slice(1).map(Number); sh(`input swipe ${w / 2} ${h * .7} ${w / 2} ${h * .4} 300`); };
  await tap("+ Weiteren PC verbinden");
  await until(() => couch.seen.some(u => u === "/"), "PC am Kabel gefunden", 40000);
  await shows(/^(Mit dem PC verbinden|Connect to the PC)$/); // the language of this phone, no PC has told it another one yet
  await wait(1500);
  const field = at("000000") ?? at(/Sechsstelliger|Six/);
  if (field) sh(`input tap ${field[1]} ${field[2]}`); // it has the cursor anyway
  sh("input text 654321"); sh("input keyevent 66");
  await until(() => couch.phones.size === 1, "am Kabel gekoppelt");
  ok("Zweiter PC über das Kabel (adb reverse) gefunden und gekoppelt");

  // ---- the list ----
  await wait(1500);
  desk.said = [];
  await leads(/^(Einstellungen|Settings)$/, /^Handys und Geräte/);
  await leads(/^Handys und Geräte/, "SCHREIBTISCH");
  await shows("LAPTOP"); await shows("SCHREIBTISCH");
  shot("app-zwei-pcs");
  await tap("Verbinden");
  await until(() => desk.phones.size === 1 && !couch.phones.size, "zurück zum ersten PC", 40000);
  ok("Zwischen zwei PCs gewechselt, ohne neu zu koppeln");

  // ---- the search screen: tap, hold, name, scan ----
  stop();
  sh("svc wifi disable; svc data disable"); // nothing to find
  adb("reverse", "--remove-all");
  start();
  await shows("LAPTOP");
  shot("app-suche");
  await hold("LAPTOP");
  await tap("Name geben");
  await wait(1500);
  sh("input text Sofa"); // replaces the old name
  await tap("Speichern");
  await shows("Sofa");
  await tap("USB-Kabel");
  await shows("Entwicklermodus einschalten");
  shot("app-kabel");
  await tap("QR-Code scannen");
  await shows("Abbrechen");
  await wait(2500);
  shot("app-scanner");
  assert(sh("pidof de.s1x.deck").trim(), "App läuft noch");
  assert(!at(/Kamera lässt sich gerade nicht öffnen/), "Kamera offen");
  await tap("Abbrechen");
  await shows("Sofa");
  await hold("Sofa"); await tap("Löschen");
  await until(() => !at("Sofa"), "gelöscht");
  ok("Startbild: PCs antippen, lange drücken zum Umbenennen und Löschen, Scanner öffnet die Kamera");
  sh("svc wifi enable; svc data enable");
  await until(() => desk.phones.size === 1, "verbindet sich wieder", 60000);

  // ---- turning, although the rotation is locked ----
  sh("settings put system accelerometer_rotation 0");
  const wide = () => { const [w, h] = /cur=(\d+)x(\d+)/.exec(sh("dumpsys window displays")).slice(1).map(Number); return w > h; };
  const before = wide();
  adb("emu", "rotate");
  await until(() => wide() !== before, "dreht sich");
  await shows("Medal-Clip");
  await wait(4000); // it paints slowly
  shot("app-quer");
  assert.equal(desk.phones.size, 1, "bleibt verbunden");
  ok("Querformat: dreht sich mit dem Handy, auch bei gesperrter Drehung");
  // Fixed: the phone stands upright, the deck is sideways.
  if (wide()) { adb("emu", "rotate"); await until(() => !wide(), "hoch"); await wait(3000); }
  await leads(/^(Einstellungen|Settings)$/, /^Handys und Geräte/);
  await leads(/^Handys und Geräte/, "Immer quer");
  for (let i = 0; !wide(); i++) { assert(i < 4, "Immer quer dreht das Deck"); await tap("Immer quer"); await until(wide, "", 8000).catch(() => { }); }
  stop(); start(); await until(() => desk.phones.size === 1, "nach dem Neustart"); await until(wide, "auch nach dem Neustart quer");
  ok("Immer quer: bleibt quer, auch wenn man das Handy hochkant hält, und merkt es sich");
  // Left while the settings were open: the next time it opens with the home screen.
  await leads(/^(Einstellungen|Settings)$/, /^Handys und Geräte/); sh("input keyevent KEYCODE_HOME"); await wait(3000);
  sh("monkey -p de.s1x.deck -c android.intent.category.LAUNCHER 1"); await wait(3000); await shows("Medal-Clip", 40000); assert(!at(/^Handys und Geräte/), "die Einstellungen sind zu");
  ok("Wieder geöffnet: Startbildschirm, nicht die Einstellungen");
  const crash = adb("logcat", "-d", "-s", "AndroidRuntime:E").toString().split("\n").filter(l => /de\.s1x\.deck/.test(l));
  assert.deepEqual(crash, []);
  process.exit();
})().catch(e => {
  console.error(e);
  try { if (shots) fs.writeFileSync(path.join(shots, "protokoll.txt"), adb("logcat", "-d", "-b", "main,system,crash")); console.error(screen()); shot("fehler"); } catch (e) { console.error(e.message); }
  process.exit(1);
});
