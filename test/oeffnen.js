// What s1xdeck opens with: the first page, never the settings, or what was chosen on this device. On the phone after another app, on the PC by a second start.
// Usage: node test/oeffnen.js <lan-ip> <s1xdeck.exe> [screenshot-folder]. s1xdeck must run.
const assert = require("assert"), { chromium, devices } = require("playwright"), { config, wait, ok, until, run, key, windows } = require("./env.js"), [, , ip, exe, shots] = process.argv, token = config().Token;

run(async me => {
  const b = await chromium.launch({ args: ["--no-proxy-server"] }), errors = [], p = (id, name, more) => ({ id, name, cols: 4, game: "", tiles: [{ ...key(id + "t"), label: name }], ...more });
  me.send({ t: "save", pages: [p("a", "Eins"), p("b", "Zwei"), p("c", "Drei"), p("t", "Tablet", { board: "Tablet" })] }); await wait(300);
  const ready = async page => { await page.waitForFunction(() => opened); await page.waitForTimeout(150); await page.evaluate(() => { for (const d of [note, language]) { d.close(); d.showModal = () => { }; } }); };
  const open = async (host, options) => { const page = await (await b.newContext({ locale: "de-DE", ...options })).newPage(); page.setDefaultTimeout(6000); page.on("pageerror", e => errors.push(e.message)); await page.addInitScript(() => { try { localStorage["later driver"] = 1; } catch { } }); await page.goto(`http://${host}:7619/?t=${token}`); await ready(page); return page; };
  const at = page => page.evaluate(() => [document.querySelector("#tabs [aria-current]").textContent, panel]), settings = async page => { await page.evaluate(() => { section = "open"; openPanel("settings"); }); await page.waitForSelector("#panel >> text=Zuerst zeigen"); };
  /** Another app for some seconds: a browser under test is never hidden, so it is told. */
  const away = (page, seconds = 0) => page.evaluate(async s => { let hidden = true; Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden }); const real = Date.now; document.dispatchEvent(new Event("visibilitychange")); Date.now = () => real() + s * 1000; hidden = false; document.dispatchEvent(new Event("visibilitychange")); Date.now = real; }, seconds);

  // ---- the phone ----
  const phone = await open(ip, devices["iPhone 11"]); assert.deepEqual(await at(phone), ["Eins", ""]);
  await settings(phone); if (shots) await phone.screenshot({ path: shots + "/oeffnen.png" }); await away(phone); assert.deepEqual(await at(phone), ["Eins", ""], "die Einstellungen sind zu");
  await phone.evaluate(() => goTo(2)); await away(phone); assert.deepEqual(await at(phone), ["Eins", ""], "wieder am Anfang");
  const choose = async (label, value) => { await settings(phone); await phone.locator("#panel label", { hasText: label }).locator("select").selectOption(value); };
  await choose("Zuerst zeigen", "b"); await away(phone); assert.deepEqual(await at(phone), ["Zwei", ""], "die gewählte Seite"); await phone.evaluate(() => goTo(0)); await phone.reload(); await ready(phone); assert.deepEqual(await at(phone), ["Zwei", ""], "auch ganz neu geöffnet");
  assert.deepEqual(await phone.evaluate(() => { section = "open"; openPanel("settings"); return [...document.querySelectorAll("#panel select")][0].options.length; }), 5, "Seiten von anderen Dashboards stehen nicht zur Wahl");
  await choose("Zuerst zeigen", "last"); await phone.evaluate(() => goTo(2)); await settings(phone); await away(phone); assert.deepEqual(await at(phone), ["Drei", ""], "die letzte Seite, ohne Einstellungen"); await phone.reload(); await ready(phone); assert.deepEqual(await at(phone), ["Drei", ""]);
  await choose("Zuerst zeigen", ""); await choose("aus einer anderen App", "60"); await phone.evaluate(() => { closePanel(); goTo(1); }); await away(phone, 30); assert.deepEqual(await at(phone), ["Zwei", ""], "nur kurz weg"); await away(phone, 61); assert.deepEqual(await at(phone), ["Eins", ""], "länger weg");
  await choose("aus einer anderen App", "-1"); await phone.evaluate(() => { closePanel(); goTo(1); }); await away(phone, 9999); assert.deepEqual(await at(phone), ["Zwei", ""], "nie"); await choose("aus einer anderen App", "0");
  // Whoever is in the middle of something stays there.
  await phone.evaluate(() => { closePanel(); goTo(1); editing = true; draw(); }); await away(phone, 99); assert.deepEqual(await at(phone), ["Zwei", ""], "beim Bearbeiten"); await phone.evaluate(() => { editing = false; draw(); pasteTab(); }); await away(phone, 99); assert.deepEqual(await at(phone), ["Zwei", "tab"], "beim Einfügen von einem Code");
  await settings(phone); await phone.evaluate(() => { const i = Object.assign(document.createElement("input"), { type: "file" }); i.onclick = e => e.preventDefault(); $("scroll").append(i); i.click(); }); await away(phone, 99); assert.deepEqual(await at(phone), ["Zwei", "settings"], "beim Auswählen von einem Bild"); await away(phone); assert.deepEqual(await at(phone), ["Eins", ""]);
  // The chosen page is gone: the first one. A page of a running game comes first, unless that is switched off.
  await choose("Zuerst zeigen", "c"); await phone.evaluate(() => { pages = pages.filter(p => p.id !== "c"); save(); goTo(1); }); await until(() => config().Pages.length === 3, "Seite gelöscht"); await away(phone); assert.deepEqual(await at(phone), ["Eins", ""]);
  const game = on => phone.evaluate(on => { pages[1].game = "Roblox"; state.games = ["Roblox"]; opens.game = on; goTo(0); }, on); await game(true); await away(phone); assert.deepEqual(await at(phone), ["Zwei", ""], "Seite vom Spiel"); await game(false); await away(phone); assert.deepEqual(await at(phone), ["Eins", ""]);
  ok("Handy: öffnet mit dem Startbildschirm oder der gewählten Seite, nie mit den Einstellungen; wer gerade etwas macht, bleibt dort");

  // ---- the PC ----
  const pc = await open("127.0.0.1", { viewport: { width: 1180, height: 800 } }); assert.deepEqual(await at(pc), ["Eins", ""], "ohne verbundenes Handy auch nicht die Einstellungen");
  await settings(pc); assert.equal(await pc.locator("#panel >> text=aus einer anderen App").count(), 0); await away(pc, 99); assert.deepEqual(await at(pc), ["Eins", "settings"], "am PC verdeckt nur ein anderes Fenster");
  assert.equal((await fetch(`http://127.0.0.1:7619/home?t=falsch`, { method: "POST" })).status, 401);
  if (exe) { windows(exe, "--again"); // any word, or it would offer to install itself
    await until(async () => (await at(pc))[1] === "", "zweiter Start zeigt den Startbildschirm", 25000); assert.deepEqual(await at(pc), ["Eins", ""]); }
  ok("PC: normal geöffnet kommt der Startbildschirm, auch wenn das Fenster noch in den Einstellungen offen war" + (exe ? "" : " (zweiter Start nicht geprüft)"));
  assert.deepEqual(errors, []);
});
