// Editing on a phone (bar, dragging, pulling bigger), the channels of a mixer, and giving pages away as a code or a file.
// Usage: node test/seiten.js <lan-ip> [screenshot-folder]. s1xdeck must run.
const fs = require("fs"), path = require("path"), zlib = require("zlib"), assert = require("assert"), { chromium, devices } = require("playwright");
const { data, config, wait, ok, until, run, key } = require("./env.js"), [, , ip, shots] = process.argv, token = config().Token;
const pack = page => "S1XT1." + zlib.deflateRawSync(JSON.stringify(page)).toString("base64url"), unpack = code => JSON.parse(zlib.inflateRawSync(Buffer.from(code.replace(/^S1XT1\./, ""), "base64url")));

run(async me => {
  const b = await chromium.launch({ args: ["--no-proxy-server"] }), errors = [];
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  fs.writeFileSync(path.join(data, "media/geteilt.png"), png);
  me.send({ t: "save", pages: [
    { id: "eins", name: "Eins", cols: 4, game: "", tiles: [{ ...key("mix"), w: 4, h: 3, widget: "mixer" }, { ...key("a", { type: "text", text: "Hallo" }), y: 3, label: "A" }, { ...key("b", { type: "key", keys: "F5" }), x: 1, y: 3, label: "B" }] },
    { id: "zwei", name: "Zwei", cols: 3, game: "Roblox", keys: "F9", icon: "🎮", color: "#2563eb", tiles: [{ ...key("t1", { type: "text", text: "GG ❤️" }, { type: "wait", seconds: 2 }), label: "GG", keys: "F7", image: "geteilt.png", small: true }, { ...key("t2", { type: "open", target: "C:\\Users\\Jemand\\geheim.exe" }), x: 1, label: "Spiel" },
      { ...key("t3", { type: "open", target: "https://example.com/x" }), x: 2 }, { ...key("t4", { type: "micdev", name: "{0.0.1.00000000}.{geraet}" }, { type: "dcamdev", name: "\\\\?\\USB#VID_1" }, { type: "dsound", name: "123456789/987" }), y: 1, hold: true }, { ...key("t5"), x: 1, y: 1, w: 2, widget: "mixer", hide: ["OBS"], order: ["mic"] }] }] });
  await wait(300);
  const open = async (host, options) => {
    const p = await (await b.newContext({ locale: "de-DE", acceptDownloads: true, ...options })).newPage();
    p.setDefaultTimeout(6000); p.on("pageerror", e => errors.push(e.message)); p.on("dialog", d => d.accept());
    await p.addInitScript(() => { try { localStorage["later driver"] = 1; } catch { } });
    await p.goto(`http://${host}:7619/?t=${token}`); await p.waitForFunction(() => state && pages.length); await p.evaluate(() => { for (const d of [note, language]) { d.close(); d.showModal = () => { }; } });
    return p;
  };
  const phone = await open(ip, devices["iPhone 11"]), pc = await open("127.0.0.1", { viewport: { width: 1280, height: 820 } }), touch = await phone.context().newCDPSession(phone);
  const at = async (sel, dx = .5, dy = .5) => { const r = await phone.locator(sel).first().boundingBox(); return { x: r.x + r.width * dx, y: r.y + r.height * dy }; };
  const finger = async (from, to, hold = 0) => {
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] }); await wait(hold);
    for (let i = 1; i <= 8 && to; i++) { await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x + (to.x - from.x) * i / 8, y: from.y + (to.y - from.y) * i / 8 }] }); await wait(20); }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await wait(250);
  };
  const tile = (id, page = 0) => config().Pages[page].tiles.find(t => t.id === id), shot = async name => shots && await phone.screenshot({ path: `${shots}/${name}.png` });

  // ---- the bar on the phone ----
  await phone.tap("#edit"); await phone.tap(".tile[aria-label='A']"); await phone.waitForSelector("#bar:not([hidden])");
  assert.equal(await phone.locator("#panel").isVisible(), false, "das Fenster verdeckt nichts"); await shot("leiste");
  const bar = await phone.locator("#bar").boundingBox(); for (const c of await phone.locator("#bar .btn").all()) { const r = await c.boundingBox(); assert(r.width >= 38 && r.height >= 44 && r.x >= bar.x && r.x + r.width <= bar.x + bar.width, "Tasten der Leiste passen: " + JSON.stringify([r, bar])); }
  await finger(await at(".tile.selected .grip"), await at(".slot[style$='5/1']")); await until(() => tile("a").h === 2, "mit dem Finger größer gezogen: " + JSON.stringify(tile("a")));
  await phone.tap("#bar [aria-label='Höhe kleiner']"); await until(() => tile("a").h === 1, "kleiner");
  const free = await phone.locator(".slot").first().boundingBox(); await finger(await at(".tile.selected"), { x: free.x + free.width / 2, y: free.y + free.height / 2 }, 60); await until(() => tile("a").x === 2 && tile("a").y === 3, "verschoben: " + JSON.stringify(tile("a")));
  await phone.tap("#bar [aria-label='Duplizieren']"); await until(() => config().Pages[0].tiles.length === 4, "kopiert");
  await phone.tap("#bar [aria-label='Knopf löschen']"); await until(() => config().Pages[0].tiles.length === 3, "gelöscht");
  await phone.tap(".tile[aria-label='B']"); await phone.tap("#bar [aria-label='Knopf bearbeiten']"); await phone.waitForSelector("#panel >> text=Beschriftung"); await phone.tap("#panel >> text=Schließen"); await phone.waitForSelector("#bar:not([hidden])");
  ok("Am Handy: antippen, ziehen, größer und kleiner, kopieren, löschen, ohne dass ein Fenster davor liegt");

  // ---- the mixer ----
  await phone.evaluate(() => { const real = ws.onmessage, levels = { master: 62, mic: 80, "app:chrome": 40, "app:Discord": 70, "obs:Mikro": 90 }; ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === "state") { m.levels = levels; m.obs.mute = {}; real({ data: JSON.stringify(m) }); } else real(e); }; state.levels = levels; state.obs.mute = {}; update(); });
  const strips = () => phone.locator(".tile.mixer .strip > span").allInnerTexts();
  await phone.tap(".tile.mixer", { position: { x: 40, y: 60 } }); await phone.tap("#bar [aria-label='Knopf bearbeiten']"); await phone.waitForSelector("#panel >> text=Kanäle");
  assert.equal(await phone.locator("#panel >> text=Beschriftung").count(), 0, "keine Felder, die hier nichts tun");
  await phone.tap('[aria-label="Discord nach vorn"]'); await phone.tap('[aria-label="Discord nach vorn"]'); await phone.tap('[aria-label="Chrome löschen"]'); await shot("kanaele");
  await until(() => String(tile("mix").order) === "master,app:Discord,mic,app:chrome" && String(tile("mix").hide) === "app:chrome", "Reihenfolge: " + JSON.stringify(tile("mix")));
  await phone.locator('.channels .half', { hasText: "OBS" }).locator("button").tap(); await until(() => String(tile("mix").hide) === "app:chrome,OBS", "Kategorie weg");
  await phone.tap("#panel >> text=Schließen"); await phone.tap("#edit"); await wait(200);
  assert.deepEqual([await strips(), await phone.locator(".tile.mixer .seg").count()], [["PC", "Discord", "Mikro"], 0]);
  await phone.evaluate(() => { editing = true; select(page().tiles.find(t => t.id === "mix")); openPanel("tile"); }); await phone.tap('[aria-label="Chrome wieder zeigen"]'); await until(() => String(tile("mix").hide) === "OBS", "wieder da"); await phone.tap("#panel >> text=Schließen"); await phone.tap("#edit");
  ok("Mischpult: Kanäle und ganze Kategorien löschen, verschieben, wiederholen");

  // ---- the menu of a tab ----
  await finger(await at("#tabs [data-id=zwei]"), null, 600); await phone.waitForSelector("#menu[open]"); await shot("menue");
  assert.deepEqual(await phone.locator("#menu button").allInnerTexts(), ["Umbenennen und einstellen", "Kopieren", "Code zum Verschicken", "Als Datei, mit Bildern und Sounds", "Seite von jemandem einfügen", "← Nach links", "Nach rechts →", "Seite löschen"]);
  await phone.tap("#menu >> text=Kopieren"); await until(() => config().Pages.length === 3, "Kopie");
  const copy = config().Pages[2]; assert.deepEqual([copy.name, copy.keys, copy.tiles.length, copy.tiles.some(t => t.keys), copy.tiles.some(t => ["t1", "t2"].includes(t.id)), copy.color], ["Zwei 2", undefined, 5, false, false, "#2563eb"], "eigene Knöpfe, keine Taste doppelt");
  await finger(await at("#tabs [data-id='" + copy.id + "']"), null, 600); await phone.tap("#menu >> text=Seite löschen"); await until(() => config().Pages.length === 2, "gelöscht");
  await pc.locator("#tabs [data-id=zwei]").click({ button: "right" }); assert((await pc.locator("#menu button").allInnerTexts()).includes("In eigenem Fenster öffnen")); await pc.keyboard.press("Escape");
  ok("Lange drücken oder Rechtsklick auf eine Seite: kopieren, verschicken, einfügen, verschieben, löschen");

  // ---- giving away: nothing about this PC ----
  const ask = async (m, t) => { delete me[t]; me.send(m); await until(() => me[t], "Antwort " + t); return me[t]; };
  const { code, name } = await ask({ t: "tabcode", page: "zwei" }, "tabcode"), sent = unpack(code);
  assert.equal(name, "Zwei"); assert(/^S1XT1\.[\w-]+$/.test(code) && code.length < 1900, "passt in eine Nachricht: " + code.length);
  assert(!/geheim|Jemand|geraet|USB#|123456789|geteilt|F9|F7|Roblox|"id"/.test(JSON.stringify(sent)), "nichts Eigenes im Code: " + JSON.stringify(sent));
  const got = (await ask({ t: "tabread", code: "Hey, nimm das: " + code + " viel Spaß" }, "tab")).page;
  assert.deepEqual([got.name, got.icon, got.color, got.cols, got.tiles.length], ["Zwei", "🎮", "#2563eb", 3, 5]);
  assert.deepEqual([got.tiles[0].actions, got.tiles[1].actions, got.tiles[2].actions, got.tiles[3].hold, got.tiles[3].actions.map(a => a.name), got.tiles[4].widget, got.tiles[4].hide, got.tiles[4].w],
    [[{ type: "text", text: "GG ❤️" }, { type: "wait", seconds: 2 }], [{ type: "open", target: "" }], [{ type: "open", target: "https://example.com/x" }], true, ["", "next", ""], "mixer", ["OBS"], 2]);

  // A stranger's code is only taken for what it may be.
  const bad = pack({ name: "x".repeat(99), cols: 1e9, evil: 1, tiles: [{ x: -5, y: 1e12, w: 0, h: "2", label: { a: 1 }, icon: "<img src=x onerror=alert(1)>", color: "red;}", widget: "gibtsnicht", image: "../../config.json", onclick: "x", actions: [{ type: "open", target: "\\\\server\\boese.exe" }, { type: "open", target: "file:///c:/x" }, { type: "unbekannt" }, { type: "text", text: "<b>hi</b>" }, { type: "wait", seconds: 1e99 }, 7] }, null, "x"] });
  const safe = (await ask({ t: "tabread", code: bad }, "tab")).page, first = safe.tiles[0];
  assert.deepEqual([safe.name.length, safe.cols, safe.evil, safe.tiles.length, first.x, first.y, first.w, first.h, first.label, first.color, first.widget, first.onclick, first.actions], [24, 40, undefined, 1, 0, 999, 1, 1, "", "", "", undefined, [{ type: "open", target: "" }, { type: "open", target: "" }, { type: "text", text: "<b>hi</b>" }, { type: "wait", seconds: 600 }]]);
  for (const nonsense of ["", "S1XT1.", "S1XT1.AAAAAAAAAAAAAAAA", "S1X1.abcdefghijklmnop", pack([1])]) { me.toasts.length = 0; delete me.tab; me.send({ t: "tabread", code: nonsense }); await until(() => me.toasts.length || me.tab && !me.tab.page.tiles.length, "abgelehnt: " + nonsense); }

  // ---- taking one, on the phone: first look, then add ----
  await finger(await at("#tabs [data-id=eins]"), null, 600); await phone.tap("#menu >> text=Seite von jemandem einfügen"); await phone.fill("#panel textarea", code); await phone.tap("#panel >> text=Ansehen");
  await phone.waitForSelector("#panel >> text=Das machen sie, wenn du sie drückst"); await shot("ansehen");
  const lines = await phone.locator(".does li").allInnerTexts(); assert(lines.includes("GG tippt: GG ❤️") && lines.some(l => l.endsWith("öffnet: https://example.com/x")), JSON.stringify(lines)); assert.equal(await phone.locator(".does .risky").count(), 3); assert.equal(config().Pages.length, 2, "noch nichts dazugekommen");
  await phone.tap("#panel >> text=Seite hinzufügen"); await until(() => config().Pages.length === 3 && config().Pages[2].name === "Zwei", "angelegt"); assert(config().Pages[2].tiles.every(t => t.id && !["t1", "t2"].includes(t.id)));
  // ---- as a file, with the picture ----
  const file = await fetch(`http://127.0.0.1:7619/tab?page=zwei&t=${token}`), zip = Buffer.from(await file.arrayBuffer()); assert(/Zwei\.s1xtab/.test(file.headers.get("content-disposition")), file.headers.get("content-disposition"));
  fs.unlinkSync(path.join(data, "media/geteilt.png"));
  const back = await (await fetch(`http://${ip}:7619/tab?t=${token}`, { method: "POST", body: zip })).json(); assert.deepEqual([back.tiles[0].image, fs.readFileSync(path.join(data, "media/geteilt.png")).equals(png), back.tiles[1].actions[0].target], ["geteilt.png", true, ""]);
  assert.equal((await fetch(`http://${ip}:7619/tab?t=falsch`, { method: "POST", body: zip })).status, 401); assert.equal((await fetch(`http://${ip}:7619/tab?t=${token}`, { method: "POST", body: "kein zip" })).status, 400);
  const deck = Buffer.from(await (await fetch(`http://127.0.0.1:7619/deck?t=${token}`)).arrayBuffer()); assert.equal((await fetch(`http://${ip}:7619/tab?t=${token}`, { method: "POST", body: deck })).status, 400, "ein ganzes Deck ist keine Seite");
  ok("Seite verschicken: Code und Datei, nichts Privates darin, Fremdes wird erst gezeigt und nur bereinigt übernommen");
  assert.deepEqual(errors, []);
});
