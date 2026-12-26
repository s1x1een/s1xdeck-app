// Drives a running s1xdeck like a user: pairs a phone, builds a button, moves and resizes it, checks that PC and phone agree.
// Usage: node test/ui.js <lan-ip> [screenshot-folder]
const { chromium, devices } = require("playwright"), assert = require("assert"), net = require("net");
const { config, wait, ok: step, until, run } = require("./env.js"), [, , ip, shots] = process.argv, port = 7619, token = config().Token;
run(async () => {
  const b = await chromium.launch({ args: ["--no-proxy-server"] });
  const pc = await b.newPage({ locale: "de-DE", viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 });
  const ctx = await b.newContext({ ...devices["Pixel 7"], locale: "de-DE" }), phone = await ctx.newPage();
  for (const p of [pc, phone]) { p.setDefaultTimeout(5000); p.addInitScript(() => { try { localStorage["later driver"] = 1; } catch { } }); p.on("pageerror", e => { console.error("JS-Fehler:", e.message); process.exitCode = 1; }); }
  const shot = async (p, n) => shots && await p.screenshot({ path: `${shots}/${n}.png` });

  await pc.goto(`http://127.0.0.1:${port}/?t=${token}`);
  await pc.waitForFunction(() => state && opened);
  await pc.evaluate(() => { section = "phone"; openPanel("settings"); });
  await pc.click("text=Code anzeigen");
  const code = await pc.textContent(".code");
  await shot(pc, "pc-start");

  await phone.goto(`http://${ip}:${port}/`);
  await shot(phone, "handy-koppeln");
  await phone.fill("[name=code]", code === "111111" ? "222222" : "111111");
  await phone.click("button.main");
  await phone.waitForSelector("text=Der Code stimmt nicht");
  await phone.fill("[name=code]", code);
  await phone.click("button.main");
  await phone.waitForSelector(".tile");
  await phone.waitForFunction(() => document.querySelector(".value")?.textContent.includes("%"));
  await pc.click("#panel >> text=Schließen");
  step("gekoppelt, falscher Code abgelehnt");
  await wait(300);
  await shot(phone, "handy-deck");
  await phone.setViewportSize({ width: 915, height: 412 }); await wait(200); await shot(phone, "handy-quer");
  await phone.setViewportSize({ width: 412, height: 839 });

  // Every phone: nothing may stick out, and the whole page fits without scrolling.
  const outside = () => phone.evaluate(() => {
    const seen = e => { const r = e.getBoundingClientRect(); return r.width && r.height ? r : null; };
    return [...document.querySelectorAll("body > header, .tool, .tile, #panel:not([hidden]), #panel .btn, #panel select, #panel input:not([type=file], [type=checkbox])")].filter(e => {
      const r = seen(e); return r && (r.left < -.5 || r.right > innerWidth + .5 || (!e.closest("#scroll") && (r.top < -.5 || r.bottom > innerHeight + .5)));
    }).map(e => e.className + e.id + " " + e.textContent.slice(0, 20)).concat(document.documentElement.scrollWidth > innerWidth ? "Seite zu breit" : []);
  });
  for (const [width, height] of [[320, 568], [360, 640], [375, 667], [390, 844], [414, 896], [414, 715], [430, 932], [568, 320], [667, 375], [896, 414], [768, 1024]]) {
    await phone.setViewportSize({ width, height });
    await wait(150);
    assert.deepEqual(await outside(), [], `Deck bei ${width}x${height}`);
    await phone.click("#settings");
    await wait(150);
    assert.deepEqual((await outside()).filter(e => !e.startsWith("tile")), [], `Einstellungen bei ${width}x${height}`);
    if (width === 320 || width === 568) await shot(phone, "handy-klein-" + width);
    await phone.click("#panel >> text=Schließen");
  }
  // iPhone 11 with notch and home bar: everything stays inside the safe area, also while the keyboard is open.
  const cdp = await phone.context().newCDPSession(phone);
  for (const [width, height, insets] of [[414, 896, { top: 48, bottom: 34 }], [896, 414, { left: 48, right: 48, bottom: 21 }]]) {
    await phone.setViewportSize({ width, height });
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets });
    await wait(200);
    const covered = () => phone.evaluate(({ top = 0, left = 0, right = 0, bottom = 0 }) => [...document.querySelectorAll("body > header, .tile, #panel:not([hidden])")].map(e => [e, e.getBoundingClientRect()])
      .filter(([, r]) => r.top < top || r.left < left || r.right > innerWidth - right || r.bottom > innerHeight - bottom + .5).map(([e]) => e.className + e.id + e.textContent.slice(0, 20)), insets);
    assert.deepEqual(await covered(), [], `Kerbe bei ${width}x${height}`);
    await shot(phone, "handy-kerbe-" + width);
    await phone.click("#settings");
    await wait(150);
    assert.deepEqual(await covered(), [], `Kerbe, Einstellungen bei ${width}x${height}`);
    await phone.click("#panel >> text=Schließen");
  }
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: {} });
  await phone.setViewportSize({ width: 414, height: 896 });
  await phone.evaluate(() => { Object.defineProperty(window, "visualViewport", { configurable: true, value: { height: 480, offsetTop: 60, scale: 1 } }); measure(); });
  assert.deepEqual(await phone.evaluate(() => { const r = document.body.getBoundingClientRect(); return [r.top, r.bottom]; }), [60, 540], "Tastatur offen");
  await phone.evaluate(() => { delete window.visualViewport; measure(); });
  await phone.setViewportSize({ width: 412, height: 839 });
  await wait(200);
  step("11 Bildschirmgrößen und iPhone 11 mit Kerbe und Tastatur: nichts ragt über den Rand, alles ohne Scrollen sichtbar");

  await phone.click("#edit");
  await phone.click("text=+ Seite"); await phone.click("#menu >> text=Leer anfangen");
  await phone.fill("#panel input", "Test");
  await phone.click("text=Schließen");
  await phone.click(".slot >> nth=0");
  await shot(phone, "handy-neu");
  await phone.click("#panel summary >> text=Live und OBS");
  await phone.click("#panel >> text=Kamera / Quelle");
  await phone.selectOption(".action select >> nth=1", "Webcam");
  await phone.click("text=+ Aktion");
  await phone.selectOption(".action >> nth=1 >> select >> nth=0", "key");
  await phone.fill(".action >> nth=1 >> input", "Ctrl+Shift+F9");
  await shot(phone, "handy-editor");
  await phone.click("text=Schließen");
  const box = s => phone.locator(s).boundingBox();
  const drag = async (from, dx, dy) => { await phone.mouse.move(from.x, from.y); await phone.mouse.down(); await phone.mouse.move(from.x + dx, from.y + dy, { steps: 6 }); await phone.mouse.up(); };
  let t = await box(".tile");
  await drag({ x: t.x + t.width - 8, y: t.y + t.height - 8 }, t.width, t.height);
  let big = await box(".tile");
  assert(big.width > t.width * 1.9 && big.height > t.height * 1.9, "Größe ziehen");
  await drag({ x: big.x + 40, y: big.y + 40 }, t.width * 1.1, t.height * 1.1);
  const moved = await box(".tile");
  assert(moved.x > big.x + t.width * .9 && moved.y > big.y + t.height * .9, "Verschieben");
  await shot(phone, "handy-bearbeiten");
  await phone.click("#edit");
  await wait(700);
  await pc.click("#tabs >> text=Test");
  assert.equal(await pc.locator(".tile").count(), 1);
  assert.match(await pc.locator(".tile").getAttribute("style"), /2\/2\/span 2\/span 2/);
  step("Knopf am Handy gebaut, verschoben, vergrößert und am PC angekommen");
  await shot(pc, "pc-deck");

  // A photo as the icon: made small, fills the button or sits above the label.
  const settings = "#bar [aria-label='Knopf bearbeiten']"; // the first tap on a phone brings the bar
  await phone.click("#edit");
  await phone.click(".tile"); await phone.click(settings);
  const photo = Buffer.from(await phone.evaluate(async () => {
    const c = Object.assign(document.createElement("canvas"), { width: 3000, height: 2000 }), g = c.getContext("2d");
    g.fillStyle = "#246"; g.fillRect(0, 0, 3000, 2000); g.fillStyle = "#fc3"; g.beginPath(); g.arc(1500, 1000, 800, 0, 7); g.fill();
    return [...new Uint8Array(await (await new Promise(r => c.toBlob(r))).arrayBuffer())];
  }));
  const picture = "#panel label:has-text('Bild wählen') input", natural = () => phone.waitForFunction(() => document.querySelector(".tile img")?.naturalWidth).then(h => h.jsonValue());
  await phone.setInputFiles(picture, { name: "Foto 1.png", mimeType: "image/png", buffer: photo });
  assert.equal(await natural(), 512);
  await shot(phone, "handy-bild-voll");
  await phone.uncheck("text=Bild füllt den ganzen Knopf");
  await phone.waitForSelector(".tile .face img.icon");
  await shot(phone, "handy-bild-icon");
  await phone.setInputFiles(picture, { name: "kaputt.png", mimeType: "image/png", buffer: Buffer.from("kein Bild") });
  await phone.waitForSelector("text=kann ich nicht lesen");
  await phone.click("text=Schließen");
  await phone.click("#edit");
  await wait(700); // its save must reach the PC before the PC edits
  step("Foto als Icon: auf 512 Pixel verkleinert, voll oder klein, kaputte Datei gemeldet");

  // Hold to press, jump to a page, and no limit on buttons.
  const edit = f => pc.evaluate(f + "; save(); draw()");
  await edit(`pages.push({ id: "pz", name: "Ziel", cols: 4, game: "", tiles: [] }); page().tiles.push(
    newTile({ x: 0, y: 5, label: "Halten", hold: true, actions: [{ type: "page", page: "pz" }] }),
    newTile({ x: 1, y: 5, label: "Tippen", actions: [{ type: "page", page: "pz" }] }))`);
  const on = n => phone.waitForSelector(`#tabs [aria-current] >> text=${n}`, { timeout: 2000 });
  await phone.click(".tile >> text=Halten");
  await phone.waitForSelector("text=Zum Auslösen gedrückt halten");
  await on("Test");
  await phone.click(".tile >> text=Halten", { delay: 900 });
  await on("Ziel");
  await phone.click("#tabs >> text=Test");
  await phone.click(".tile >> text=Tippen");
  await on("Ziel");
  step("Halten löst aus, Antippen allein nicht; Sprung auf eine andere Seite");

  await phone.click("#edit");
  await phone.click(".slot >> nth=0");
  const count = 3000;
  await phone.fill("#panel textarea", "😂🔥💀👀❤️👍🏽".repeat(count / 6));
  const ms = async f => { const t0 = Date.now(); await f(); return Date.now() - t0; };
  const add = await ms(async () => { await phone.click("text=Emoji-Knöpfe anlegen"); await phone.waitForSelector(".tile"); });
  assert.equal(await phone.locator(".tile").count(), count);
  await phone.click("#tabs >> text=Ziel"); // page settings
  await phone.fill("#panel input[type=number]", "12");
  await phone.click("text=Lücken füllen");
  assert.equal(await phone.locator(".tile").last().evaluate(t => parseInt(t.style.gridArea)), count / 12, "Seite ist dicht gefüllt");
  assert.equal(new Set(await phone.locator(".tile").evaluateAll(l => l.map(t => t.style.gridArea.split("/ span")[0]))).size, count, "kein Knopf überlappt");
  await phone.click("text=Schließen");
  await shot(phone, "handy-3000-bearbeiten");
  await phone.click(".tile >> nth=0"); await phone.click(settings);
  const key = await ms(() => phone.fill("#panel input[maxlength='60']", "Erster"));
  await phone.click("text=Schließen");
  await phone.click("#edit");
  const show = await ms(async () => { await phone.click("#tabs >> text=Test"); await phone.click("#tabs >> text=Ziel"); await phone.waitForSelector(".tile >> text=Erster"); });
  await shot(phone, "handy-3000");
  await phone.locator(".tile").last().scrollIntoViewIfNeeded();
  await shot(phone, "handy-3000-ende");
  await wait(900);
  await pc.click("#tabs >> text=Ziel");
  assert.equal(await pc.locator(".tile").count(), count);
  await shot(pc, "pc-3000");
  await pc.reload(); // comes back from the file
  await pc.click("#tabs >> text=Ziel");
  assert.equal(await pc.locator(".tile").count(), count);
  step(`${count} Knöpfe auf einer Seite: angelegt in ${add} ms, umbenannt in ${key} ms, Seite gewechselt in ${show} ms, gespeichert`);

  await phone.click("#tabs >> text=Stream");
  await phone.click("#settings");
  await phone.click("#panel nav >> text=/^Discord$/");
  const { hint } = await phone.evaluate(() => state.discord); // set up on this PC or not
  await phone.waitForSelector(`#panel >> text=${hint || "Am PC unter Einstellungen einrichten"}`);
  assert.equal(await phone.locator("text=Client Secret").count(), 0, "Discord-Daten nur am PC eingeben");
  await shot(phone, "handy-verbindungen");
  await phone.click("#panel >> text=Schließen");

  // Typing "12" must not pass through one column, which would squeeze every wide button for good.
  const sizes = () => pc.evaluate(() => page().tiles.map(t => t.w + "x" + t.h).join()), typed = await (async () => {
    await pc.click("#tabs >> text=Stream");
    if (!await pc.evaluate(() => editing)) await pc.click("#edit");
    await pc.click("#tabs >> text=Stream");
    return pc.locator("#panel input[type=number]");
  })(), before = await sizes();
  await typed.press("Control+A");
  await typed.pressSequentially("12", { delay: 30 });
  await typed.press("Enter");
  assert.equal(await sizes(), before);
  assert.equal(await pc.evaluate(() => page().cols), 12);
  await typed.fill("0");
  await typed.press("Enter");
  assert.equal(await typed.inputValue(), "12", "unmögliche Spaltenzahl wird zurückgesetzt");
  await pc.click("#edit");
  await wait(700);
  step("Spaltenzahl eintippen lässt breite Knöpfe breit");

  // The phone finds its page again when the PC moves it.
  await phone.click("#tabs >> text=Emojis");
  await pc.evaluate(() => { current = pages.findIndex(p => p.name === "Emojis"); movePage(1); });
  await wait(700);
  assert.equal(await phone.evaluate(() => page().name), "Emojis");
  step("Seite am PC verschoben: das Handy bleibt auf seiner Seite");

  // A finger scrolls a full page while editing; only the selected button can be dragged.
  await edit(`pages.push({ id: "pv", name: "Voll", cols: 4, game: "", tiles: Array.from({ length: 80 }, (_, i) => newTile({ x: i % 4, y: i / 4 | 0, label: "K" + i })) })`);
  await wait(700);
  await phone.click("#tabs >> text=Voll");
  await phone.click("#edit");
  const spots = () => phone.evaluate(() => page().tiles.map(t => t.x + "," + t.y).join(" ")), start = await spots();
  const swipe = async (label, dx, dy) => {
    const r = await box(`.tile >> text="${label}"`), at = i => ({ x: r.x + r.width / 2 + dx * i / 12, y: r.y + r.height / 2 + dy * i / 12 });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(0)] });
    for (let i = 1; i <= 12; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [at(i)] }); await wait(16); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(300);
  };
  const scrolled = () => phone.evaluate(() => $("main").scrollTop);
  await swipe("K17", 0, -250);
  assert(await scrolled() > 100, "Wischen scrollt");
  await swipe("K33", 120, 0);
  assert.equal(await spots(), start, "Wischen verschiebt nichts");
  await phone.evaluate(() => { $("main").scrollTop = 0; });
  await phone.tap('.tile >> text="K1"');
  await swipe("K1", (await box(".tile >> nth=1")).x - (await box(".tile >> nth=0")).x, 0);
  assert.notEqual(await spots(), start, "der ausgewählte Knopf lässt sich ziehen");
  await phone.click(settings); await phone.click("#panel >> text=Schließen");
  const once = await spots();
  await swipe("K1", (await box(".tile >> nth=0")).x - (await box(".tile >> nth=1")).x, 0);
  assert.notEqual(await spots(), once, "auch nachdem das Feld geschlossen ist");
  assert(!await phone.evaluate(() => { page().tiles.length = 3; selected = null; save(); draw(); return $("main").matches(".scrolls"); }), "eine Reihe passt ohne Scrollen");
  const few = await spots();
  await swipe("K0", 0, (await box(".tile >> nth=0")).height + 10);
  assert.notEqual(await spots(), few, "ohne Scrollen lässt sich jeder Knopf direkt ziehen");
  step("Bearbeiten: Wischen scrollt, der ausgewählte Knopf lässt sich ziehen, ohne Scrollen jeder");

  // The keyboard covers the lower half: the field being typed in moves above it.
  await phone.tap('.tile >> text="K2"'); await phone.click(settings); await phone.evaluate(() => { for (const d of document.querySelectorAll("#scroll details")) d.open = true; }); // the fields in there as well
  const hidden = await phone.evaluate(() => [...document.querySelectorAll("#scroll input:not([type=file], [type=checkbox], [type=color]), #scroll textarea")].filter(e => {
    e.scrollIntoView({ block: "end" });
    e.focus({ preventScroll: true });
    Object.defineProperty(window, "visualViewport", { configurable: true, value: { height: 440, offsetTop: 0, scale: 1 } });
    measure();
    const r = e.getBoundingClientRect(), s = $("scroll").getBoundingClientRect();
    delete window.visualViewport;
    measure();
    return r.top < s.top - 1 || r.bottom > s.bottom + 1;
  }).map(e => e.closest("label")?.textContent));
  assert.deepEqual(hidden, []);
  await phone.click("#panel >> text=Schließen");
  await phone.click("#edit");
  await wait(700);
  step("Tastatur verdeckt das Feld nicht, in das man tippt");

  // A radio gap: the line stays open, but nothing gets through until it is over.
  let gap = false;
  const held = [], lines = new Set(), pass = (from, to) => from.on("data", d => gap ? held.push(() => to.write(d)) : to.write(d));
  const radio = net.createServer(c => {
    const s = net.connect(port, ip);
    pass(c, s); pass(s, c); lines.add(c);
    for (const x of [c, s]) { x.on("error", () => {}); x.on("close", () => { c.destroy(); s.destroy(); }); }
  }).listen(0, ip);
  await new Promise(r => radio.once("listening", r));
  const far = await ctx.newPage(), name = text => far.evaluate(text => { pages[0].name = text; save(); draw(); }, text), onPc = () => pc.evaluate(() => pages[0].name);
  far.setDefaultTimeout(5000);
  await far.goto(`http://${ip}:${radio.address().port}/?t=${token}`);
  await far.waitForSelector(".tile");
  await wait(500);
  gap = true;
  await wait(4300);
  await far.evaluate(() => fire(newTile({ actions: [{ type: "stopsounds" }] })));
  assert.equal(await far.textContent("#toast"), "PC nicht erreichbar.");
  await name("Lücke kurz"); // too late to send, but the line recovers
  await wait(700);
  gap = false;
  held.splice(0).forEach(f => f());
  await wait(2800);
  assert.equal(await onPc(), "Lücke kurz");
  assert(await far.evaluate(() => !unsaved()));
  gap = true;
  await name("Lücke lang"); // sent, but never arrives
  await wait(600);
  held.length = 0;
  for (const c of lines) c.destroy();
  gap = false;
  await until(async () => await onPc() === "Lücke lang", "Änderung kommt nach dem Neuverbinden an");
  assert.equal(await far.evaluate(() => pages[0].name), "Lücke lang");
  step("Funkloch: Tippen wird gemeldet statt aufgestaut, Änderungen kommen nach");
  // Someone else changed the pages meanwhile: theirs stay, and the phone says so.
  await far.evaluate(() => { ws.close(); pages[0].name = "zu spät"; save(); });
  await pc.evaluate(() => { pages[0].name = "vom PC"; save(); draw(); });
  await until(async () => await far.evaluate(() => pages[0].name) === "vom PC", "Stand vom PC gewinnt");
  assert.match(await far.textContent("#toast"), /Deine letzte Änderung ist weg/);
  await wait(700);
  assert.equal(await onPc(), "vom PC");
  await far.close();
  radio.close();
  step("Änderung an zwei Geräten: die neuere vom PC bleibt, das Handy meldet es");

  // An expired code makes room for a new one.
  await pc.clock.install();
  await pc.evaluate(() => { section = "phone"; openPanel("settings"); });
  await pc.click("#panel >> text=Code anzeigen");
  await pc.waitForSelector(".code");
  await pc.clock.fastForward(15 * 60e3 + 1000);
  await pc.waitForSelector("#panel >> text=Code anzeigen");
  assert.equal(await pc.locator(".code").count(), 0);
  step("Abgelaufener Code verschwindet, ein neuer lässt sich anzeigen");
  await b.close();
});
