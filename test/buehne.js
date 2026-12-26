// The overlays for the stream: their addresses, what may reach them, alerts one after the other, goal, countdown with scene, counter, wheel, frame, social bar and a poll in the chat.
// Usage: node test/buehne.js <lan-ip> [screenshot-folder]. s1xdeck must run with S1XDECK_TWITCH=ws://127.0.0.1:7701, a real OBS must not.
const assert = require("assert"), fs = require("fs"), http = require("http"), path = require("path"), { chromium } = require("playwright"), { data, config, wait, ok, until, run, key } = require("./env.js"), [, , ip, shots] = process.argv, token = config().Token;
const { wsServer } = require(path.join(path.dirname(require.resolve("playwright-core/package.json", { paths: [require.resolve("playwright")] })), "lib/utilsBundle.js"));
const rooms = new Set(), twitch = new wsServer({ port: 7701, host: "127.0.0.1" });
twitch.on("connection", c => c.on("message", d => { for (const l of String(d).split("\r\n")) if (l.startsWith("JOIN #tester")) { rooms.add(c); c.send(":tmi 366 x #tester :End\r\n"); } }));
const say = (login, text) => { for (const c of rooms) c.send(`@color=#ff0000;display-name=${login};emotes= :${login}!${login}@${login}.tmi.twitch.tv PRIVMSG #tester :${text}\r\n`); };
/** What a server answers when somebody asks with this host and origin. upgrade: as a WebSocket. */
const ask = (host, url, headers = {}, upgrade = false) => new Promise((done, fail) => {
  const q = http.get({ host, port: 7619, path: url, headers: { ...headers, ...(upgrade ? { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": "MDEyMzQ1Njc4OWFiY2RlZg==" } : {}) } }, r => { r.resume(); done(r.statusCode); });
  q.on("upgrade", (r, s) => { s.destroy(); done(101); }); q.on("error", fail);
});

run(async me => {
  const obs = require("./fakeobs.js")([]), before = config(), b = await chromium.launch({ args: ["--no-proxy-server", "--autoplay-policy=no-user-gesture-required"] }), errors = [], made = [], tell = (what, more) => me.send({ t: "stage", do: what, ...more });
  const list = () => me.stage.list, of = id => list().find(o => o.id === id), add = async (kind, look) => { delete me.stageadded; tell("add", { kind, look }); await until(() => me.stageadded && of(me.stageadded.id), "angelegt: " + kind); made.push(me.stageadded.id); return me.stageadded.id; };
  const show = async (id, width = 1000, height = 500) => { const p = await b.newPage({ viewport: { width, height } }); p.setDefaultTimeout(6000); p.on("pageerror", e => errors.push(e.message)); p.on("dialog", d => { errors.push("Code lief: " + d.message()); d.dismiss(); }); await p.goto(of(id).url); await p.waitForSelector(".stage", { state: "attached" }); return p; };
  const picture = async (p, name) => { if (shots) await p.screenshot({ path: `${shots}/buehne-${name}.png` }); }, press = id => me.send({ t: "press", id }), stage = (id, name, mode, row = 0) => key(id, { type: "stage", name, mode, row });
  try {
    await until(() => me.stage && me.state.obs.connected, "OBS");
    for (const o of list().filter(o => o.look.name.startsWith("Prüfung"))) tell("delete", { id: o.id });

    // ---- who may see them ----
    const evil = '<img src=x onerror=alert(1)>', goal = await add("goal", { title: evil, what: "own", goal: 50, size: 9999, color: "red;}", back: "quatsch", name: "Prüfung" }), way = new URL(of(goal).url);
    assert.deepEqual([way.hostname, way.search, of(goal).url.includes(token), of(goal).look.size, of(goal).look.color, of(goal).look.back], ["127.0.0.1", "", false, 160, "", "dark"], "Adresse ohne Schlüssel, Unsinn abgelehnt");
    for (const url of ["/overlay", "/song", "/numbers", "/lyrics", way.pathname]) {
      assert.equal(await ask("127.0.0.1", url), 200, url + " auf diesem PC"); assert.equal(await ask(ip, url), 404, url + " aus dem Netz"); assert.equal(await ask(ip, `${url}?t=${token}`), 404, url + " aus dem Netz, auch mit Schlüssel");
      assert.equal(await ask("127.0.0.1", url, { Host: "boese.example:7619" }), 404, url + " unter fremdem Namen");
    }
    assert.equal(await ask("127.0.0.1", "/ows?w=chat", { Origin: "http://127.0.0.1:7619" }, true), 101, "eigene Seite");
    assert.equal(await ask("127.0.0.1", "/ows?w=chat", { Origin: "https://boese.example" }, true), 404, "fremde Webseite im Browser hört nicht mit"); assert.equal(await ask(ip, "/ows?w=chat", {}, true), 404, "aus dem Netz"); assert.equal(await ask("127.0.0.1", "/ows?w=chat", { Host: "boese.example:7619" }, true), 404, "fremder Name");
    assert.equal(await new Promise(done => { new WebSocket("ws://127.0.0.1:7619/ws").onclose = e => done(e.code); }), 4401, "Steuern geht nicht ohne Schlüssel"); assert.equal(await ask("127.0.0.1", "/o-media/" + encodeURIComponent("../config.json")), 404, "keine anderen Dateien");
    // TikTok LIVE Studio puts the page into a frame of its own. The deck itself never lets itself be put into one.
    const framed = async url => (await fetch("http://127.0.0.1:7619" + url)).headers.get("x-frame-options"); assert.deepEqual([await framed("/lyrics"), await framed(way.pathname), await framed("/")], [null, null, "DENY"]);
    ok("Adressen: ohne Schlüssel, nur von diesem PC, keine fremde Webseite, nichts zu steuern");

    // ---- goal: moves with the button, words stay words ----
    const g = await show(goal, 900, 170); assert.equal(await g.locator(".st-goal .top b").first().innerText(), evil); assert.equal(await g.locator("img").count(), 0);
    assert.equal(await g.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgba(0, 0, 0, 0)", "durchsichtig");
    const alerts = await add("alerts"), clock = await add("countdown", { minutes: .1, scene: "Spiel", text: "Bin gleich wieder da" }), counter = await add("counter", { rows: [{ label: "Siege", rule: "win" }, { label: "Niederlagen", rule: "loss" }, { label: "Serie", rule: "streak" }, { label: "Tode", rule: "plain" }] });
    const wheel = await add("wheel", { seconds: 2, rows: [{ text: "Rot" }, { text: "Blau", color: "#2563eb" }, { text: evil }] }), poll = await add("poll", { question: "Welches Spiel?", rows: [{ text: "Roblox" }, { text: "Minecraft" }], seconds: 15 }), social = await add("social", { seconds: 3, rows: [{ site: "tiktok", text: "@eins" }, { site: "boese", text: "@zwei" }] }), frame = await add("frame", { style: "neon", text: "Ich" }), last = await add("last");
    me.send({ t: "save", pages: [{ id: "b", name: "B", cols: 4, game: "", tiles: [stage("ziel", goal, "plus", 20), stage("weg", goal, "minus", 5), stage("sieg", counter, "plus", 0), stage("pleite", counter, "plus", 1), stage("doch", counter, "minus", 0), stage("tod", counter, "plus", 3), stage("null", counter, "resetall"), stage("rad", wheel, "spin"), stage("umfrage", poll, "toggle"), stage("pause", clock, "toggle"), stage("raid", alerts, "raid"), stage("fehlt", "gibt-es-nicht", "plus")] }] }); await wait(300);
    press("ziel"); press("ziel"); press("weg"); await until(() => of(goal).data.now === 35, "35"); await until(async () => await g.locator(".st-goal .top b").last().innerText() === "35 / 50", "im Bild"); await until(async () => /scaleX\(0\.7\)/.test(await g.locator(".st-bar i").getAttribute("style")), "Balken");
    tell("value", { id: goal, value: 50 }); await until(async () => await g.locator(".st-full").count() === 1, "geschafft"); assert(await g.evaluate(() => { const r = document.querySelector(".st-card").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; }), "riesige Schrift bleibt trotzdem im Bild"); await picture(g, "ziel");
    press("fehlt"); await until(() => me.toasts.some(t => t.includes("gibt es nicht mehr")), "klare Meldung"); ok("Ziel: zählt per Knopf, der Balken läuft mit, HTML bleibt Text");

    // ---- alerts: one after the other, never on top of each other ----
    tell("set", { id: alerts, look: { seconds: 2, types: [{ type: "raid", text: "{name} kommt mit {amount}", least: 1 }, { type: "bits", on: false }] } }); await until(() => of(alerts).look.seconds === 2, "2 Sekunden"); assert.equal(of(alerts).look.types.length, 6, "alle Arten bleiben");
    const a = await show(alerts, 1000, 460); await a.evaluate(() => { window.most = 0; window.words = []; new MutationObserver(() => { const all = document.querySelectorAll(".st-alert"); most = Math.max(most, all.length); for (const e of all) if (!e.seen) { e.seen = true; words.push(e.innerText); } }).observe(document.body, { childList: true, subtree: true }); });
    press("raid"); tell("test", { id: alerts, type: "follow" }); tell("test", { id: alerts, type: "bits" }); tell("test", { id: alerts, type: "sub" });
    // A name can hold whatever a stranger likes. It goes in through the same door as those of Twitch.
    await until(() => a.evaluate(() => words.length >= 1), "erster"); await wait(300); await picture(a, "alert");
    await a.evaluate(evil => card.event({ type: "gift", name: evil, amount: 3, item: "<b>Rose</b>", text: "<script>alert(2)</script>" }), evil);
    await until(() => a.evaluate(() => words.length === 4), "vier, der ausgeschaltete fehlt", 14000); const [words, most] = await a.evaluate(() => [words, most]);
    assert.equal(most, 1, "nie übereinander"); assert.match(words[0], / kommt mit \d+/); assert.match(words[1], /folgt jetzt!/); assert(words[3].includes(evil) && words[3].includes("<b>Rose</b>") && words[3].includes("<script>"), words[3]); assert.equal(await a.locator(".st-alert img, .st-alert b, .st-alert script").count(), 0);
    // Own picture: only what an overlay uses can be fetched.
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"), { file } = await (await fetch(`http://127.0.0.1:7619/upload?t=${token}&name=alert.png`, { method: "POST", body: png })).json();
    assert.equal(await ask("127.0.0.1", "/o-media/" + file), 404, "noch in keinem Overlay"); tell("set", { id: alerts, look: { types: [{ type: "follow", image: file }] } }); await until(async () => await ask("127.0.0.1", "/o-media/" + file) === 200, "eigenes Bild");
    // A saved deck brings them along with their files, and the buttons still find them.
    const deck = await (await fetch(`http://127.0.0.1:7619/deck?t=${token}`)).blob(); tell("delete", { id: alerts }); await until(() => !of(alerts), "weg"); assert((await fetch(`http://127.0.0.1:7619/deck?t=${token}`, { method: "POST", body: deck })).ok); await until(() => of(alerts)?.look.types[0].image, "mit dem Deck zurück"); assert.equal(await ask("127.0.0.1", "/o-media/" + encodeURIComponent(of(alerts).look.types[0].image)), 200);
    ok("Alerts: vier nacheinander, nie übereinander, ausgeschaltete fehlen, fremde Namen bleiben Text, eigenes Bild, im gespeicherten Deck dabei");

    // ---- counter ----
    const c = await show(counter, 520, 320), values = () => c.locator(".st-rows b").allInnerTexts();
    for (const id of ["sieg", "sieg", "sieg", "doch", "tod"]) press(id); await until(() => String(of(counter).data.values) === "2,0,2,1", "Siege und Serie: " + of(counter).data.values);
    press("pleite"); await until(() => String(of(counter).data.values) === "2,1,0,1", "Niederlage beendet die Serie"); press("doch"); press("doch"); press("doch"); await until(async () => String(await values()) === "0,1,0,1", "nie unter null"); await picture(c, "zaehler");
    assert.deepEqual(config().StageData[counter], [0, 1, 0, 1], "bleibt nach dem Neustart"); press("null"); await until(async () => String(await values()) === "0,0,0,0", "alles auf null"); ok("Zähler: Sieg, Niederlage, Serie, nie unter null, gespeichert");

    // ---- wheel ----
    const w = await show(wheel, 700, 700); assert(await w.locator(".st-wheel").isHidden(), "unsichtbar, bis es sich dreht"); me.toasts = []; press("rad"); await w.waitForSelector(".st-wheel"); press("rad"); await until(() => me.toasts.some(t => t.includes("dreht sich noch")), "nur einmal zugleich");
    const won = await w.locator(".st-win").innerText(); await until(() => of(wheel).data.result === won, "Handy kennt das Ergebnis: " + won); await picture(w, "rad");
    // The field under the arrow is the one that was announced.
    assert.equal(await w.evaluate(() => { const r = document.querySelector(".st-wheel").getBoundingClientRect(), up = document.querySelector(".st-win"); up.style.pointerEvents = "none"; const e = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height * .17).find(e => e.tagName === "path"), all = [...document.querySelectorAll(".st-disc path")]; return document.querySelectorAll(".st-disc text")[all.indexOf(e)].textContent; }), won, "Pfeil zeigt auf das Feld"); ok("Glücksrad: dreht sich, der Pfeil zeigt auf das Ergebnis, auch am Handy zu sehen");

    // ---- countdown, then the scene ----
    obs.scenes.Spiel = []; const t = await show(clock, 1400, 420); assert(await t.locator(".st-card").isHidden(), "unsichtbar, solange er nicht läuft"); press("pause"); await t.waitForSelector("text=Bin gleich wieder da"); assert.match(await t.locator(".st-time b").innerText(), /^0:0[4-6]$/); await picture(t, "countdown");
    assert.equal(obs.onAir, "Szene"); await until(() => obs.onAir === "Spiel", "Szene gewechselt", 9000); await t.waitForSelector("text=Gleich geht’s los!"); press("pause"); await wait(200); press("pause"); await t.waitForSelector("text=0:0", { state: "hidden" }).catch(() => { }); ok("Countdown: läuft ab und wechselt danach die Szene");

    // ---- poll in the chat ----
    me.send({ t: "chat", on: true, twitch: "tester" }); await until(() => rooms.size, "Live-Chat verbunden", 15000); const u = await show(poll, 680, 620); assert(await u.locator(".st-card").isHidden()); press("umfrage"); await u.waitForSelector("text=Welches Spiel?");
    for (const [who, text] of [["anna", "1"], ["ben", "!2"], ["carla", "2"], ["anna", "2"], ["dirk", "3"], ["emma", "2 finde ich gut"], ["fred", "0"]]) say(who, text); await until(() => String(of(poll).data.votes) === "0,3", "jeder zählt einmal, die letzte Wahl gilt: " + of(poll).data.votes);
    await until(async () => /100 %/.test(await u.locator(".answer").last().innerText()), "im Bild"); await picture(u, "umfrage"); press("umfrage"); await until(() => of(poll).data.done && !of(poll).data.on, "beendet"); await u.waitForSelector(".best"); say("spaet", "1"); await wait(600); assert.deepEqual(of(poll).data.votes, [0, 3], "danach zählt nichts mehr"); ok("Umfrage: Zuschauer stimmen im Chat ab, jeder einmal, Ergebnis live");
    // The chat overlay itself, with the same strangers.
    const chat = await b.newPage(); chat.on("dialog", d => { errors.push("Code lief im Chat"); d.dismiss(); }); await chat.goto("http://127.0.0.1:7619/overlay"); say("boese", evil); await chat.waitForSelector("text=onerror"); assert.equal(await chat.locator('img[src="x"]').count(), 0); ok("Chat-Overlay ohne Schlüssel: neue Nachrichten kommen an, Code bleibt Text");

    // ---- social, frame, last ----
    const s = await show(social, 760, 130); await s.waitForSelector("text=@eins"); await picture(s, "social"); await s.waitForSelector("text=@zwei", { timeout: 6000 }); assert.equal(of(social).look.rows[1].site, "twitch", "unbekannte Seite abgelehnt"); const f = await show(frame, 640, 360); assert.equal(await f.locator(".st-frame.neon span").innerText(), "Ich"); await picture(f, "rahmen"); assert.equal(await (await show(last, 900, 240)).locator(".st-last > div").count(), 3); ok("Social-Leiste wechselt, Rahmen und letzte Personen da");

    // ---- into OBS, and addresses from before ----
    obs.onAir = "Szene"; tell("obs", { id: goal }); await until(() => obs.inputs.some(i => i.settings.url === of(goal).url), "in OBS"); const source = obs.inputs.find(i => i.settings.url === of(goal).url); assert.equal(source.kind, "browser_source"); assert.deepEqual([source.settings.width, source.settings.height], [900, 170]);
    obs.inputs.push({ name: "s1xdeck Chat", kind: "browser_source", settings: { url: `http://127.0.0.1:7619/overlay?t=${token}` }, filters: [] }); for (const c of obs.clients) c.close?.(); await until(() => obs.inputs.find(i => i.name === "s1xdeck Chat").settings.url === "http://127.0.0.1:7619/overlay", "alter Schlüssel verschwindet aus OBS", 15000); ok("In OBS mit einem Klick, alte Adressen mit Schlüssel werden ersetzt");

    // ---- TikTok LIVE Studio: the address with a dot in it, and the page of the website around it ----
    const live = await b.newPage({ viewport: { width: 900, height: 170 } }); live.on("pageerror", e => errors.push(e.message)); await live.goto(of(goal).url + "#tiktok.studio"); await live.waitForSelector(".st-goal"); const site = path.join(__dirname, "../site/public");
    await live.route("https://s1xdeck.pages.dev/**", r => { const u = new URL(r.request().url()); return r.fulfill(u.pathname === "/live" ? { contentType: "text/html", body: fs.readFileSync(site + "/live.html", "utf8") } : { contentType: "text/javascript", body: fs.readFileSync(site + "/live.js", "utf8") }); });
    await live.context().grantPermissions(["local-network-access"], { origin: "https://s1xdeck.pages.dev" }).catch(() => { }); await live.goto("https://s1xdeck.pages.dev/live?o=" + encodeURIComponent(way.pathname)); await live.frameLocator("iframe").locator(".st-goal").waitFor(); await picture(live, "https");
    await live.goto("https://s1xdeck.pages.dev/live?o=" + encodeURIComponent("/?t=x")); await wait(600); assert.equal(await live.locator("iframe").count(), 0, "nur Overlays, nicht das Deck"); await live.close(); ok("TikTok LIVE Studio: Adresse mit Punkt und Ersatz-Adresse mit https zeigen dasselbe Overlay");

    // ---- settings on the PC: change it and see it at once ----
    const pc = await b.newPage({ viewport: { width: 1180, height: 860 } }); pc.setDefaultTimeout(6000); pc.on("pageerror", e => errors.push(e.message)); pc.on("dialog", d => d.accept()); await pc.goto(`http://127.0.0.1:7619/?t=${token}`); await pc.waitForFunction(() => state && pages.length && stage.list.length); await pc.evaluate(id => { for (const d of [note, language]) { d.close(); d.showModal = () => { }; } section = "stage"; stageOpen = id; openPanel("settings"); }, goal);
    await pc.selectOption("select:has(option[value=ring])", "ring"); await pc.waitForSelector(".stagebox .st-ring"); await until(async () => await g.locator(".st-ring").count() === 1, "Overlay zieht mit"); await picture(pc, "einstellungen"); await pc.click("text=Overlay löschen"); await until(() => !of(goal), "gelöscht"); assert.equal(config().StageData?.[goal], undefined); await pc.waitForSelector("text=Neues Overlay"); ok("Einstellungen: Änderung sofort in Vorschau und Stream, löschen räumt auf");
    assert(!me.all.includes('"DiscordSecret"')); assert.deepEqual(errors, []);
  } finally { for (const id of made) tell("delete", { id }); const c = before.Chat; me.send({ t: "chat", on: false, twitch: c?.Twitch ?? "", youtube: c?.YouTube ?? "", tiktok: c?.TikTok ?? "" }); await wait(300); if (c?.On) me.send({ t: "chat", ...{ on: true, twitch: c.Twitch, youtube: c.YouTube, tiktok: c.TikTok } }); await b.close(); await obs.close(); twitch.close(); }
});
