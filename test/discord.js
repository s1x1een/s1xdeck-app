// Discord: refused data, login, sounds, mute, reconnect, and that no secret reaches a phone. Uses the stand-in test/fakediscord and a fake discord.com.
// Usage: node test/discord.js <lan-ip>. Linux with Wine; start s1xdeck with S1XDECK_DISCORD_API=http://127.0.0.1:7700 and close the real Discord.
// It replaces the Discord data in s1xdeck, so it only runs when none is set up, or that of an earlier test.
const fs = require("fs"), path = require("path"), assert = require("assert"), http = require("http"), { config, wait, ok, until, windows, connect, run, key } = require("./env.js");
const dir = "/tmp/s1xdeck-discord/", app = "111111111111111111", secret = "geheimgeheimgeheimgeheim";
const set = file => fs.writeFileSync(dir + file, ""), unset = file => fs.unlinkSync(dir + file);
const log = () => fs.existsSync(dir + "log.txt") ? fs.readFileSync(dir + "log.txt", "utf8").trim().split("\n") : [];
const asked = () => log().filter(l => l.includes("AUTHORIZE")).length, played = () => log().filter(l => l.includes("PLAY_SOUND")).map(l => JSON.parse(l.slice(2)).args);

run(async pc => {
  assert([undefined, null, app, "999999999999999999"].includes(config().DiscordId), "Discord ist schon eingerichtet, dieser Test würde das überschreiben.");
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir);
  let refresh = "", logins = 0, redirect = false, scope = "rpc";
  http.createServer((q, r) => {
    let body = "";
    q.on("data", d => body += d).on("end", () => {
      const form = new URLSearchParams(body), no = (status, error) => { r.writeHead(status); r.end(JSON.stringify(error)); };
      if (form.get("client_secret") !== secret) return no(401, { error: "invalid_client" });
      if (form.get("grant_type") === "refresh_token") { if (form.get("refresh_token") !== refresh) return no(400, { error: "invalid_grant" }); }
      else if (!redirect) return no(400, { error: "invalid_request", error_description: 'Invalid "redirect_uri" in request.' });
      else if (form.get("code") !== "code1" || form.get("redirect_uri") !== "http://localhost") return no(400, { error: "invalid_grant" });
      refresh = "ref" + ++logins;
      r.end(JSON.stringify({ access_token: "acc" + logins, refresh_token: refresh, expires_in: 604800, token_type: "Bearer", scope }));
    });
  }).listen(7700);
  const phone = await connect(process.argv[2]), state = () => pc.state.discord, hint = (text, what) => until(() => text.test(state().hint), what);
  const setup = (id = app, s = secret) => pc.send({ t: "discord", id, secret: s });

  const before = config().DiscordSecret;
  phone.send({ t: "discord", id: app, secret: "x".repeat(32) });
  await wait(400);
  assert.equal(config().DiscordSecret, before);
  setup("abc", "kurz");
  await until(() => pc.toasts.some(t => /Client-ID/.test(t)), "Eingabe geprüft");
  ok("Einrichten geht nur am PC, die Eingabe wird geprüft");

  setup();
  await hint(/läuft gerade nicht/, "Discord aus");
  const discord = windows(path.join(__dirname, "fakediscord/bin/out/fakediscord.exe"));
  process.on("exit", () => discord.kill());
  await wait(2500);
  setup("999999999999999999");
  await hint(/Client-ID ab.*Invalid Client/, "falsche ID");
  setup(app, "falschfalschfalschfalsch");
  await hint(/Client-Secret stimmt nicht/, "falsches Secret");
  setup();
  await hint(/Redirect-Adresse/, "Redirect fehlt");
  redirect = true;
  let windowsShown = asked();
  await wait(6000);
  assert.equal(asked(), windowsShown, "fragt ungefragt noch einmal");
  set("deny");
  pc.send({ t: "discord" });
  await hint(/denied/, "abgelehnt");
  unset("deny");
  ok("Falsche ID, falsches Secret, Redirect, Ablehnung: klare Meldung, kein zweites Fenster ohne Klick");

  set("noscope");
  set("nosounds");
  pc.send({ t: "discord" });
  await until(() => state().connected && /Sounds nicht heraus.*Not authorized/.test(state().hint), "verbunden ohne Sounds");
  await wait(1500);
  assert(state().connected, "bleibt ohne Sound-Liste verbunden");
  unset("nosounds");
  phone.send({ t: "dsounds" });
  await until(() => state().sounds.length === 401 && !state().hint, "Sounds neu geladen");
  assert.deepEqual(state().sounds[0], { id: "0/1", name: "🦆 quack" });
  ok("Angemeldet, auch ohne Voice-Freigabe und ohne Sound-Liste; später 401 Sounds geladen");

  phone.send({ t: "save", pages: [...phone.hello.pages, { id: "T", name: "T", cols: 4, game: "", tiles: [
    key("quack", { type: "dsound", name: "0/1" }), key("own", { type: "dsound", name: "77/105" }), key("none", { type: "dsound", name: "" }),
    key("mute", { type: "dmute", mode: "toggle" }), key("off", { type: "dmute", mode: "off" }), key("on", { type: "dmute", mode: "on" }), key("deaf", { type: "ddeaf", mode: "toggle" }),
    key("cam", { type: "dcam", mode: "toggle" }), key("camon", { type: "dcam", mode: "on" }), key("share", { type: "dshare", mode: "toggle" }), key("leave", { type: "dleave" }),
    key("later", { type: "wait", seconds: 1 }, { type: "dsound", name: "0/1" })] }] });
  await wait(300);
  const press = async (id, ms = 500) => { phone.send({ t: "press", id }); await wait(ms); };
  await press("quack");
  await press("own");
  assert.deepEqual(played(), [{ guild_id: "0", sound_id: "1" }, { guild_id: "77", sound_id: "105" }]);
  phone.toasts = [];
  await press("none");
  assert.match(phone.toasts[0], /kein Discord-Sound/);
  set("novoice");
  await press("quack");
  assert.match(phone.toasts[1], /voice channel/);
  unset("novoice");
  const count = played().length;
  await press("later");
  assert.equal(played().length, count);
  await wait(900);
  assert.equal(played().length, count + 1);
  ok("Discord-Sounds werden abgespielt, Fehler gemeldet, Warten zwischen Aktionen");

  for (const [id, what, on] of [["mute", "dmute", false], ["mute", "dmute", true], ["off", "dmute", false], ["on", "dmute", true], ["deaf", "ddeaf", false], ["deaf", "ddeaf", true]]) {
    await press(id);
    assert.equal(state()[what], on, id);
  }
  await wait(2000);
  assert.equal(phone.toasts.length, 2, "Meldung trotz Erfolg: " + phone.toasts[2]);
  set("mute");
  await until(() => !state().dmute, "Änderung in Discord");
  set("ping");
  await until(() => log().some(l => l.startsWith("4 ")), "Antwort auf Ping");
  ok("Mikro und Ton umschalten, eine Änderung in Discord kommt am Handy an");

  // Camera and screen sharing need more rights than the login above got.
  phone.toasts = [];
  assert.equal(state().video, false);
  await press("cam");
  assert.match(phone.toasts[0], /neue Freigabe/);
  unset("noscope");
  set("novideo");
  scope = "rpc rpc.voice.read rpc.voice.write";
  const again = async () => { const n = logins; pc.send({ t: "discord" }); await until(() => logins > n && state().connected, "neu freigegeben"); await wait(300); };
  await again();
  assert.equal(state().video, false, "Discord gibt die Kamera nicht frei, der Rest geht weiter");
  unset("novideo");
  scope += " rpc.video.read rpc.video.write rpc.screenshare.read rpc.screenshare.write";
  await again();
  assert.equal(state().video, true);
  await press("cam");
  assert.equal(state().dcam, true);
  await press("camon"); // is on already, must not switch it off
  assert.equal(state().dcam, true);
  await press("cam");
  assert.equal(state().dcam, false);
  await press("share");
  assert.equal(state().dshare, true);
  await press("leave");
  assert(log().some(l => l.includes("SELECT_VOICE_CHANNEL") && JSON.parse(l.slice(2)).args.channel_id === null));
  assert.equal(phone.toasts.length, 1, phone.toasts.join());
  ok("Discord-Kamera, Bildschirm teilen und auflegen; ohne Freigabe eine klare Meldung");

  set("quit");
  await until(() => !state().connected, "Discord zu");
  phone.toasts = [];
  await press("quack");
  assert.match(phone.toasts[0], /nicht verbunden/);
  windowsShown = asked();
  await until(() => state().connected, "wieder da", 12000);
  assert.equal(asked(), windowsShown);
  ok("Discord neu gestartet: verbindet von selbst, ohne neue Freigabe");

  for (const word of [secret, refresh, '"access']) assert(!phone.all.includes(word) && !pc.all.includes(word), word);
  ok("Secret und Token gehen nie ans Handy");
});
