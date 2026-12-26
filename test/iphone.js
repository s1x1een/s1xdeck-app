// The page in WebKit, the engine of Safari, at iPhone 11 size: pairing by QR code, nothing sticks out, building and moving a button, a dead connection.
// Usage: node test/iphone.js <lan-ip> [screenshot-folder]. Linux with Xvfb, WebKitWebDriver and WebKitGTK 4.1 for Python (S1XDECK_PYTHON=<path> if that is not /usr/bin/python3).
const fs = require("fs"), path = require("path"), assert = require("assert"), { spawn } = require("child_process");
const { config, wait, ok, until, run } = require("./env.js"), [, , ip, shots] = process.argv, port = 4470;

run(async pc => {
  const env = { ...process.env, DISPLAY: ":98", no_proxy: "*", http_proxy: "", https_proxy: "", HTTP_PROXY: "", HTTPS_PROXY: "", WEBKIT_DISABLE_COMPOSITING_MODE: "1" };
  const screen = spawn("Xvfb", [":98", "-screen", "0", "1000x1100x24"], { stdio: "ignore" });
  const driver = spawn("dbus-run-session", ["--", "WebKitWebDriver", "--port=" + port], { env, stdio: "ignore", detached: true });
  process.on("exit", () => { try { process.kill(-driver.pid); } catch { } screen.kill(); });
  await wait(1500);
  const ask = async (method, url, body) => {
    const { value } = await (await fetch(`http://127.0.0.1:${port}${url}`, { method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000) })).json();
    if (value?.error) throw new Error(value.error + ": " + value.message);
    return value;
  };
  const { sessionId } = await ask("POST", "/session", { capabilities: { alwaysMatch: { "webkitgtk:browserOptions": { binary: process.env.S1XDECK_PYTHON ?? "/usr/bin/python3", args: [path.join(__dirname, "iphone.py")] } } } });
  const phone = "/session/" + sessionId, js = (f, ...args) => ask("POST", phone + "/execute/sync", { script: `return (${f})(...arguments)`, args });
  const shot = async name => shots && fs.writeFileSync(`${shots}/${name}.png`, Buffer.from(await ask("GET", phone + "/screenshot"), "base64"));
  const click = async where => {
    const found = await ask("POST", phone + "/element", { using: where.startsWith("//") ? "xpath" : "css selector", value: where });
    await ask("POST", `${phone}/element/${Object.values(found)[0]}/click`, {});
  };
  const size = async (width, height) => { // the window may add a border, so correct once
    await ask("POST", phone + "/window/rect", { x: 0, y: 0, width, height });
    await wait(300);
    const [w, h] = await js(() => [innerWidth, innerHeight]);
    if (w !== width || h !== height) await ask("POST", phone + "/window/rect", { x: 0, y: 0, width: 2 * width - w, height: 2 * height - h });
    await wait(400);
  };
  const outside = () => js(() => [...document.querySelectorAll("#panel *, header *, .tile")].filter(e => !e.closest(".tool, #tabs") && e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className + e.textContent.slice(0, 30)));

  pc.send({ t: "pair" });
  await until(() => pc.pair?.code, "Code");
  await ask("POST", phone + "/url", { url: `http://${ip}:7619/?c=${pc.pair.code}` });
  await size(414, 896);
  await until(() => js(() => [...document.querySelectorAll(".tile .value")].some(v => /%/.test(v.textContent))), "gekoppelt");
  assert((await js(() => location.search)).includes("t=" + config().Token));
  assert.deepEqual(await outside(), []);
  await shot("iphone-deck");
  ok("QR-Code koppelt ohne Tippen, nichts ragt über den Rand");
  for (const i of await js(() => [...pages.keys()].slice(1))) {
    await js(i => goTo(i), i);
    await wait(400);
    assert.deepEqual(await outside(), [], "Seite " + i);
    await shot("iphone-seite" + i);
  }
  await js(() => goTo(0));

  await js(() => { for (const k of state.warn) hushed.add(k); showWarnings(); }); // a warning an earlier test has left may lie on top
  await click("#settings");
  await until(() => js(() => /Handys und Geräte/.test(document.querySelector("#panel").textContent)), "Einstellungen");
  assert.deepEqual(await outside(), []);
  await click("//*[@id='panel']//nav//button[contains(.,'Handys')]");
  assert.deepEqual(await outside(), []);
  await shot("iphone-verbindungen");
  await click("//*[@id='panel']//button[text()='USB-Kabel']");
  await until(() => js(() => /Kabel einstecken/.test(document.querySelector("#toast").textContent)), "Hinweis ohne Kabel");
  await click("//*[@id='panel']//button[text()='Schließen']");
  ok("Einstellungen passen auf den Bildschirm, ohne Kabel kommt ein Hinweis");

  await click("#edit");
  await click("//nav//button[text()='+ Seite']"); await click("//dialog[@id='menu']//button[text()='Leer anfangen']");
  await click("//*[@id='panel']//button[text()='Schließen']");
  await wait(400);
  await js(() => document.querySelector(".slot").click());
  await click("//*[@id='panel']//summary[contains(.,'Programme')]");
  await click("//*[@id='panel']//button[contains(.,'Emoji / Text')]");
  await until(() => js(() => !!document.querySelector(".tile.selected")), "Knopf");
  assert.deepEqual(await outside(), []);
  await shot("iphone-editor");
  await click("//*[@id='panel']//button[text()='Schließen']");
  const box = () => js(() => { const r = document.querySelector(".tile").getBoundingClientRect(); return [r.x, r.y, r.width]; }), [x, y, w] = await box();
  const to = (dx, duration) => ({ type: "pointerMove", x: Math.round(x + 30 + dx), y: Math.round(y + 30), duration });
  await ask("POST", phone + "/actions", { actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [to(0, 0), { type: "pointerDown", button: 0 },
    ...[1, 2, 3, 4].map(i => to(i * w / 3.7, 40)), { type: "pointerUp", button: 0 }] }] });
  await wait(900);
  assert((await box())[0] > x + w * .9, "verschoben");
  assert.equal(pc.pages.pages.at(-1).tiles[0].x, 1);
  await click("#edit");
  ok("Knopf angelegt und verschoben, am PC angekommen");

  await js(() => { window.before = ws; ws.onmessage = null; }); // nothing arrives any more
  await until(() => js(() => window.before !== ws && ws.readyState === 1), "tote Verbindung ersetzt", 16000);
  await size(896, 414);
  await click("#tabs button");
  await wait(500);
  assert.deepEqual(await outside(), []);
  await shot("iphone-quer");
  ok("Tote Verbindung wird ersetzt, quer passt auch alles");
}, path.join(__dirname, "../pc/web/default.json"));
