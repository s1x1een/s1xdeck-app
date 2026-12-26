// The start pages as they are delivered: they fit every screen, right click renames, ready-made buttons work, lamps tell the truth.
// Usage: node test/start.js <lan-ip> [screenshot-folder]. The keys it presses go to the active window, best to test/keylog.
const { chromium, devices } = require("playwright"), path = require("path"), assert = require("assert");
const { config, wait, ok, until, run } = require("./env.js"), [, , ip, shots] = process.argv, token = config().Token;
run(async me => {
  const b = await chromium.launch({ args: ["--no-proxy-server"] });
  const pc = await b.newPage({ locale: "de-DE", viewport: { width: 1180, height: 820 } }), ctx = await b.newContext({ ...devices["Pixel 7"], locale: "de-DE" }), phone = await ctx.newPage();
  for (const p of [pc, phone]) { p.setDefaultTimeout(5000); p.on("pageerror", e => { console.error("JS-Fehler:", e.message); process.exitCode = 1; }); }
  const shot = async (p, n) => shots && await p.screenshot({ path: `${shots}/${n}.png` });

  // The PC window offers the temperature driver once. (Wine has none.)
  await pc.goto(`http://127.0.0.1:7619/?t=${token}`);
  if (await pc.waitForSelector("#note[open]", { timeout: 3000 }).catch(() => null)) {
    await shot(pc, "pc-treiber");
    assert.match(await pc.textContent("#note"), /CPU-Temperatur.*Einschalten/s);
    await pc.click("#notelater");
    await wait(2500);
    assert.equal(await pc.locator("#note[open]").count(), 0);
    await pc.reload();
    await wait(2500);
    assert.equal(await pc.locator("#note[open]").count(), 0, "fragt nur einmal");
    ok("Treiber-Fenster erscheint einmal und lässt sich wegklicken");
  } else console.log("-- Treiber-Fenster nicht geprüft, hier gibt es eine Temperatur oder noch keine CPU-Werte");
  if (await pc.locator("#panel").isVisible()) await pc.click("#panel >> text=Schließen");

  await phone.goto(`http://${ip}:7619/?t=${token}`);
  await phone.waitForSelector(".tile");
  const names = await phone.locator("#tabs button").allTextContents();
  // Everything visible lies inside the screen, and every text inside its button.
  const wrong = p => p.evaluate(() => {
    const bad = [], inside = (r, o) => r.left >= o.left - 1 && r.right <= o.right + 1 && r.top >= o.top - 1 && r.bottom <= o.bottom + 1;
    if (document.documentElement.scrollWidth > innerWidth) bad.push("Seite zu breit");
    for (const t of document.querySelectorAll(".tile")) {
      const r = t.getBoundingClientRect();
      if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) bad.push("Rand: " + t.textContent);
      for (const e of t.querySelectorAll(".label, .value, .kind")) {
        if (e.closest(".inside")) continue; // a long mixer scrolls sideways
        const range = document.createRange(); range.selectNodeContents(e);
        const text = e.matches(".long") ? e : range; // these end after two lines with "…"
        if (e.textContent && getComputedStyle(e).display !== "none" && !inside(text.getBoundingClientRect(), r)) bad.push("Text: " + e.textContent);
      }
    }
    return bad;
  });
  const busy = () => { // the longest texts at once
    ws.onmessage = null; heard = Infinity;
    Object.assign(state, { mic: false, song: "Ein sehr langer Künstlername - Und ein noch viel längerer Titel (Remastered)", games: ["Counter-Strike Global Offensive"], stats: { cpu: 100, cpuTemp: 100, gpu: 100, gpuTemp: 100, ram: 100 } });
    Object.assign(state.levels, { master: 0, "app:Spotify": 100, "app:Discord": 100 });
    Object.assign(state.discord, { connected: true, dmute: false, ddeaf: true, dcam: true, dshare: false });
    Object.assign(state.obs, { connected: true, stream: true, record: true, vcam: false });
    liveStart = performance.now() - 36e6; update();
  };
  for (const [width, height] of [[320, 568], [360, 640], [375, 667], [414, 896], [414, 715], [430, 932], [568, 320], [667, 375], [896, 414], [768, 1024], [1180, 820]]) {
    await phone.setViewportSize({ width, height });
    for (const i of names.keys()) {
      await phone.evaluate(i => goTo(i), i);
      await phone.evaluate(busy);
      await wait(230);
      const bad = await wrong(phone);
      if (bad.length) await shot(phone, "handy-falsch");
      assert(!bad.length, `${names[i]} bei ${width}x${height}: ${bad.join(" | ")}`);
    }
  }
  ok(`Alle ${names.length} Start-Seiten auf 11 Bildschirmgrößen mit den längsten Texten: nichts ragt heraus`);

  // Lamps: red means on air or cannot be heard, the symbol follows.
  await phone.setViewportSize({ width: 414, height: 896 });
  const open = async name => { await phone.evaluate(n => goTo(pages.findIndex(p => p.name === n)), name); await phone.evaluate(busy); };
  const look = label => phone.locator(".tile", { hasText: label }).first().evaluate(t => [["dead", "on", "quiet", "off", "muted", "live"].filter(c => t.classList.contains(c)).join(" "), t.dataset.icon ?? "", t.querySelector(".status")?.textContent ?? ""]);
  await open("Mischpult");
  assert.deepEqual(await look("Mikro überall"), ["muted", "i:mic-off", ""]);
  assert.deepEqual(await look("PC-Ton komplett"), ["muted", "i:volume-x", ""]);
  await phone.evaluate(() => { state.mic = true; state.levels.master = 40; update(); });
  assert.deepEqual(await look("Mikro überall"), ["on quiet", "i:mic", ""]);
  assert.deepEqual(await look("PC-Ton komplett"), ["on quiet", "i:volume-2", ""]);
  await phone.evaluate(() => { state.mic = null; delete state.levels.master; update(); });
  assert.deepEqual((await look("Mikro überall"))[0], "dead");
  await open("Live");
  assert.deepEqual((await look("Live gehen"))[0], "live");
  assert.deepEqual((await look("Live beenden"))[0], ""); // awake, there is something to stop
  assert(await phone.evaluate(() => document.body.matches(".onair")));
  await phone.evaluate(() => { state.obs.stream = false; liveStart = null; update(); });
  assert.deepEqual((await look("Live gehen"))[0], "");
  assert.deepEqual((await look("Live beenden"))[0], "dead");
  assert(!await phone.evaluate(() => document.body.matches(".onair")));
  await open("Discord");
  assert.deepEqual(await look("Mikro"), ["muted", "i:mic-off", "Stumm"]);
  assert.deepEqual(await look("Kamera"), ["on", "", "An"]); // the symbol never had to change
  ok("Farben, Symbole und Worte stimmen mit dem Zustand überein");

  await phone.reload(); // it stopped listening for the pictures above
  await phone.waitForSelector(".tile");

  // Rename: right click with a mouse, a long touch on a phone.
  await pc.click('#tabs >> text="Mischpult"', { button: "right" });
  await pc.click("#menu >> text=Umbenennen");
  await pc.keyboard.type("Mukke");
  await phone.waitForSelector('#tabs >> text="Mukke"');
  const cdp = await ctx.newCDPSession(phone), r = await phone.locator('#tabs >> text="Start"').boundingBox(), at = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
  await wait(750);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await phone.tap("#menu >> text=Umbenennen und einstellen"); await phone.fill("#panel input >> nth=0", "Home");
  await pc.waitForSelector('#tabs >> text="Home"');
  await phone.click("#panel >> text=Schließen");
  ok("Seiten umbenennen mit Rechtsklick und mit langem Drücken");
  await pc.click("#panel >> text=Schließen");
  await pc.click('#tabs >> text="Home"');
  await pc.click(".tile >> nth=3", { button: "right" });
  await pc.waitForSelector("#menu >> text=Knopf bearbeiten");
  await pc.keyboard.press("Escape");
  await pc.click(".tile >> nth=3", { button: "right", clickCount: 2, delay: 20 });
  await pc.waitForSelector("#panel >> text=Beschriftung");
  await shot(pc, "pc-editor");
  await pc.click("#panel >> text=Schließen");
  ok("Rechtsklick auf einen Knopf: einmal zeigt die Auswahl, zweimal öffnet seine Einstellungen");

  // Every ready-made button can be created, and the PC knows every hotkey in it.
  await pc.click("text=+ Seite"); await pc.click("#menu >> text=Leer anfangen");
  const groups = await pc.evaluate(() => Object.values(READY).map(l => l.length));
  let n = 0;
  for (const [g, count] of groups.entries()) for (let i = 0; i < count; i++) {
    await pc.locator(".slot").first().click();
    const group = pc.locator("#panel .group").nth(g);
    await group.locator("summary").click();
    if (shots && g === 1 && !i) await shot(pc, "pc-auswahl");
    await group.locator("button").nth(i).click();
    n++;
  }
  assert.equal(await pc.locator(".tile").count(), n);
  assert(!/TikTok/i.test(await pc.evaluate(() => JSON.stringify([ACTIONS, READY, pages]))));
  await wait(800);
  const keys = await pc.evaluate(() => pages.flatMap(p => p.tiles).filter(t => t.actions.length && t.actions.every(a => a.type === "key") && t.actions[0].keys && !/F4|Escape/.test(t.actions[0].keys)).map(t => [t.id, t.actions[0].keys]));
  assert(keys.length > 12);
  me.toasts = [];
  for (const [id] of keys) { me.send({ t: "press", id }); await wait(60); }
  await wait(500);
  assert.deepEqual(me.toasts, []);
  ok(`${n} fertige Knöpfe angelegt, alle ${keys.length} Hotkeys kennt der PC`);
  await b.close();
}, path.join(__dirname, "../pc/web/default.json"));
