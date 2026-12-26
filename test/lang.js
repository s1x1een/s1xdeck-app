// Every German text in the program needs an English one in pc/web/en.js. Finds texts by reading the source, so nothing has to run.
// node test/lang.js            lists what is missing (exit code 1)
const fs = require("fs"), path = require("path"), pc = path.join(__dirname, "../pc");
const read = f => fs.readFileSync(path.join(pc, f), "utf8");
const EN = new Function(read("web/en.js") + "; return typeof EN === 'object' ? EN : {}")();

/** All texts in JavaScript or C#. What is put in at run time becomes {}. */
function texts(code) {
  const all = [];
  let i = 0;
  const skip = end => { let depth = 0; while (i < code.length) { // code inside ${ } or { }
    const c = code[i];
    if (c === end && !depth) { i++; return; }
    if (c === "{" || c === "(") depth++; else if (c === "}" || c === ")") depth--;
    one();
  } };
  function string(close, hole) {
    let s = "";
    while (i < code.length && !code.startsWith(close, i)) {
      if (code[i] === "\\") { s += code[i + 1] === "n" ? "\n" : code[i + 1]; i += 2; }
      else if (hole && code.startsWith(hole, i) && code[i + 1] !== "{" | hole === "${") { i += hole.length; skip("}"); s += "{}"; }
      else s += code[i++];
    }
    i += close.length;
    all.push(s);
  }
  function one() {
    const c = code[i], before = code.slice(0, i).trimEnd().slice(-1);
    if (code.startsWith("//", i)) i = code.indexOf("\n", i);
    else if (code.startsWith("/*", i)) i = code.indexOf("*/", i) + 2;
    else if (code.startsWith('$"', i)) { i += 2; string('"', "{"); }
    else if (code.startsWith('@"', i) || code.startsWith('$@"', i)) { i = code.indexOf('"', code.indexOf('"', i) + 1) + 1; }
    else if (c === '"') { i++; string('"'); }
    else if (c === "`") { i++; string("`", "${"); }
    else if (c === "'" ) { i = code.indexOf("'", code[i + 1] === "\\" ? i + 3 : i + 1) + 1; }
    else if (c === "/" && "(,=:[!&|?{};>".includes(before)) { for (i++; code[i] !== "/"; i++) { if (code[i] === "\\") i++; else if (code[i] === "[") while (code[++i] !== "]") if (code[i] === "\\") i++; } i++; }
    else i++;
  }
  while (i < code.length) one();
  return all;
}

const patterns = Object.keys(EN).filter(k => k.includes("{}")).map(k => new RegExp("^" + k.split("{}").map(s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^]*?") + "$"));
// The same in both languages, or names of keys and such.
const equal = new Set(["Clip", "Screenshot", "Live", "Discord", "Sound", "Hotkey", "Claude", "Clips", "Play / Pause", "CPU", "GPU", "RAM", "Spotify", "Offline", "Name", "Deutsch", "English", "Emoji", "Emojis", "OBS", "Client ID", "Client Secret", "Claude Code",
  "VB-CABLE", "Version {}", "Start", "Android: ", "PC", "Desktop", "Chat", "s1xdeck", "xdeck", "Sprache / Language", "Welche Sprache?", "Which language?", "000000", "POST", "dir=in", "s1xdeck – ", "…", " …", "Fehler ", "Suche", " größer", "Internet", "Film", "Webcam", "Android", "Pause", "Roblox", "Medal", "Arial Black", "Impact", "Segoe Script", "Segoe Print", "Georgia", "Consolas", "Roblox Studio", "Minecraft", "Edge", "Browser", "Cloud", "Text", "Escape", " und ",
  ..."Enter Control Shift Alt Meta AltGraph Unidentified Process Up Down Left Right Back Add Subtract Multiply Divide VolumeUp VolumeDown VolumeMute NumPad Tab Delete Home End Ctrl Win MediaPlayPause MediaNextTrack MediaPreviousTrack".split(" "),
  "Dieser Chat ist gerade am PC offen. Schließ ihn dort, oder schreib in einer Kopie weiter."]); // the page asks in its own words
const known = t => equal.has(t) || t.startsWith("iPhone ") && t.length < 32 || /^(Ctrl|Alt|Win)\+/.test(t) || [t, t + "{}"].some(t => t in EN || patterns.some(r => r.test(t)));
// Texts for people have a space or a capital letter. The rest are names in the code.
const js = texts(read("web/app.js") + "\n" + read("web/stageui.js") + "\n" + read("web/twitchui.js") + "\n" + read("web/more.js") + "\n" + read("web/auto.js")), html = [...read("web/index.html").matchAll(/>([^<>]*[a-zäöü]{3}[^<>]*)<|(?:aria-label|placeholder)="([^"]+)"/g)].map(m => (m[1] ?? m[2]).trim());
const icons = Object.values(new Function(read("web/icons.js") + "; return ICONS")()).map(i => i[0]);
const pages = JSON.parse(read("web/default.json")).flatMap(p => [p.name, ...p.tiles.map(t => t.label)]);
const cs = fs.readdirSync(pc).filter(f => f.endsWith(".cs") && !["Setup.cs", "RightClick.cs", "Taskbar.cs"].includes(f)).flatMap(f => texts(read(f).replace(/Store\.Log\([^\n]*|(?<!\w)T\("[^\n]*|Program\.Text\([^\n]*|(?<!\w)Text\(\$?"[^\n]*|SELECT[^\n]*/g, "")));
const german = /[äöüßÄÖÜ„…–]|\b(ist|der|die|das|den|dem|und|oder|nicht|kein|keine|im|in|am|an|aus|auf|mit|zu|von|bei|dein|deine|dich|du|es|ein|eine|einen|war|wird|gibt|Fehler|Neu|Suche|Warte)\b/;
const code = [/^[\w-]*$/, /^[a-z][\w-]*( [a-z][\w-]*)*$/, /[;{(]--|^grid-area|px\)|^\)|gradient|^#|^https?:|^\/|^\.|^linear|mask|^translate|^cubic|^\(|^var\(|charset|max-age/];
const missing = [...new Set([
  ...js.filter(t => !t.startsWith("herz:heart|") && /[a-zäöü]{2}/i.test(t) && (/[äöüß„…]/.test(t) || /^[+←]? ?[A-ZÄÖÜ]/.test(t) || german.test(t)) && !code.slice(2).some(r => r.test(t))),
  ...html, ...icons, ...pages.filter(t => /[a-z]{2}/i.test(t)), ...cs.filter(t => german.test(t) && !code.slice(2).some(r => r.test(t))),
])].filter(t => !known(t));
const same = Object.entries(EN).filter(([k, v]) => (k.match(/{}/g) ?? []).length !== (v.match(/{}/g) ?? []).length).map(([k]) => k);
if (process.argv[2] === "--unused") console.log(Object.keys(EN).filter(k => ![...js, ...html, ...icons, ...pages, ...cs].includes(k)).join("\n"));
for (const t of missing) console.log("fehlt:", JSON.stringify(t));
for (const t of same) console.log("andere Zahl von {}:", t);
if (missing.length || same.length) process.exit(1);
console.log("ok", Object.keys(EN).length, "Texte, keiner fehlt");
