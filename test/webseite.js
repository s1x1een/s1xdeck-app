// The videos of the website and its worker: any piece of a file arrives as it is, and a browser plays, jumps and stops them.
// Usage: site/publish.sh nur-bauen && node test/webseite.js, or node test/webseite.js https://s1xdeck.pages.dev
const fs = require("fs"), path = require("path"), http = require("http"), crypto = require("crypto"), assert = require("assert"), { Readable } = require("stream"), { chromium, devices } = require("playwright");
const out = path.join(__dirname, "../site/out"), ok = t => console.log("ok", t), sha = b => crypto.createHash("sha256").update(b).digest("hex");
const types = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".json": "application/json", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

/** As much of Cloudflare as the worker needs. */
async function serve() {
  globalThis.FixedLengthStream = class extends TransformStream {
    constructor(left) { super({ transform(c, out) { if ((left -= c.length) < 0) throw new Error("zu viel"); out.enqueue(c); }, flush() { if (left) throw new Error("zu wenig"); } }); }
  };
  const worker = (await import("data:text/javascript;base64," + fs.readFileSync(path.join(out, "_worker.js")).toString("base64"))).default, routes = JSON.parse(fs.readFileSync(path.join(out, "_routes.json"))).include;
  const ASSETS = { fetch: async r => {
    const at = new URL(r.url ?? r).pathname, f = [at === "/" ? "/index.html" : at + ".html", at].map(x => path.join(out, x)).find(x => fs.existsSync(x) && fs.statSync(x).isFile());
    return f ? new Response(fs.readFileSync(f), { headers: { "Content-Type": types[path.extname(f)] ?? "application/octet-stream", "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; base-uri 'none'" } }) : new Response("", { status: 404 });
  } };
  const server = http.createServer(async (q, r) => {
    const request = new Request("http://127.0.0.1:8791" + q.url, { method: q.method, headers: q.headers });
    const answer = routes.some(x => new RegExp("^" + x.replace("*", ".*") + "$").test(new URL(request.url).pathname)) ? await worker.fetch(request, { ASSETS }, { waitUntil() { } }) : await ASSETS.fetch(request);
    r.writeHead(answer.status, Object.fromEntries(answer.headers));
    if (answer.body) Readable.fromWeb(answer.body).on("error", () => r.destroy()).pipe(r); else r.end();
  });
  await new Promise(done => server.listen(8791, "127.0.0.1", done));
  return "http://127.0.0.1:8791";
}

(async () => {
  const local = !process.argv[2], url = process.argv[2] ?? await serve(), videos = await (await fetch(url + "/videos.json")).json();
  for (const [at, { size, sha256, each }] of Object.entries(videos)) {
    const get = async (range, more) => { const r = await fetch(url + at, { headers: { ...range && { Range: range }, ...more } }); return [r.status, r.headers.get("content-range"), Buffer.from(await r.arrayBuffer()), r.headers]; };
    const [status, , all, headers] = await get();
    assert.deepEqual([status, all.length, sha(all), headers.get("accept-ranges"), headers.get("content-type")], [200, size, sha256, "bytes", "video/mp4"]);
    for (const [range, from, to] of [["bytes=0-1", 0, 1], ["bytes=0-", 0, size - 1], [`bytes=${each - 1}-${each}`, each - 1, each], [`bytes=${each}-${2 * each - 1}`, each, 2 * each - 1], [`bytes=${each + 5}-${3 * each + 7}`, each + 5, 3 * each + 7], ["bytes=-1000", size - 1000, size - 1], [`bytes=${size - 1}-`, size - 1, size - 1], [`bytes=${size - 9}-${size + 99}`, size - 9, size - 1]]) {
      const [s, where, piece] = await get(range);
      assert.deepEqual([s, where, sha(piece)], [206, `bytes ${from}-${to}/${size}`, sha(all.subarray(from, to + 1))], at + " " + range);
    }
    assert.deepEqual((await get(`bytes=${size}-`)).slice(0, 2), [416, `bytes */${size}`]);
    assert.equal((await get("bytes=0-1", { "If-Range": '"alt"' }))[0], 200, "ein neues Video beginnt von vorn");
  }
  ok("Videos: ganz und in Stücken, jedes Stück stimmt");
  const program = await (await fetch(url + "/version.json")).json(), exe = await fetch(url + "/s1xdeck-Setup.exe");
  assert.deepEqual([exe.headers.get("content-length"), sha(Buffer.from(await exe.arrayBuffer()))], [String(program.size), program.sha256]);
  ok("Programm kommt vollständig an");

  const b = await chromium.launch(local ? { args: ["--no-proxy-server"] } : {});
  for (const [name, options] of [["PC", { viewport: { width: 1280, height: 860 }, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" }], ["Handy", devices["Pixel 5"]]]) {
    const p = await (await b.newContext({ ignoreHTTPSErrors: true, ...options })).newPage(), errors = [], asked = [];
    p.on("pageerror", e => errors.push(e.message)); p.on("request", r => r.url().includes("/video/") && asked.push(r.url()));
    await p.goto(url + "/de/video"); await p.waitForTimeout(1500);
    const v = lang => p.locator(`video[lang=${lang}]`), is = lang => v(lang).evaluate(e => [e.paused, e.currentTime, e.error?.message, e.videoWidth, Math.round(e.duration)]);
    assert.equal(asked.length, 0, "lädt erst beim Anklicken");
    assert.deepEqual([await v("de").isVisible(), await v("en").isVisible()], [true, false]);
    if (process.env.BILDER) await p.screenshot({ path: `${process.env.BILDER}/video-${name}.png` });
    await v("de").evaluate(e => e.play()); await p.waitForFunction(() => document.querySelector("video[lang=de]").currentTime > .5, null, { timeout: 20000 });
    await v("de").evaluate(e => { e.currentTime = 140; }); await p.waitForFunction(() => { const e = document.querySelector("video[lang=de]"); return e.currentTime > 140.3 && !e.seeking; }, null, { timeout: 20000 });
    assert.deepEqual((await is("de")).slice(2), [undefined, 1920, 162]);
    if (process.env.BILDER) await p.screenshot({ path: `${process.env.BILDER}/video-${name}-lauf.png` });
    // On in the other language at the same scene, there and back, playing and paused.
    const flag = async lang => { await p.click(`.leiste [data-lang=${lang}]`); await p.waitForFunction(l => { const e = document.querySelector(`video[lang=${l}]`); return e.readyState > 1 && !e.seeking && !document.querySelector(".bleibt"); }, lang, { timeout: 20000 }); return is(lang); };
    const before = (await is("de"))[1], en = await flag("en");
    assert(!en[0] && Math.abs(en[1] - (before - 2.3)) < 2.5, `läuft an derselben Szene weiter: ${before} → ${en[1]}`);
    assert.deepEqual([(await is("de"))[0], await v("en").isVisible(), await v("de").isVisible(), new URL(p.url()).pathname], [true, true, false, "/video"]);
    await v("en").evaluate(e => { e.pause(); e.currentTime = 72.97; });
    const de = await flag("de");
    assert.deepEqual([de[0], Math.round(de[1] * 10)], [true, 736], "angehalten bleibt angehalten, Claude-Szene auf Deutsch bei 73,6");
    assert.deepEqual(await p.evaluate(() => [szene(0, "de"), szene(162.47, "de"), szene(999, "en"), szene(17.13, "de"), +szene(szene(50, "de"), "en").toFixed(3), +szene(151, "de").toFixed(2)]), [0, 159.87, 162.47, 16.4, 50, 148.39]);
    // The red player: button, slider, keys, sound.
    assert.equal(await v("de").evaluate(e => e.controls), false);
    await p.click(".los"); await p.waitForFunction(() => document.querySelector(".film.laeuft:not(.laedt)")); await p.click(".rund"); assert.equal((await is("de"))[0], true);
    const { width: wide } = await p.locator(".zeit").boundingBox(); await p.click(".zeit", { position: { x: wide * .75, y: 13 } });
    assert(Math.abs((await is("de"))[1] - 122) < 6, "drei Viertel der Leiste sind drei Viertel vom Video: " + (await is("de"))[1]);
    const at = (await is("de"))[1]; await p.keyboard.press("ArrowRight"); assert(Math.abs((await is("de"))[1] - at - 5) < .1, "Pfeil: 5 s weiter");
    await p.click(".ton"); assert.equal(await v("de").evaluate(e => e.muted), true); await p.click(".ton");
    if (name === "Handy") for (const width of [320, 360, 393]) { await p.setViewportSize({ width, height: 720 }); const h = (await p.locator(".leiste").boundingBox()).height; assert(h < 125, `zwei Zeilen bei ${width}: ${h}`); }
    if (process.env.BILDER) { await p.locator(".film").scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.locator(".film").screenshot({ path: `${process.env.BILDER}/film-${name}.png` }); }
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "nichts ragt heraus");
    // On a phone it is five short pages with a bar at the bottom. Each shows only its own part, on every size, and leads to an address.
    if (name === "Handy") {
      for (const [width, height] of [[320, 568], [360, 740], [390, 780], [430, 932], [844, 390]]) {
        await p.setViewportSize({ width, height });
        for (const [id, parts] of [["top", ["start", "video", "try"]], ["download", ["download"]], ["features", ["pictures", "overlays", "features"]], ["versions", ["versions"]], ["channels", ["safety", "channels"]]]) {
          await p.click(`.unten a[data-zu=${id}]`); await p.waitForTimeout(320); await p.waitForFunction(() => scrollY === 0);
          const now = await p.evaluate(() => ({ parts: [...document.querySelectorAll("main > section")].filter(s => s.checkVisibility()).map(s => s.id || "start"), y: scrollY, way: location.pathname, on: document.querySelector(".unten [aria-current]").dataset.zu, high: document.documentElement.scrollHeight / innerHeight,
            out: [...document.querySelectorAll("body *")].filter(e => e.checkVisibility() && !e.closest(".reihe, .bilder, svg, .santa") && (r => r.width && (r.right > innerWidth + 1 || r.left < -1))(e.getBoundingClientRect())).map(e => e.className || e.tagName), small: [...document.querySelectorAll("button, summary, .unten a, .haupt, .neben, .kanaele a")].filter(e => e.checkVisibility({ contentVisibilityAuto: true }) && !e.closest(".film") && (r => r.height < 40 || r.width < 36)(e.getBoundingClientRect())).map(e => e.className || e.textContent) }));
          assert.deepEqual([now.parts, now.y, now.on, now.out, now.small], [parts, 0, id, [], []], `${id} bei ${width}x${height}`); assert(now.high < 12, `${id} bei ${width}x${height}: ${now.high} Bildschirme`);
        }
      }
      await p.setViewportSize({ width: 393, height: 727 }); await p.goBack(); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => document.querySelector(".unten [aria-current]").dataset.zu), "versions", "Zurück führt zum Bereich davor");
      await p.click(".unten a[data-zu=download]"); await p.waitForTimeout(300); const phones = () => p.locator(".geraete article").evaluateAll(l => l.filter(a => a.checkVisibility()).map(a => a.dataset.geraet));
      assert.deepEqual(await phones(), ["pc", "android"]); await p.click(".wahl >> text=iPhone"); assert.deepEqual(await phones(), ["pc", "ios"]); await p.click(".schicken"); await p.waitForSelector(".danach"); await p.click(".danach button");
      await p.click(".unten a[data-zu=versions]"); await p.waitForTimeout(500);
      assert(await p.evaluate(() => document.fonts.check("16px Inter")), "eigene Schrift");
    }
    // Every version stands there, and every picture exists.
    const versions = JSON.parse(fs.readFileSync(path.join(__dirname, "../site/versionen.json"))).map(v => v.version); await p.waitForSelector("#versions article", { state: "attached" });
    // Only the newest one is to be seen, the others after a click, and from their end one gets back to the button.
    const seen = () => p.evaluate(() => [...document.querySelectorAll("#versions h3")].filter(e => e.checkVisibility({ contentVisibilityAuto: true })).length);
    assert.equal(await seen(), 1); await p.click(".archiv summary"); await p.waitForTimeout(900); assert.equal(await seen(), versions.length);
    await p.click(".archiv > button"); await p.waitForTimeout(900); assert.equal(await seen(), 1); assert(await p.evaluate(() => { const r = document.querySelector(".archiv summary").getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), "wieder beim Knopf");
    // The button gets the file for this device, and Santa flies.
    const [file] = await Promise.all([p.waitForEvent("download"), p.evaluate(() => document.querySelector("[data-tut=laden]").click())]); assert.equal(file.suggestedFilename(), name === "Handy" ? "s1xdeck.apk" : "s1xdeck-Setup.exe"); await file.cancel(); assert(await p.locator(".danach").isVisible());
    await p.evaluate(() => document.querySelector("[data-tut=santa]").click()); await p.waitForFunction(() => document.querySelector(".santa img")?.naturalWidth > 0 && document.querySelectorAll(".paket").length === 3); await p.click(".danach button");
    assert.deepEqual((await p.locator("#versions article h3").allTextContents()).filter(v => versions.includes(v)), versions);
    assert.deepEqual(await p.evaluate(async () => { const bad = []; for (const src of new Set([...document.images].map(i => i.src))) if (!(await fetch(src)).ok) bad.push(src); return bad; }), [], "alle Bilder da");
    assert.deepEqual(errors, []);
    ok(`${name}: Video spielt, springt, in beiden Sprachen; beim Wechseln hört das andere auf`);
  }
  process.exit();
})().catch(e => { console.error(e); process.exit(1); });
