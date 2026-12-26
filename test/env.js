// Shared by the tests. They need a running s1xdeck and find its token by themselves.
// Under Wine: S1XDECK_DATA=<prefix>/drive_c/users/<name>/AppData/Roaming/s1xdeck, and S1XDECK_WINE=<command> if it is not "wine".
const fs = require("fs"), path = require("path"), { spawn, execSync, execFileSync } = require("child_process");
const data = process.env.S1XDECK_DATA ?? path.join(process.env.APPDATA ?? "", "s1xdeck");
const config = () => JSON.parse(fs.readFileSync(path.join(data, "config.json"), "utf8"));
const wait = ms => new Promise(r => setTimeout(r, ms));
const ok = (...text) => console.log("ok", ...text);
const until = async (f, what, ms = 9000) => {
  for (const end = Date.now() + ms; Date.now() < end;) { if (await f()) return; await wait(50); }
  throw new Error("Zeit um: " + what);
};
/** A script for the PowerShell that every Windows has. Encoded, so umlauts and quotes arrive. */
const powershell = script => execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from("$ProgressPreference = 'SilentlyContinue'; [Console]::OutputEncoding = [Text.Encoding]::UTF8\n" + script, "utf16le").toString("base64")], { maxBuffer: 1e7 }).toString();
/** The process itself, not only its server, which closes earlier. */
const alive = () => process.platform === "win32" ? execSync('tasklist /FI "IMAGENAME eq s1xdeck.exe"').includes("s1xdeck.exe")
  : fetch("http://127.0.0.1:7619/").then(() => true, () => false);
const windows = (exe, ...args) => process.platform === "win32" ? spawn(exe, args) : spawn(process.env.S1XDECK_WINE ?? "wine", [exe, ...args], { stdio: "ignore" });

/** A phone (LAN address) or the PC window (127.0.0.1), without a browser. */
async function connect(host) {
  const ws = new WebSocket(`ws://${host}:7619/ws?t=${config().Token}`), me = { toasts: [], all: "", send: m => ws.send(JSON.stringify(m)), close: () => ws.close() };
  ws.onmessage = e => {
    me.all += e.data.slice(0, 20000);
    const m = JSON.parse(e.data);
    if (m.t === "toast") me.toasts.push(m.text); else me[m.t] = m;
  };
  await until(() => me.hello && me.state, "s1xdeck antwortet nicht unter " + host);
  return me;
}

/** Runs a test on fixed pages (test/pages.json), or on the start pages of the program. At the end, also after a failure or Ctrl+C, the user's own pages come back and uploaded files go. */
async function run(test, start = path.join(__dirname, "pages.json")) {
  const pc = await connect("127.0.0.1"), own = pc.hello.pages, media = path.join(data, "media"), files = fs.readdirSync(media);
  const finish = async error => {
    if (error) console.error(error);
    pc.send({ t: "save", pages: own });
    await wait(500);
    for (const f of fs.readdirSync(media)) if (!files.includes(f)) fs.unlinkSync(path.join(media, f));
    process.exit(error ? 1 : process.exitCode);
  };
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => finish("Abgebrochen: " + s));
  pc.send({ t: "look", lang: "de", accent: "", background: "" });
  pc.send({ t: "save", pages: JSON.parse(fs.readFileSync(start)) });
  await wait(300);
  await test(pc).then(() => finish(), finish);
}

/** A button for the tests. */
const key = (id, ...actions) => ({ id, x: 0, y: 0, w: 1, h: 1, label: "", icon: "", color: "", widget: "", actions });

module.exports = { powershell, data, config, wait, ok, until, alive, windows, connect, run, key };
