// Draws the logo once: six keys (s1x), the first one lit. Output: pc/web/icon.png, pc/s1xdeck.ico, android vector.
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const keys = [0, 1, 2, 3, 4, 5].map(i => ({ x: 100 + (i % 3) * 112, y: 150 + (i >> 1 && i > 2 ? 1 : 0) * 112, lit: i === 0 }));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#0b0b0d"/>${keys.map(k =>
  `<rect x="${k.x}" y="${k.y + 8}" width="88" height="92" rx="20" fill="#000"/><rect x="${k.x}" y="${k.y}" width="88" height="92" rx="20" fill="${k.lit ? "#ff2a38" : "#2c2c32"}"/>`).join("")}</svg>`;
const rr = (x, y, w, h, r) => `M${x + r},${y}h${w - 2 * r}a${r},${r} 0,0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0,0 1 -${r},${r}h-${w - 2 * r}a${r},${r} 0,0 1 -${r},-${r}v-${h - 2 * r}a${r},${r} 0,0 1 ${r},-${r}z`;
(async () => {
  const b = await chromium.launch(), png = {};
  for (const s of [16, 24, 32, 48, 64, 128, 256]) {
    const p = await b.newPage({ locale: "de-DE", viewport: { width: s, height: s } });
    await p.setContent(`<style>body{margin:0}svg{display:block}</style>${svg.replace("<svg", `<svg width="${s}" height="${s}"`)}`);
    png[s] = await p.screenshot({ omitBackground: true });
  }
  await b.close();
  fs.writeFileSync(path.join(root, "pc/web/icon.png"), png[256]);
  const sizes = Object.keys(png), head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let at = head.length;
  sizes.forEach((s, i) => { const o = 6 + 16 * i; head[o] = s & 255; head[o + 1] = s & 255; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(png[s].length, o + 8); head.writeUInt32LE(at, o + 12); at += png[s].length; });
  fs.writeFileSync(path.join(root, "pc/s1xdeck.ico"), Buffer.concat([head, ...sizes.map(s => png[s])]));
  // Android crops the icon to a circle, so the keys sit in the inner two thirds.
  fs.writeFileSync(path.join(root, "android/res/drawable/keys.xml"), `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="768" android:viewportHeight="768">
${keys.map(k => `  <path android:fillColor="${k.lit ? "#ff2a38" : "#3a3a42"}" android:pathData="${rr(k.x + 128, k.y + 128, 88, 92, 20)}"/>`).join("\n")}
</vector>
`);
})();
