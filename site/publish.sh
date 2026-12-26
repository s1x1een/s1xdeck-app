#!/bin/bash
# Puts the website and the version in dist/ online: every running s1xdeck then offers it as an update.
# Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. "site/publish.sh nur-bauen" only fills site/out.
# What is new stands in versionen.json. An entry above the published version is shown as a preview.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf out && cp -r public out && cp ../android/s1xdeck.apk versionen.json ../pc/web/{logos,snow,cap,lights,hat,night}.svg out/
node - <<'JS'
const fs = require("fs"), exe = fs.readFileSync("../dist/s1xdeck.exe");
const all = JSON.parse(fs.readFileSync("versionen.json")), version = /<Version>(.*)<\/Version>/.exec(fs.readFileSync("../pc/s1xdeck.csproj", "utf8"))[1];
/** Cuts a file for public/_worker.js. */
function cut(file, each) {
  const sha256 = require("crypto").createHash("sha256").update(file).digest("hex"), parts = [];
  fs.mkdirSync("out/exe", { recursive: true });
  for (let at = 0; at < file.length; at += each) { parts.push(`/exe/${sha256.slice(0, 12)}-${parts.length}`); fs.writeFileSync("out" + parts.at(-1), file.subarray(at, at + each)); }
  return { size: file.length, sha256, parts, each };
}
const { sha256, ...program } = cut(exe, 24 << 20), videos = {};
for (const f of fs.readdirSync("public/video")) { videos["/video/" + f] = cut(fs.readFileSync("public/video/" + f), 2 << 20); fs.rmSync("out/video/" + f); }
fs.writeFileSync("out/videos.json", JSON.stringify(videos));
const fresh = html => html.replace(/\/video\/\w+\.mp4/g, at => `${at}?v=${videos[at].sha256.slice(0, 8)}`); // or a browser shows the old one for an hour
fs.writeFileSync("out/version.json", JSON.stringify({ version, sha256, ...program, news: (({ de, en }) => ({ de, en }))(all.find(v => v.version === version) ?? (() => { throw new Error("versionen.json kennt " + version + " nicht"); })()) }));
console.log(version, exe.length, sha256);
// Every section has an address of its own in both languages. Discord, WhatsApp and so on show its title and picture when someone sends it.
const page = fs.readFileSync("public/index.html", "utf8"), sections = JSON.parse(fs.readFileSync("seiten.json")), home = "https://s1xdeck.pages.dev";
const way = (lang, word) => (lang === "de" ? "/de" : "") + (word ? "/" + word : "") || "/", safe = s => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const ways = Object.fromEntries(["en", "de"].map(l => [l, Object.fromEntries(Object.entries(sections).map(([id, s]) => [id, way(l, s[l][0])]))]));
fs.mkdirSync("out/de");
const list = JSON.parse(fs.readFileSync("funktionen.json")), two = (de, en) => `<span lang="de">${safe(de)}</span><span lang="en">${safe(en)}</span>`, more = list.mehr.reduce((n, g) => n + g.liste.length, 0);
// The symbols are those of the program (Lucide), and two of our own.
const signs = JSON.parse(fs.readFileSync("symbole.json")), sign = name => signs[name] ? `<svg class="zeichen" viewBox="0 0 24 24" aria-hidden="true">${signs[name]}</svg>` : (() => { throw new Error("symbole.json kennt " + name + " nicht"); })();
const can = `<ul class="koennen">${list.top.map(f => `<li>${sign(f.zeichen)}<b>${two(f.de[0], f.en[0])}</b>${two(f.de[1], f.en[1])}</li>`).join("")}</ul>
  <details class="alles"><summary class="haupt"><span class="zu">${two(`+ ${more} weitere Funktionen`, `+ ${more} more functions`)}</span><span class="auf">${two("Weniger zeigen", "Show less")}</span></summary>
  <div class="gruppen">${list.mehr.map(g => `<div><h3>${two(g.de, g.en)}</h3><ul>${g.liste.map(f => `<li>${two(f.de, f.en)}</li>`).join("")}</ul></div>`).join("")}</div></details>`;
for (const lang of ["en", "de"]) for (const [id, s] of Object.entries(sections)) {
  const [word, title, text] = s[lang].map(safe), here = home + ways[lang][id];
  const head = `<title>${title}</title>
<meta name="description" content="${text}">
<meta name="theme-color" content="#0b0709">
<link rel="canonical" href="${here}">
<link rel="alternate" hreflang="en" href="${home + ways.en[id]}">
<link rel="alternate" hreflang="de" href="${home + ways.de[id]}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="s1xdeck">
<meta property="og:locale" content="${lang === "de" ? "de_DE" : "en_US"}">
<meta property="og:url" content="${here}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${text}">
<meta property="og:image" content="${home}/og/${lang}-${id}.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">${id === "video" ? `
<meta property="og:video" content="${home}/video/${lang}.mp4">
<meta property="og:video:type" content="video/mp4">
<meta property="og:video:width" content="1920">
<meta property="og:video:height" content="1080">` : ""}`;
  fs.writeFileSync(`out${ways[lang][id] === "/" ? "/index" : ways[lang][id]}.html`, fresh(page.replace('<html lang="en">', `<html lang="${lang}" data-ort="${id}">`).replace("<!--KOPF-->", () => head).replace("<!--FUNKTIONEN-->", () => can).replace(/<i data-zeichen="([\w-]+)"><\/i>/g, (_, name) => sign(name))));
}
fs.writeFileSync("out/wege.js", "const WEGE = " + JSON.stringify({ ...ways, titel: Object.fromEntries(["en", "de"].map(l => [l, Object.fromEntries(Object.entries(sections).map(([id, s]) => [id, s[l][1]]))])) }) + ";\n");
JS
[ "${1:-}" = nur-bauen ] && exit
WRANGLER_SEND_METRICS=false npx -y wrangler@4 pages deploy out --project-name s1xdeck --branch main --commit-dirty=true
