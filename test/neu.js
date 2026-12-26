// Live chat, one person of it, a page in its own window, the song, the deck as a file, keys, dashboards and the Claude window.
// Usage: node test/neu.js <lan-ip> [part …]. s1xdeck must run with S1XDECK_TWITCH=ws://127.0.0.1:7701, S1XDECK_CLAUDE=<path of test/fakeclaude.cmd> and S1XDECK_TEST_KEYS=1.
const fs = require("fs"), path = require("path"), assert = require("assert"), { execSync } = require("child_process");
const { chromium, devices } = require("playwright"), { data, config, wait, ok, until, connect, run, key, powershell } = require("./env.js");
const { wsServer } = require(path.join(path.dirname(require.resolve("playwright-core/package.json", { paths: [require.resolve("playwright")] })), "lib/utilsBundle.js"));
const [, , ip, ...only] = process.argv, token = config().Token, wine = process.platform !== "win32" && (process.env.S1XDECK_WINE ?? "wine"), home = path.join(data, "../../..");

/** Twitch as s1xdeck sees it. say(login, name, color, text, emotes) */
const rooms = new Set(), twitch = new wsServer({ port: 7701, host: "127.0.0.1" });
twitch.on("connection", c => c.on("message", d => { for (const l of String(d).split("\r\n")) if (l.startsWith("JOIN #tester")) { rooms.add(c); c.send(":tmi 366 x #tester :End\r\n"); } }));
const say = (login, name, color, text, emotes = "") => { for (const c of rooms) c.send(`@color=${color};display-name=${name};emotes=${emotes} :${login}!${login}@${login}.tmi.twitch.tv PRIVMSG #tester :${text}\r\n`); };

run(async me => {
  const b = await chromium.launch({ args: ["--no-proxy-server"] }), errors = [];
  const open = async (host, options, where = "/") => {
    const p = await (await b.newContext({ locale: "de-DE", ...options })).newPage();
    p.setDefaultTimeout(6000);
    p.on("pageerror", e => errors.push(e.message));
    await p.addInitScript(() => { try { localStorage["later driver"] = 1; } catch { } });
    await p.goto(`http://${host}:7619${where}${where.includes("?") ? "&" : "?"}t=${token}`);
    return p;
  };
  const tiles = [{ ...key("c", []), actions: [], widget: "chat", w: 4, h: 6 }], start = [...me.hello.pages.slice(0, 1), { id: "talk", name: "Gerede", cols: 4, game: "", tiles },
    { id: "way", name: "Wege", cols: 4, game: "", tiles: [{ ...key("go", { type: "page", page: "talk" }), label: "Zum Chat", w: 2 }] }];
  me.send({ t: "save", pages: start });
  // Wine has no Edge, so s1xdeck takes the usual browser, and that is a script here.
  const seen = path.join(home, "browser.txt"), started = () => fs.existsSync(seen) ? fs.readFileSync(seen, "latin1") : "";
  if (wine) {
    fs.writeFileSync(path.join(home, "browser.cmd"), "@echo off\r\necho %* >> %USERPROFILE%\\browser.txt\r\n");
    for (const k of ["http", "https"]) execSync(`${wine} reg add "HKLM\\Software\\Classes\\${k}\\shell\\open\\command" /ve /d "C:\\windows\\system32\\cmd.exe /c C:\\users\\${path.basename(home)}\\browser.cmd \\"%1\\"" /f`, { stdio: "ignore" });
    if (fs.existsSync(seen)) fs.unlinkSync(seen);
  }
  const pc = await open("127.0.0.1", { viewport: { width: 1180, height: 820 } }), phone = await open(ip, { ...devices["Pixel 7"] });
  await pc.waitForFunction(() => greeted);
  await pc.evaluate(() => { closePanel(); draw(); }); // the first start shows the settings
  const lines = p => p.locator(".chatline").allTextContents(), want = async (p, list, what) => until(async () => JSON.stringify(await lines(p)) === JSON.stringify(list), what + ": " + JSON.stringify(await lines(p)));

  const parts = {
    async chat() {
      me.send({ t: "chat", twitch: "", youtube: "", tiktok: "", on: false }); // left over from a test that broke off
      await wait(300);
      me.send({ t: "chat", twitch: "https://www.twitch.tv/Tester", youtube: "", tiktok: "", on: true });
      await until(() => rooms.size && me.state.chat.hints.twitch === "", "Twitch verbunden");
      say("anna", "Anna", "#0000ff", "Kappa hallo 😂", "25:0-4"); say("tommy", "Tommy", "", "<img src=x onerror=alert(1)>"); say("tom", "Tom", "#ff0000", "hi"); say("anna", "Anna", "#0000ff", "zwei");
      for (const p of [pc, phone]) { await p.click("#tabs >> text=Gerede"); await want(p, ["Anna hallo 😂", "Tommy<img src=x onerror=alert(1)>", "Tomhi", "Annazwei"], "Chat"); }
      assert.equal(await pc.locator(".chatline span img").count(), 1, "nur das Emote ist ein Bild");
      const over = await open("127.0.0.1", { viewport: { width: 576, height: 648 } }, "/overlay");
      await want(over, ["Anna hallo 😂", "Tommy<img src=x onerror=alert(1)>", "Tomhi", "Annazwei"], "Overlay");
      assert.equal(await over.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgba(0, 0, 0, 0)");
      ok("Live-Chat: Twitch kommt an PC, Handy und durchsichtigem Overlay an, fremder Code bleibt Text");

      await pc.locator(".chatline >> nth=2").click({ button: "right" });
      await pc.click("#menu >> text=Nur diese Person zeigen");
      await want(pc, ["Tomhi"], "nur Tom, nicht Tommy");
      say("tom", "Tom", "", "noch da"); say("anna", "Anna", "", "drei");
      await want(pc, ["Tomhi", "Tomnoch da"], "neue Nachrichten auch nur von Tom");
      assert.equal(await pc.inputValue(".seek"), "Tom");
      await pc.fill(".seek", "TOM");
      await until(async () => (await lines(pc)).length === 3, "Suche findet Tom und Tommy");
      await pc.fill(".seek", "niemand");
      await pc.waitForSelector("text=Noch keine Nachricht von „niemand“");
      await pc.fill(".seek", "");
      await until(async () => (await lines(pc)).length === 6, "wieder alle");
      await phone.tap(".chatline b >> nth=0");
      await phone.waitForSelector("#menu >> text=öffnet Twitch am PC");
      const box = await phone.locator("#menu").boundingBox();
      assert(box.x >= 0 && box.x + box.width <= 412 && box.y + box.height <= 839, "Menü bleibt im Bild");
      await phone.tap("#menu >> text=Bannen");
      if (wine) await until(() => started().includes("https://www.twitch.tv/popout/tester/viewercard/anna"), "Twitch-Karte: " + started());
      await phone.waitForSelector("text=Twitch öffnet sich am PC");
      ok("Eine Person: nur ihre Nachrichten, Suche, Bannen und Timeout über die Karte von Twitch");
    },

    async window() {
      await pc.click("#tabs >> text=Gerede", { button: "right" });
      await pc.click("#menu >> text=In eigenem Fenster öffnen");
      if (wine) await until(() => started().includes("http://127.0.0.1:7619/p/talk?t="), "eigenes Fenster: " + started());
      const own = await open("127.0.0.1", { viewport: { width: 520, height: 820 } }, "/p/talk");
      await own.waitForSelector(".chatlist");
      assert.deepEqual(await own.evaluate(() => [getComputedStyle(document.querySelector("header")).display, document.title, $("panel").hidden, pages.filter(mine).length]), ["none", "Gerede – s1xdeck", true, 1]);
      const way = await open("127.0.0.1", {}, "/p/way");
      await way.click("text=Zum Chat");
      await way.waitForTimeout(300);
      assert.equal(await way.evaluate(() => page().id), "way", "das Fenster bleibt bei seiner Seite");
      await pc.evaluate(() => { pages = pages.filter(p => p.id !== "talk"); save(); draw(); });
      await until(async () => (await own.title()).startsWith("Diese Seite gibt es nicht mehr"), "Seite gelöscht");
      await pc.click("#tabs >> text=Wege", { button: "right" });
      await pc.keyboard.press("Escape");
      assert(!await pc.evaluate(() => $("menu").open));
      await phone.evaluate(() => tabMenu({}, pages.findIndex(p => p.name === "Wege")));
      await phone.waitForSelector("#menu >> text=Seite löschen");
      assert.equal(await phone.locator("#menu >> text=In eigenem Fenster öffnen").count(), 0, "ein eigenes Fenster gibt es nur am PC");
      await phone.evaluate(() => $("menu").close());
      ok("Seite in eigenem Fenster: ohne Leiste, nur diese Seite");
    },

    async song() {
      const over = await open("127.0.0.1", { viewport: { width: 680, height: 680 } }, "/song"), state = () => over.evaluate(() => last?.look);
      await until(state, "Verbindung");
      await until(() => me.song, "Stand");
      const cover = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 9'><path fill='teal' d='M0 0h9v9H0z'/></svg>";
      const show = (look, song) => over.evaluate(([look, song, cover]) => { card?.remove(); document.body.append(card = songCard({ title: "Ein ziemlich langer Name von einem Lied", artist: "Jemand", on: true, at: 83, length: 214, ...song }, { ...last.look, ...look }, "", cover)); }, [look, song, cover]);
      const text = () => over.evaluate(() => card.innerText.replace(/\s+/g, " ").trim()), width = () => over.evaluate(() => document.documentElement.scrollWidth <= innerWidth && card.getBoundingClientRect().right <= innerWidth);
      await show({});
      assert.match(await text(), /^Ein ziemlich langer Name von einem Lied Jemand -2:1[01]$/);
      await over.waitForTimeout(1300);
      assert.match(await text(), /-2:(09|10)$/, "die Zeit läuft");
      for (const layout of ["side", "below"]) { await show({ layout }); assert(await width(), layout); }
      await show({ cover: false, artist: false, time: "both", bar: false });
      assert.match(await text(), /Lied 1:2[34] \/ 3:34$/);
      assert.equal(await over.locator(".song img, .song .bar").count(), 0);
      await show({}, { on: false });
      await wait(700);
      assert.equal(await over.evaluate(() => getComputedStyle(card).opacity), "0", "bei Pause weg");
      await pc.evaluate(() => openPanel("settings"));
      await pc.click("#panel nav >> text=Overlays");
      await pc.click("#panel >> text=Bild vom Album");
      await pc.waitForSelector(".preview .song:not(:has(img))");
      await until(async () => (await state()).cover === false, "Overlay ohne Bild");
      await pc.click("#panel >> text=Bild vom Album");
      await until(async () => (await state()).cover === true, "Overlay mit Bild");
      await pc.click("#panel >> text=Schließen");
      assert.equal((await fetch(`http://${ip}:7619/cover?t=falsch`)).status, 404);
      ok("Song-Overlay: Bild, Name, Künstler, Zeit und Balken einzeln schaltbar, Zeit läuft, Pause blendet aus");
    },

    async deck() {
      const at = `http://${ip}:7619/deck?t=`, png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
      const { file } = await (await fetch(`http://${ip}:7619/upload?t=${token}&name=deck.png`, { method: "POST", body: png })).json();
      const pages = [{ id: "a", name: "Mein Deck", cols: 4, game: "", tiles: [{ ...key("p", { type: "stopsounds" }), image: file }] }];
      me.send({ t: "look", accent: "#1864ab" }); me.send({ t: "save", pages });
      await wait(300);
      assert.equal((await fetch(at + "falsch")).status, 401);
      const saved = Buffer.from(await (await fetch(at + token)).arrayBuffer());
      assert(!saved.includes(token) && saved.subarray(0, 2).toString() === "PK", "ohne Schlüssel");
      fs.unlinkSync(path.join(data, "media", file));
      me.send({ t: "look", accent: "" }); me.send({ t: "save", pages: start });
      await wait(300);
      for (const bad of ["Quatsch", saved.subarray(0, saved.length - 40)]) assert.equal((await fetch(at + token, { method: "POST", body: bad })).status, 400);
      assert.equal((await fetch(at + token, { method: "POST", body: saved })).status, 200);
      await until(() => me.pages?.pages[0].name === "Mein Deck" && me.state.look.accent === "#1864ab", "Deck und Farbe zurück");
      assert.deepEqual(fs.readFileSync(path.join(data, "media", me.pages.pages[0].tiles[0].image)), png, "Bild zurück");
      await until(() => me.state.app.before, "Sicherung");
      me.send({ t: "deckback" });
      await until(() => me.pages.pages.some(p => p.id === "talk") && !me.state.look.accent, "vorheriges Deck zurück");
      ok("Deck: gespeichert, geladen mit Bild und Farbe, vorheriges zurückgeholt, kaputte Datei abgelehnt");
    },

    async boards() {
      await wait(500); // the phone must have the pages of the part before, else its change is refused
      await phone.evaluate(() => { pages.push({ id: "tab", name: "Nur Tablet", board: "Tablet", cols: 4, game: "", tiles: [] }); save(); });
      await until(() => me.pages.pages.some(p => p.id === "tab"), "Seite gespeichert");
      const tablet = await open(ip, {}), names = p => p.locator("#tabs button").allTextContents();
      await tablet.waitForSelector("#tabs button");
      assert(!(await names(tablet)).includes("Nur Tablet"));
      await tablet.click("#settings");
      await tablet.click("#panel nav >> text=Handys und Geräte");
      await tablet.selectOption("label:has-text('Auf diesem Gerät zeigen') select", "Tablet");
      await until(async () => (await names(tablet)).join() === "Nur Tablet", "eigenes Dashboard");
      await tablet.reload();
      await until(async () => (await names(tablet)).join() === "Nur Tablet", "bleibt nach dem Neustart");
      assert((await names(phone)).includes("Gerede"), "das andere Handy behält seins");
      ok("Zwei Handys mit verschiedenen Dashboards");
    },

    async claude() {
      const folder = path.join(home, ".claude/projects/s1xdeck-test"), id = "11111111-1111-4111-8111-111111111111", line = o => JSON.stringify(o) + "\n";
      fs.mkdirSync(folder, { recursive: true });
      const cwd = wine ? `C:\\users\\${path.basename(home)}` : home, chat = path.join(folder, id + ".jsonl"), busy = path.join(folder, "offen.json");
      fs.writeFileSync(chat, line({ type: "user", cwd, message: { content: "Bau eine Seite" } }) + line({ type: "assistant", message: { stop_reason: "end_turn", content: [{ type: "text", text: "Fertig <b>gebaut</b>." }] } }));
      try {
        await phone.evaluate(() => openClaude());
        await phone.waitForSelector("#said >> text=Fertig <b>gebaut</b>.");
        await phone.fill("#say textarea, #say input", "Mach es rot");
        await phone.click("#say button");
        await phone.waitForSelector(".bubble.me:has-text('Mach es rot')");
        assert.equal(await phone.locator(".bubble.me:has-text('Mach es rot') .ticks.read").count(), 0, "noch nicht gelesen");
        await phone.waitForSelector(".bubble.me:has-text('Mach es rot') .ticks.read", { timeout: 20000 });
        await phone.waitForSelector("#said >> text=Erledigt.", { timeout: 20000 });
        assert.equal(await phone.locator(".bubble.me:has-text('Mach es rot')").count(), 1);
        ok("Claude-Fenster: mitlesen, schreiben, Haken wird blau, Antwort kommt");
        fs.writeFileSync(busy, JSON.stringify([{ sessionId: id, pid: 1 }]));
        phone.once("dialog", d => d.accept());
        await phone.fill("#say textarea, #say input", "In Kopie");
        await phone.click("#say button");
        await until(() => fs.existsSync(path.join(folder, "22222222-2222-4222-8222-222222222222.jsonl")), "Kopie", 20000);
        await phone.waitForSelector(".bubble.me:has-text('In Kopie') .ticks.read", { timeout: 20000 });
        assert(!fs.readFileSync(chat, "utf8").includes("In Kopie"), "der offene Chat bleibt unberührt");
        ok("Chat am PC offen: weiter geht es in einer Kopie");
      } finally { await phone.evaluate(() => closeClaude()); fs.rmSync(folder, { recursive: true, force: true }); }
    },

    async keys() {
      // Places on the keyboard of Linux, because the names would press NumLock. Windows counts them 8 lower.
      const KP_1 = 87, KP_2 = 88, press = k => wine ? execSync(`xdotool ${k}`) : powershell(`Add-Type -Name K -Namespace W -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte v, byte s, uint f, IntPtr e);'
        ${k.match(/key(down|up) \d+/g).map(x => x.split(" ")).map(([way, code]) => `[W.K]::keybd_event(${code - 87 + 0x61}, ${code - 8}, ${way === "keyup" ? 2 : 0}, 0); Start-Sleep -m 60`).join("; ")}`);
      if (wine) press("search --name Minecraft windowfocus"); // Wine only sees keys while one of its windows has the focus: test/keylog
      me.send({ t: "save", pages: [{ id: "k", name: "Tasten", cols: 4, game: "", tiles: [{ ...key("one", { type: "page", page: "talk" }), label: "Eins" }, { ...key("both", { type: "page", page: "way" }), label: "Zwei" }] }, ...start] });
      const learn = async (id, ...downs) => {
        delete me.learned;
        me.send({ t: "learn", id });
        await wait(400);
        press([...downs.map(k => "keydown " + k), ...downs.map(k => "keyup " + k)].join(" "));
        await until(() => me.learned, "Taste gelernt");
        return me.learned;
      };
      const one = await learn("one", KP_1), both = await learn("both", KP_1, KP_2);
      console.log("  gelernt:", one.name, "|", both.name);
      assert(one.keys && both.keys.split("+").length === 2);
      const next = structuredClone(me.hello.pages && (await phone.evaluate(() => pages)));
      next[0].tiles[0].keys = one.keys; next[0].tiles[1].keys = both.keys;
      me.send({ t: "save", pages: next });
      await wait(500);
      const on = id => until(() => phone.evaluate(id => page().id === id, id), "Seite " + id);
      press(`keydown ${KP_1} keyup ${KP_1}`); await on("talk");
      press(`keydown ${KP_1} keydown ${KP_2} keyup ${KP_1} keyup ${KP_2}`); await on("way");
      ok("Tasten am PC: Nummernblock einzeln und zwei gleichzeitig");
    },
  };
  for (const [name, part] of Object.entries(parts)) if (!only.length || only.includes(name)) await part();
  assert.deepEqual(errors, []);
  me.send({ t: "chat", twitch: "", youtube: "", tiktok: "", on: false });
  me.send({ t: "look", accent: "" });
  await wait(200);
  await b.close();
});
