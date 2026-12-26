// The deck as of version 1.3: big settings, moving tabs, swiping, scenes, mixer, choosing with a tap or right click, names, limits, code, cable, picture.
// Usage: node test/deck.js <lan-ip> [part …]. s1xdeck must run with S1XDECK_ADB=<path of test/fakeadb.cmd>; OBS with the scenes of test/obs.js.
const fs = require("fs"), path = require("path"), assert = require("assert"), { chromium, devices } = require("playwright");
const { data, config, wait, ok, until, connect, run, key } = require("./env.js"), [, , ip, ...only] = process.argv, token = config().Token, home = path.join(data, "../../..");

run(async me => {
  const b = await chromium.launch({ args: ["--no-proxy-server"] }), errors = [];
  const open = async (host, options, where = "/", hash = "") => {
    const p = await (await b.newContext({ locale: "de-DE", ...options })).newPage();
    p.setDefaultTimeout(5000);
    p.on("pageerror", e => errors.push(e.message));
    await p.addInitScript(() => { try { localStorage["later driver"] = 1; } catch { } });
    await p.goto(`http://${host}:7619${where}?t=${token}${hash}`);
    await p.waitForFunction(() => state && pages.length);
    return p;
  };
  const press = (id, more) => ({ ...key(id, more), label: id });
  me.send({ t: "save", pages: [
    { id: "one", name: "Eins", cols: 4, game: "", tiles: [{ ...press("any", { type: "scene", name: "" }), w: 2 }, { ...press("pause", { type: "scene", name: "Pause" }), x: 2, w: 2 }, { ...key("cpu"), y: 1, widget: "cpu" },
      { ...key("sc"), y: 2, w: 4, h: 2, widget: "scenes" }] },
    { id: "ton", name: "Zwei", cols: 4, game: "", tiles: [{ ...key("mx"), w: 4, h: 4, widget: "mixer" }] }, { id: "pc", name: "Drei", cols: 4, game: "", tiles: [{ ...key("ram"), widget: "ram" }] }] });
  await wait(400);
  const pc = await open("127.0.0.1", { viewport: { width: 1180, height: 780 } }), phone = await open(ip, devices["Pixel 7"]), cdp = await phone.context().newCDPSession(phone);
  await pc.evaluate(() => { closePanel(); draw(); });
  const touch = async (from, to, hold = 0, steps = 8) => {
    const at = i => [{ x: from.x + (to.x - from.x) * i / steps, y: from.y + (to.y - from.y) * i / steps }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
    await wait(hold);
    for (let i = 1; i <= steps; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(i) }); await wait(20); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const middle = async (p, s) => { const r = await p.locator(s).first().boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, tabs = p => p.locator("#tabs button").allTextContents();

  const parts = {
    /** Every part of the settings, both languages, on five screens: words sit in the middle of their button and nothing sticks out. */
    async settings() {
      const wrong = () => {
        const bad = [];
        if (document.documentElement.scrollWidth > innerWidth || $("scroll").scrollWidth > $("scroll").clientWidth + 1) bad.push("zu breit");
        for (const e of $("panel").querySelectorAll(".btn, .main, .seg button, nav button")) {
          const r = e.getBoundingClientRect(), range = document.createRange();
          const card = e.closest(".stagelist"); // a card with a name and a line of text
          range.selectNodeContents(card ? e : e.querySelector("nav span, span:not(.glyph)") ?? e);
          const t = range.getBoundingClientRect();
          if (!r.width || !e.textContent.trim()) continue;
          if (!card && Math.abs(t.top + t.height / 2 - r.top - r.height / 2) > 3) bad.push("nicht mittig: " + e.textContent);
          if (t.left < r.left - 1 || t.right > r.right + 1 || t.top < r.top - 1 || t.bottom > r.bottom + 1) bad.push("Text ragt heraus: " + e.textContent);
          if (r.right > innerWidth + 1 || r.left < -1) bad.push("Rand: " + e.textContent);
        }
        return bad;
      };
      let n = 0;
      for (const lang of ["de", "en"]) {
        me.send({ t: "look", lang });
        for (const [p, sizes] of [[pc, [[1180, 780], [1000, 700], [760, 700]]], [phone, [[320, 568], [414, 896], [896, 414]]]]) {
          await p.waitForFunction(l => window.eval("lang") === l, lang);
          await p.evaluate(() => { section = ""; openPanel("settings"); });
          const ids = await p.locator("#panel nav button").count();
          for (const [width, height] of sizes) {
            await p.setViewportSize({ width, height });
            for (let i = 0; i < ids; i++) for (const way of i ? [""] : ["wlan", "usb"]) {
              await p.evaluate(([i, way]) => { section = ""; if (way && local) via = way; drawSettings(true); document.querySelectorAll("#panel nav button")[i].click(); for (const d of document.querySelectorAll("#panel details")) d.open = true; }, [i, way]);
              const bad = await p.evaluate(wrong);
              assert.deepEqual(bad, [], `${lang} ${width}x${height} ${await p.textContent("#panel .title")}`);
              n++;
            }
          }
          await p.evaluate(() => { section = ""; closePanel(); draw(); });
        }
      }
      me.send({ t: "look", lang: "de" });
      await pc.setViewportSize({ width: 1180, height: 780 });
      await phone.setViewportSize({ width: 412, height: 839 });
      await until(() => phone.evaluate(() => lang === "de"), "wieder deutsch");
      ok(`Einstellungen: ${n} Ansichten in zwei Sprachen, jeder Text sitzt mittig in seinem Knopf, nichts ragt heraus`);
    },

    async tabs() {
      const from = await middle(pc, '#tabs >> text="Eins"'), to = await middle(pc, '#tabs >> text="Drei"');
      await pc.mouse.move(from.x, from.y); await pc.mouse.down(); await pc.mouse.move(to.x + 30, to.y, { steps: 10 }); await pc.mouse.up();
      assert.deepEqual(await tabs(pc), ["Zwei", "Drei", "Eins"]);
      assert.equal(await pc.textContent("#tabs [aria-current]"), "Eins", "Ziehen wechselt die Seite nicht");
      await until(async () => (await tabs(phone)).join() === "Zwei,Drei,Eins", "Handy zieht nach");
      const a = await middle(phone, '#tabs >> text="Eins"'), c = await middle(phone, '#tabs >> text="Zwei"');
      await touch(a, { x: c.x - 20, y: c.y }, 600);
      assert.deepEqual(await tabs(phone), ["Eins", "Zwei", "Drei"]);
      await until(async () => (await tabs(pc)).join() === "Eins,Zwei,Drei", "PC zieht nach");
      await touch(await middle(phone, '#tabs >> text="Zwei"'), await middle(phone, '#tabs >> text="Zwei"'), 600);
      await phone.tap("#menu >> text=Umbenennen und einstellen"); await phone.waitForSelector('#panel >> text=Seite löschen');
      await phone.click("#panel >> text=Schließen");
      ok("Seiten oben verschieben: Maus und Finger, langes Drücken ohne Ziehen öffnet das Menü der Seite");
      await phone.evaluate(() => goTo(0));
      await touch({ x: 330, y: 700 }, { x: 90, y: 690 });
      assert.equal(await phone.textContent("#tabs [aria-current]"), "Zwei", "nach links wischen");
      await wait(300);
      await touch({ x: 200, y: 300 }, { x: 206, y: 460 });
      assert.equal(await phone.textContent("#tabs [aria-current]"), "Zwei", "senkrecht wechselt nichts");
      await phone.evaluate(() => goTo(2));
      await touch({ x: 90, y: 700 }, { x: 330, y: 690 });
      assert.equal(await phone.textContent("#tabs [aria-current]"), "Zwei", "nach rechts wischen");
      ok("Wischen wechselt die Seite");
    },

    async scenes() {
      await until(() => me.state.obs.connected, "OBS");
      for (const p of [pc, phone]) await p.evaluate(() => goTo(0));
      const scene = name => until(() => me.state.obs.scene === name, "Szene " + name);
      await phone.tap('.scenes button >> text="Spiel"'); await scene("Spiel");
      await phone.waitForSelector('.scenes button[aria-pressed=true] >> text="Spiel"');
      await phone.tap('.tile >> text="pause"'); await scene("Pause");
      await phone.tap('.tile >> text="any"');
      assert.equal(await phone.textContent("#menu [aria-current]"), "Pause");
      await phone.tap('#menu >> text="Spiel"'); await scene("Spiel");
      await pc.click('.tile >> text="pause"', { button: "right" });
      await pc.click('#menu >> text="Pause"'); await scene("Pause");
      await pc.dblclick('.tile >> text="any"', { button: "right" });
      await pc.waitForSelector("#panel >> text=Beim Tippen");
      assert(!await pc.evaluate(() => $("menu").open));
      await pc.evaluate(() => { editing = false; closePanel(); draw(); });
      await touch(await middle(phone, '.tile >> text="pause"'), await middle(phone, '.tile >> text="pause"'), 700);
      await phone.tap('#menu >> text="Spiel"'); await scene("Spiel");
      ok("OBS-Szenen: Liste auf der Seite, fester Knopf, Auswahl beim Drücken, Rechtsklick und langes Drücken; zweimal Rechtsklick bearbeitet");

      await phone.evaluate(() => goTo(1));
      // This test runs without sound of Windows.
      const programs = () => phone.evaluate(() => { const u = update; update = () => { if (state) state.levels = { master: 50, "app:Spotify": 70, ...state.levels }; u(); }; update(); });
      await programs();
      await phone.waitForSelector(".mixer h3 >> text=PC und Programme");
      const strip = phone.locator('.strip[data-key="obs:Mikro"]'), before = me.state.obs.mute.Mikro;
      await strip.locator(".mute").tap();
      await until(() => me.state.obs.mute.Mikro === !before, "stumm");
      await until(async () => await strip.locator(".mute.muted").count() === (before ? 1 : 0), "rot");
      await strip.locator(".mute").tap();
      await until(() => me.state.obs.mute.Mikro === before, "zurück");
      const r = await strip.locator(".track").boundingBox();
      await touch({ x: r.x + r.width / 2, y: r.y + 20 }, { x: r.x + r.width / 2, y: r.y + r.height * .5 });
      await until(() => Math.abs(me.state.levels["obs:Mikro"] - 50) < 4, "Regler auf halb: " + me.state.levels["obs:Mikro"]);
      assert.equal(await phone.textContent("#tabs [aria-current]"), "Zwei", "der Regler blättert nicht um");
      const row = async s => (await phone.locator(s).boundingBox()).y;
      assert(await phone.locator('.desk >> nth=0 >> .strip[data-key^="obs:"]').count() === 0 && await row(".desk >> nth=0") < await row(".desk >> nth=1"), "OBS steht für sich, darunter");
      await phone.evaluate(() => { page().tiles[0].h = 2; draw(); });
      assert.equal(await phone.locator('.strip[data-key^="obs:"]').count(), 0, "klein: erst die Programme");
      await phone.tap('.mixer .seg >> text="OBS"');
      await phone.waitForSelector('.strip[data-key="obs:Mikro"]');
      await phone.evaluate(() => { page().tiles[0].h = 4; draw(); });
      ok("Mischpult: PC und OBS getrennt, Stumm-Knopf und Regler wirken in OBS");

      // Which camera: a tap shows them all, holding switches it on or off. Made up, there is no camera here.
      await phone.evaluate(() => { page().tiles.push({ ...newTile({ label: "Cam", actions: [{ type: "source", name: "Webcam", mode: "toggle" }] }), id: "camera", y: 4 }); window.said = []; const real = ws.send.bind(ws); ws.send = m => { const p = JSON.parse(m); if (["press", "pick"].includes(p.t)) said.push(p); else real(m); };
        const u = update; update = () => { Object.assign(state.obs, { connected: true, cam: "a", view: "small", dcamdev: "b", camSources: ["Webcam"] }); state.cams = [{ id: "a", name: "Logitech", also: "obs-a" }, { id: "b", name: "Elgato", also: "" }, { id: "x", name: "Handy-Cam", also: "" }]; u(); }; draw(); });
      const said = () => phone.evaluate(() => said.splice(0).map(m => [m.t, m.type === "cam" || m.t === "press" ? "" : m.type, m.name ?? m.id, m.mode ?? "", m.on ?? ""].filter(Boolean).join(" ")));
      await phone.tap('.tile >> text="Cam"'); await phone.waitForSelector("#menu[open] >> text=Welche Kamera?");
      assert.deepEqual((await phone.locator("#menu button").allInnerTexts()).slice(1, 4), ["Logitech", "Elgato", "Handy-Cam"], "alle Kameras");
      assert.deepEqual(await said(), [], "tippen schaltet nichts");
      await phone.tap('#menu >> text="Elgato"'); await wait(400);
      assert.deepEqual(await said(), ["pick b camera"], "gewählt");
      await touch(await middle(phone, '.tile >> text="Cam"'), await middle(phone, '.tile >> text="Cam"'), 700);
      await wait(300);
      assert.deepEqual(await said(), ["press camera"], "halten schaltet an oder aus");
      assert.equal(await phone.locator("#menu[open]").count(), 0);
      // The camera mixer: every camera for the stream and for Discord, and how big it is.
      await phone.evaluate(() => { page().tiles = [{ ...newTile({ widget: "cams" }), id: "mix", w: 4, h: 4 }, { ...newTile({ label: "Alt", actions: [{ type: "cam", name: "obs-a" }] }), id: "old", y: 4 }, { ...newTile({ label: "Hin", actions: [{ type: "dcamdev", name: "next" }] }), id: "next", x: 1, y: 4, w: 2 }, { ...newTile({ label: "Voll", actions: [{ type: "view", name: "b", mode: "full" }] }), id: "full", x: 3, y: 4 }]; draw(); });
      await wait(300); const lit = () => phone.locator(".tile.cams [aria-pressed=true]").allInnerTexts();
      assert.deepEqual([(await phone.locator(".tile.cams button").allInnerTexts()).map(t => t.trim()), (await lit()).map(t => t.trim())], [["Logitech", "Elgato", "Handy-Cam", "Klein", "Fullcam", "Reaction", "Aus", "Logitech", "Elgato", "Handy-Cam"], ["Logitech", "Klein", "Elgato"]]);
      assert.deepEqual(await phone.locator(".tile.cams button").evaluateAll(l => l.filter(b => { const r = b.getBoundingClientRect(); return r.height < 40 || r.width < 60 || b.scrollWidth > b.clientWidth + 1; }).map(b => b.textContent)), [], "groß genug für den Finger");
      await phone.tap(".tile.cams >> text=Fullcam"); await phone.tap(".tile.cams button >> nth=1"); await phone.tap(".tile.cams button >> nth=7"); await phone.tap('.tile >> text="Hin"'); await phone.tap('.tile >> text="Voll"');
      assert.deepEqual(await said(), ["pick view now full", "pick b", "pick dcamdev a", "press next", "press full"]);
      assert.deepEqual([await phone.locator(".tile.on").allInnerTexts(), (await phone.locator(".tile:has-text('Hin') .status").innerText())], [["Alt"], "Elgato"], "Knöpfe von früher gelten weiter, der Knopf für Discord sagt, wer dran ist");
      await phone.reload(); await phone.waitForFunction(() => state && pages.length);
      ok("Kamera: tippen zeigt alle Kameras, halten schaltet an und aus; Kamera-Mischpult mit Größe und Discord");
    },

    async lead() {
      await pc.evaluate(() => goTo(0));
      await pc.click(".tile:has(.dial)");
      assert.equal(await pc.textContent("#tabs [aria-current]"), "Drei", "CPU führt zur PC-Seite");
      const other = await open("127.0.0.1", { viewport: { width: 1180, height: 780 } }, "/", "#settings:phone");
      await other.waitForSelector("#panel.big >> text=Dashboards für mehrere Handys");
      assert(!other.url().includes("#"));
      const tabs = pc.context().pages().length;
      await pc.click("#settings"); await pc.waitForSelector("#panel.big nav"); await pc.click("#settings", { force: true }).catch(() => { }); await pc.evaluate(() => { closePanel(); draw(); }); await pc.click("#settings"); await wait(300);
      assert.equal(pc.context().pages().length, tabs, "kein neuer Tab");
      await pc.click("#panel >> text=Schließen");
      ok("Tippen auf eine Anzeige springt zur passenden Seite, Einstellungen bleiben im selben Fenster");
    },

    async names() {
      await until(() => me.state.app.names.join() === "Pixel 7", "Name: " + me.state.app.names);
      const iphone = await open(ip, { ...devices["iPhone 11"], screen: { width: 414, height: 896 } });
      await until(() => me.state.app.names.includes("iPhone 11 / XR"), "iPhone: " + me.state.app.names);
      await iphone.evaluate(() => { section = "phone"; openPanel("settings"); });
      await iphone.fill("label:has-text('Name von diesem Gerät') input", "Mein iPhone");
      await iphone.keyboard.press("Tab");
      await until(() => me.state.app.names.includes("Mein iPhone"), "eigener Name");
      await iphone.context().close();
      await until(() => me.state.app.names.join() === "Pixel 7" && me.state.app.phones === 1, "abgemeldet: " + me.state.app.names);
      ok("Handys mit Namen: Modell erkannt, umbenannt, nach dem Trennen weg");
    },

    async limits() {
      const file = path.join(home, ".claude/settings.json"), was = fs.existsSync(file) ? fs.readFileSync(file) : null, read = () => JSON.parse(fs.readFileSync(file));
      const tell = async (five, week, t = token) => fetch(`http://127.0.0.1:7619/claudelimit?t=${t}`, { method: "POST", body: JSON.stringify({ model: {}, rate_limits: { five_hour: five, seven_day: week } }) }), soon = Math.round(Date.now() / 1000) + 3600;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      try {
        fs.writeFileSync(file, JSON.stringify({ statusLine: { type: "command", command: "eigene" }, model: "x" }));
        me.toasts = [];
        me.send({ t: "claudelimit", on: true });
        await until(() => me.toasts.some(t => /eigene Statuszeile/.test(t)), "eigene Zeile bleibt");
        assert.equal(read().statusLine.command, "eigene");
        fs.writeFileSync(file, JSON.stringify({ model: "x" }));
        me.send({ t: "claudelimit", on: true });
        await until(() => me.state.claude.on, "an");
        assert(read().statusLine.command.includes("/claudelimit?t=") && read().model === "x");
        assert.equal((await tell({}, {}, "falsch")).status, 401);
        assert.equal(await (await tell({ used_percentage: 34.4, resets_at: soon }, { used_percentage: 12, resets_at: soon })).text(), "5 Std.: 34 % · Woche: 12 %");
        await until(() => me.state.stats.claude5 === 34 && me.state.stats.claudeWeek === 12 && me.state.claude.until.claude5 === soon, "Zahlen");
        await tell(undefined, undefined); // a new session has none yet
        await tell({ used_percentage: 99, resets_at: soon - 7200 }, undefined);
        await until(() => me.state.stats.claude5 === 0 && me.state.stats.claudeWeek === 12, "abgelaufen = wieder frei");
        me.send({ t: "claudelimit", on: false });
        await until(() => !me.state.claude.on && me.state.stats.claude5 == null, "aus");
        assert.deepEqual(read(), { model: "x" });
      } finally { if (was) fs.writeFileSync(file, was); else fs.rmSync(file); }
      ok("Claude-Limits: gelesen, laufen ab, fremde Statuszeile bleibt unberührt");
    },

    async cable() {
      const told = path.join(home, "adb.txt");
      fs.rmSync(told, { force: true });
      me.send({ t: "cable", on: true });
      await until(() => me.state.app.cable.phones.length === 2, "zwei Handys am Kabel: " + JSON.stringify(me.state.app.cable));
      assert.deepEqual(me.state.app.cable.phones, [{ name: "SM G900F", state: "ok" }, { name: "Handy", state: "ask" }]);
      await until(() => fs.existsSync(told) && /-s serial1 reverse tcp:7619 tcp:7620/.test(fs.readFileSync(told, "utf8")), "Tür geöffnet", 30000);
      const far = new WebSocket(`ws://127.0.0.1:7620/ws?t=${token}`), hello = await new Promise(r => far.onmessage = e => r(JSON.parse(e.data)));
      assert.equal(hello.local, false, "ein Handy am Kabel ist nicht der PC");
      far.close();
      me.send({ t: "cable", on: false });
      await until(() => !me.state.app.cable.on && !me.state.app.cable.phones.length, "aus");
      const crypto = require("crypto"), n = crypto.randomUUID();
      assert.equal(await (await fetch(`http://${ip}:7619/proof?n=${n}`)).text(), "s1xdeck!" + crypto.createHmac("sha256", token).update("s1xdeck?" + n).digest("hex"));
      assert.equal((await fetch(`http://${ip}:7619/proof?n=x`)).status, 400);
      ok("Kabel mit Entwicklermodus: mehrere Handys, eigene Tür, Handy bekommt keine PC-Rechte");
    },

    async picture() {
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
      const { file } = await (await fetch(`http://${ip}:7619/upload?t=${token}&name=hinten.png`, { method: "POST", body: png })).json();
      me.send({ t: "look", picture: "gibtsnicht.png" });
      me.send({ t: "look", picture: file, dim: 40 });
      await until(() => phone.evaluate(() => document.documentElement.matches(".picture") && getComputedStyle(document.documentElement).backgroundImage.includes("hinten")), "Bild am Handy");
      const deck = Buffer.from(await (await fetch(`http://${ip}:7619/deck?t=${token}`)).arrayBuffer());
      me.send({ t: "look", picture: "", dim: 55 });
      await until(() => phone.evaluate(() => !document.documentElement.matches(".picture")), "Bild weg");
      assert.equal((await fetch(`http://${ip}:7619/deck?t=${token}`, { method: "POST", body: deck })).status, 200);
      await until(() => me.state.look.picture.startsWith("hinten") && me.state.look.dim === 40, "Bild kommt mit dem Deck zurück");
      me.send({ t: "look", picture: "", dim: 55 });
      await wait(200);
      ok("Eigenes Bild als Hintergrund, auch im gespeicherten Deck");
    },

    async overlays() {
      const of = name => config().Overlays.find(o => o.Name === name), say = (what, more) => me.send({ t: "overlays", do: what, ...more }), list = () => me.state.overlays.list.join();
      const before = config();
      me.send({ t: "lyrics", on: false, look: "glow", size: 38, rows: 3, font: "Impact" });
      me.send({ t: "look", screen: "cpu,claude5" });
      await until(() => me.state.lyrics.size === 38 && me.state.screen.shows === "cpu,claude5", "eingestellt");
      // On the PC, the way a person does it.
      pc.once("dialog", d => d.accept("Rivals"));
      await pc.evaluate(() => { section = "overlays"; openPanel("settings"); });
      await pc.click("#panel >> text=Jetziges speichern");
      await pc.waitForSelector('.saved .btn[aria-pressed=true] >> text="Rivals"');
      me.send({ t: "lyrics", look: "plain", size: 20 });
      me.send({ t: "look", screen: "" });
      await pc.waitForSelector('.saved .btn[aria-pressed=false] >> text="Rivals"');
      say("save", { name: "Leer" });
      await until(() => list() === "Rivals,Leer" && me.state.overlays.now === "Leer", "zwei");
      // From the phone, with a button that asks.
      await phone.evaluate(() => { page().tiles.unshift({ ...newTile({ label: "Overlay", actions: [{ type: "overlay", name: "" }] }), id: "ovl", y: 6 }); draw(); save(); });
      await wait(900);
      await phone.tap('.tile >> text="Overlay"');
      await phone.tap('#menu >> text="Rivals"');
      await until(() => me.state.overlays.now === "Rivals" && me.state.lyrics.look === "glow" && me.state.lyrics.font === "Impact" && me.state.screen.shows === "cpu,claude5", "geladen");
      // As a code: the name, every setting and the place come back.
      say("code", { name: "Rivals" });
      await until(() => me.overlaycode, "Code");
      const { code } = me.overlaycode;
      assert.match(code, /^S1X1\.[\w-]{80,900}$/);
      say("rename", { name: "Rivals", to: "Rivals alt" });
      await until(() => list() === "Rivals alt,Leer", "umbenannt");
      say("add", { code: `schau mal: ${code} geil oder\n` });
      await until(() => list() === "Rivals alt,Leer,Rivals", "aus dem Code");
      assert.deepEqual({ ...of("Rivals"), Name: "" }, { ...of("Rivals alt"), Name: "" });
      say("add", { code });
      await until(() => list().endsWith(",Rivals 2"), "gleicher Name");
      for (const bad of ["", "Hallo", "S1X1.AAAAAAAAAAAAAA", code.slice(0, 60)]) { me.toasts.length = 0; say("add", { code: bad }); await until(() => me.toasts.includes("Das ist kein Overlay-Code."), "abgelehnt: " + bad); }
      const evil = "S1X1." + require("zlib").deflateRawSync(JSON.stringify({ name: "<b>x</b>\u0007" + "y".repeat(90), screen: "cpu,rm -rf", screenAt: [7, -3], lyrics: { on: true, size: 9999, look: "<script>", rows: 50, spread: true, font: "../x", shift: 1e9, color: "red;}" }, song: { look: "x" } })).toString("base64url");
      say("add", { code: evil });
      await until(() => config().Overlays.length === 5, "nimmt nur Bekanntes");
      const o = config().Overlays[4];
      assert.equal(o.Name, "<b>x</b>" + "y".repeat(32));
      assert.deepEqual([o.Screen, o.Lyrics.Size, o.Lyrics.Look, o.Lyrics.Rows, o.Lyrics.Font, o.Lyrics.Shift, o.Lyrics.Color, o.Song.Look], ["cpu", 72, "plain", 3, "", 5, "", "dark"]);
      await pc.waitForSelector(".saved >> text=<b>x</b>"); // as text, not as a tag
      // The file with the whole deck has them too.
      const deck = Buffer.from(await (await fetch(`http://${ip}:7619/deck?t=${token}`)).arrayBuffer());
      for (const name of me.state.overlays.list) say("delete", { name });
      await until(() => list() === "", "alle weg");
      assert.equal((await fetch(`http://${ip}:7619/deck?t=${token}`, { method: "POST", body: deck })).status, 200);
      await until(() => config().Overlays.length === 5, "kommen mit dem Deck zurück");
      const [file] = await Promise.all([pc.waitForEvent("download"), pc.click('.saved > div:has(> :text-is("Leer")) .more').then(() => pc.click("#menu >> text=Als Datei speichern"))]);
      assert.equal(file.suggestedFilename(), "Leer.s1xoverlay");
      await pc.setInputFiles('#panel input[accept^=".s1xoverlay"]', await file.path());
      await until(() => list().endsWith(",Leer 2"), "aus der Datei");
      for (const name of me.state.overlays.list) say("delete", { name });
      me.send({ t: "look", screen: before.Screen ?? "" });
      await until(() => list() === "", "aufgeräumt");
      await pc.evaluate(() => closePanel());
      ok("Overlays: speichern, laden (auch vom Handy), umbenennen, als Code, Datei und im Deck weitergeben, Falsches abgelehnt");
    },

    async design() {
      const before = config();
      await pc.evaluate(() => { section = "taskbar"; openPanel("settings"); });
      await pc.selectOption("#panel .part select >> nth=1", { label: "Farbiges Feld" });
      await pc.waitForSelector("#panel >> text=Farbe vom Feld");
      await pc.locator("#panel input[type=range] >> nth=0").fill("28");
      await until(() => config().BarStyle?.Look === "color" && config().BarStyle.Size === 28, "groß und farbig");
      await pc.click('#panel [aria-label="Farbe der Symbole"] button >> nth=3');
      await until(() => config().BarStyle.Symbols === "#ffb020", "Farbe der Symbole");
      me.send({ t: "look", bar: { look: "böse", size: 9999, round: -5, gap: 1e6, color: "red;}", fill: "x", font: "../x", icons: false } });
      await until(() => config().BarStyle.Icons === false, "angekommen");
      const s = config().BarStyle;
      assert.deepEqual([s.Look, s.Size, s.Round, s.Gap, s.Color, s.Fill, s.Font, s.Symbols], ["color", 32, 0, 40, "", "", "", "#ffb020"], "nur Sinnvolles");
      await wait(1200); // drawn like that, too
      assert(me.state.app.version, "läuft noch");
      me.send({ t: "look", screenbar: { look: "glass", size: 20 } });
      await until(() => config().ScreenStyle?.Look === "glass" && config().BarStyle.Look === "color", "Anzeige auf dem Bildschirm hat ihr eigenes Design");
      await pc.click("#panel >> text=Alles auf Standard");
      await until(() => config().BarStyle.Look === "plain" && config().BarStyle.Size === 12 && config().BarStyle.Icons, "Standard");
      me.send({ t: "look", screenbar: { look: "dark", size: 14, icons: false } });
      await pc.evaluate(() => closePanel());
      ok("Design von Taskleiste und Anzeige: Größe, Farben, Form, Schrift; Unsinn wird abgelehnt");
    },

    async code() {
      const show = async more => { delete me.pair; me.send({ t: "pair", ...more }); await until(() => me.pair, "Code"); return me.pair.code; }, pair = async code => (await fetch(`http://${ip}:7619/pair`, { method: "POST", body: JSON.stringify({ code }) })).status;
      const first = await show();
      assert.equal(await show(), first, "bleibt gleich");
      assert.deepEqual([await pair(first), await pair(first)], [200, 200], "gilt für mehrere Geräte");
      const next = await show({ new: true });
      assert.notEqual(next, first);
      assert.equal(await pair(first), 401);
      for (let i = 0; i < 19; i++) await pair("abcdef"); // one second each
      assert.equal(await pair(next), 401, "nach 20 falschen Versuchen ist Schluss");
      assert.notEqual(await show(), next);
      ok("Code bleibt gleich und gilt für mehrere Handys, Raten wird gestoppt");
    },
  };
  for (const [name, part] of Object.entries(parts)) if (!only.length || only.includes(name)) await part();
  assert.deepEqual(errors, []);
  await b.close();
});
