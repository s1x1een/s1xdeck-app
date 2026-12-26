// The displays: what they show and in which order, the one in the stream, the countdown, how long it is live and recording, saved overlays.
// Usage: node test/anzeige.js [screenshot-folder]. s1xdeck must run, a real OBS must not.
const assert = require("assert"), { chromium } = require("playwright"), { config, wait, ok, until, run, key } = require("./env.js"), [, , shots] = process.argv, token = config().Token;

run(async me => {
  const obs = require("./fakeobs.js")([]), before = config(), look = m => me.send({ t: "look", ...m }), b = await chromium.launch({ args: ["--no-proxy-server"] }), errors = [];
  const open = async (path, viewport) => { const p = await (await b.newContext({ locale: "de-DE", viewport })).newPage(); p.setDefaultTimeout(6000); p.on("pageerror", e => errors.push(e.message)); await p.goto(`http://127.0.0.1:7619${path}?t=${token}`); return p; };
  try {
    // ---- chosen, put in order, stored ----
    look({ screen: "clock,quatsch,live,live,net", stream: "" }); await until(() => me.state.screen.shows === "clock,live,net", "nur Bekanntes, jedes einmal, in dieser Reihenfolge: " + me.state.screen.shows);
    const pc = await open("/", { width: 1180, height: 860 }); await pc.waitForFunction(() => state && pages.length); await pc.evaluate(() => { for (const d of [note, language]) { d.close(); d.showModal = () => { }; } closePanel(); openPanel("settings", "overlays"); section = "overlays"; drawSettings(true); });
    await pc.click('[aria-label="Internet (laden und senden) nach vorn"]'); await until(() => config().Screen === "clock,net,live", "umsortiert: " + config().Screen);
    await pc.locator('[aria-label="Uhrzeit löschen"]').first().click(); await until(() => config().Screen === "net,live", "gelöscht"); await pc.locator("text=+ Countdown").first().click(); await until(() => config().Screen === "net,live,timer", "dazu");
    await pc.locator("text=+ Live seit").last().click(); await until(() => config().Stream === "live", "eigene Auswahl für den Stream");
    // The design: checked by the PC, shown as an example at once.
    look({ screenbar: { column: true, strong: 5, when: "game" }, streambar: { look: "color", fill: "#2563eb", size: 99, when: "nie" } });
    await until(() => me.state.screen.bar.column && me.state.stream.bar.look === "color", "Design"); assert.deepEqual([me.state.screen.bar.strong, me.state.screen.bar.when, me.state.stream.bar.size, me.state.stream.bar.when, me.state.look.bar.column], [20, "game", 32, "", false]);
    await until(async () => await pc.locator(".preview .nums.column").count() === 1, "Vorschau untereinander"); assert.deepEqual(await pc.locator(".preview .nums").last().locator("b").allInnerTexts(), ["1:24:07"]);
    if (shots) { await pc.locator(".preview").first().scrollIntoViewIfNeeded(); await pc.screenshot({ path: shots + "/anzeige-einstellungen.png" }); }
    ok("Anzeigen: auswählen, umsortieren, löschen, Design mit Vorschau, Unsinn abgelehnt");

    // ---- in the stream: only while live, seconds run by themselves ----
    look({ stream: "live,rec,timer,lost", streambar: { look: "dark", size: 22, when: "live" } });
    const stream = await open("/numbers", { width: 1200, height: 700 }), seen = () => stream.locator(".nums b").allInnerTexts(); await until(() => me.state.obs.connected, "OBS");
    await wait(300); assert.deepEqual(await seen(), []);
    Object.assign(obs, { live: true, since: Date.now() - 3725e3, records: Date.now() - 62e3, frames: 20000, skipped: 500 }); obs.event();
    await until(async () => /^1:02:0[5-9]$/.test((await seen())[0]) && /^0:01:0[2-9]$/.test((await seen())[1]) && (await seen())[2] === "2,5 %", "Stream und Aufnahme"); assert.equal((await seen()).length, 3, "kein Countdown, wenn keiner läuft");
    const [first] = await seen(); await wait(1100); assert.notEqual((await seen())[0], first, "läuft jede Sekunde weiter"); if (shots) await stream.screenshot({ path: shots + "/anzeige-stream.png" });
    assert.equal(await stream.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgba(0, 0, 0, 0)", "durchsichtig");

    // ---- countdown ----
    const button = (id, mode, minutes) => key(id, { type: "timer", mode, minutes });
    me.send({ t: "save", pages: [{ id: "c", name: "C", cols: 4, game: "", tiles: [button("start", "toggle", 5), button("more", "more", 1), button("stop", "off", 1), button("neu", "on", .1), { ...key("show"), widget: "timer" }, { ...key("rec"), widget: "rec" }] }] }); await wait(300);
    const press = id => me.send({ t: "press", id });
    press("start"); await until(() => me.state.timer > 295 && me.state.timer <= 300, "5 Minuten"); await until(async () => /^4:5\d$/.test((await seen())[2]), "im Stream: " + await seen());
    press("more"); await until(() => me.state.timer > 350, "eine dazu"); press("start"); await until(() => me.state.timer == null, "noch einmal stoppt");
    press("neu"); await until(() => me.state.timer > 0 && me.state.timer <= 6, "neu"); await pc.evaluate(() => { closePanel(); goTo(0); }); await until(async () => /^0:0\d$/.test(await pc.locator(".tile >> nth=4 >> .value").innerText()), "Kachel"); assert.match(await pc.locator(".tile >> nth=5 >> .value").innerText(), /^0:01:\d\d$/);
    await until(() => me.state.timer === 0, "bei null bleibt er stehen", 9000); press("stop"); await until(() => me.state.timer == null, "weg");
    obs.live = false; obs.event(); await until(async () => !(await seen()).length, "nicht mehr live, nichts mehr zu sehen");
    ok("Anzeige im Stream: Live-Zeit, Aufnahme, verlorene Bilder und Countdown laufen sekundengenau, nur wenn live");

    // ---- saved overlays carry it, older ones leave it alone ----
    look({ stream: "clock,play", streambar: { when: "", gap: 7 } }); await until(() => me.state.stream.shows === "clock,play", "gesetzt"); me.send({ t: "overlays", do: "save", name: "Mit Stream" }); await until(() => me.state.overlays.now === "Mit Stream", "gespeichert");
    me.send({ t: "overlays", do: "code", name: "Mit Stream" }); await until(() => me.overlaycode, "Code"); look({ stream: "", streambar: { gap: 30 } }); await until(() => me.state.stream.shows === "" && me.state.overlays.now === "", "geändert");
    me.send({ t: "overlays", do: "add", code: me.overlaycode.code }); await until(() => me.state.overlays.list.includes("Mit Stream 2"), "aus dem Code"); me.send({ t: "overlays", do: "load", name: "Mit Stream 2" }); await until(() => me.state.stream.shows === "clock,play" && me.state.stream.bar.gap === 7, "wieder da");
    for (const name of ["Mit Stream", "Mit Stream 2"]) me.send({ t: "overlays", do: "delete", name });
    ok("Gespeicherte Overlays enthalten auch die Anzeige im Stream, als Code ebenso");
    assert.deepEqual(errors, []);
  } finally {
    const { Screen, Stream, ScreenStyle, StreamStyle } = before, plain = s => s && Object.fromEntries(Object.entries(s).map(([k, v]) => [k[0].toLowerCase() + k.slice(1), v])), usual = { oneLine: false, color: "", symbols: "", fill: "", font: "", numbers: true, column: false, strong: 100, when: "", round: 9, gap: 12 };
    look({ screen: Screen ?? "", stream: Stream ?? "", screenbar: plain(ScreenStyle) ?? { ...usual, look: "dark", size: 14, icons: false }, streambar: plain(StreamStyle) ?? { ...usual, look: "dark", size: 22, icons: true, gap: 18, round: 12 } }); await wait(300); await obs.close().catch(() => { });
  }
});
