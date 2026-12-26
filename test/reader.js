// reader.js on pages built like the chats of YouTube and TikTok: reads names, text and emojis, and opens the menu of one person.
// Usage: node test/reader.js. Needs only a browser. Whether the real pages still look like this, only a real livestream shows.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const reader = fs.readFileSync(path.join(__dirname, "../pc/web/reader.js"), "utf8"), wait = ms => new Promise(r => setTimeout(r, ms));
const pages = {
  "/youtube": `<yt-live-chat-item-list-renderer><div id="s" style="height:200px;overflow-y:auto"></div></yt-live-chat-item-list-renderer><script>
    let n = 0; window.add = (who, html) => { const e = document.createElement("yt-live-chat-text-message-renderer"); e.id = "m" + n++; e.style.cssText = "display:block;height:40px";
      e.innerHTML = '<span id="author-name"></span> <span id="message">' + html + '</span><div id="menu"><button>⋮</button></div>'; e.querySelector("#author-name").textContent = who;
      e.querySelector("button").onclick = () => window.menu = e.id; s.append(e); s.scrollTop = 1e6; };</script>`,
  "/tiktok": `<div id="s" style="height:200px;overflow-y:auto"></div><script>
    let n = 0; window.add = (who, html) => { const d = document.createElement("div"); d.dataset.index = n++; d.innerHTML = '<div data-e2e="chat-message" style="height:40px"><span data-e2e="message-owner-name"></span><div class="x-DivComment">' + html + "</div></div>";
      const o = d.querySelector("span"); o.textContent = who; o.onclick = () => window.menu = d.dataset.index; s.append(d); s.scrollTop = 1e6; };</script>`,
  "/other": "<p>Anmelden</p>",
};
const web = http.createServer((q, r) => { r.setHeader("content-type", "text/html; charset=utf-8"); r.end(pages[q.url] ?? ""); }).listen(0, "127.0.0.1", async () => {
  const b = await chromium.launch({ args: ["--no-proxy-server"] });
  for (const site of ["youtube", "tiktok"]) {
    const p = await b.newPage();
    await p.addInitScript(`window.said = []; window.chrome = { webview: { postMessage: m => said.push(m) } }; window.s1xdeckSite = "${site}";\n${reader}`);
    await p.goto(`http://127.0.0.1:${web.address().port}/${site}`);
    await p.evaluate(() => { add("Mia", "Hallo <img src='https://x.test/e.png' alt=':)'> du"); add("Ben", "<b>fett</b> &lt;script&gt;"); add("Mia", "Hallo <img src='https://x.test/e.png' alt=':)'> du"); for (let i = 0; i < 30; i++) add("Viele", "Nr " + i); });
    await wait(900);
    const said = await p.evaluate(() => said.filter(m => m.name)), text = m => m.parts.map(x => x.alt ?? x).join("|");
    assert.deepEqual(said.slice(0, 3).map(m => [m.name, text(m)]), [["Mia", "Hallo |:)| du"], ["Ben", "fett| <script>"], ["Mia", "Hallo |:)| du"]]);
    assert.equal(said.length, 33, "jede Nachricht genau einmal");
    const at = () => p.evaluate(() => [window.menu, document.getElementById("s").scrollTop]), [, end] = await at();
    assert.equal(await p.evaluate(m => window.s1xdeckShow("Mia", m), site === "youtube" ? "m0" : ""), true);
    const [menu, top] = await at();
    assert.equal(menu, site === "youtube" ? "m0" : "2", "Menü der richtigen Nachricht");
    assert(top < end);
    assert.equal(await p.evaluate(() => window.s1xdeckShow("Niemand", "")), false);
    await p.evaluate(() => window.s1xdeckShow());
    assert.equal((await at())[1], end, "danach wieder ganz unten, sonst bleibt der Chat stehen");
    await p.close();
  }
  console.log("ok YouTube und TikTok (nachgebaut): jede Nachricht einmal, Emojis, Menü der richtigen Person, danach wieder ganz unten");
  await b.close(); web.close();
});
