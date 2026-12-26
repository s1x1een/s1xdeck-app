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
  for (const [name, options] of [["PC", { viewport: { width: 1280, height: 860 } }], ["Handy", devices["Pixel 5"]]]) {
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
    await p.evaluate(() => document.querySelector("[data-lang=en]").click());
    assert.deepEqual([(await is("de"))[0], await v("en").isVisible(), await v("de").isVisible(), new URL(p.url()).pathname], [true, true, false, "/video"]);
    await v("en").evaluate(e => e.play()); await p.waitForFunction(() => document.querySelector("video[lang=en]").currentTime > .5, null, { timeout: 20000 });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "nichts ragt heraus");
    assert.deepEqual(errors, []);
    ok(`${name}: Video spielt, springt, in beiden Sprachen; beim Wechseln hört das andere auf`);
  }
  process.exit();
})().catch(e => { console.error(e); process.exit(1); });
