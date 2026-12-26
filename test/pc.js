// Real effects on the PC: security of the web server, OBS, keys and text, sounds, autostart, discovery.
// Usage: node test/pc.js <lan-ip>. Linux with Wine, OBS (prepared by "node test/obs.js"), xdotool and PulseAudio with a sink "out";
// ffmpeg plays Twitch, and test/keylog must be running and shows what the active window receives.
const fs = require("fs"), assert = require("assert"), crypto = require("crypto"), dgram = require("dgram"), { execSync, spawn } = require("child_process");
const { data, config, wait, ok, until, connect, run, key } = require("./env.js"), ip = process.argv[2], http = `http://${ip}:7619`, token = config().Token;
const sh = c => execSync(c).toString(), log = "/tmp/s1xdeck-keys.txt", keys = () => fs.readFileSync(log, "utf8"), media = data + "/media/";

run(async () => {
  const obs = await require("./obs.js")(), phone = await connect(ip);
  assert.equal(phone.hello.local, false);

  // ---- web server ----
  const samples = 44100 * 3, tone = Buffer.alloc(44 + samples * 2);
  tone.write("RIFF", 0); tone.writeUInt32LE(36 + samples * 2, 4); tone.write("WAVEfmt ", 8); tone.writeUInt32LE(16, 16); tone.writeUInt16LE(1, 20); tone.writeUInt16LE(1, 22);
  tone.writeUInt32LE(44100, 24); tone.writeUInt32LE(88200, 28); tone.writeUInt16LE(2, 32); tone.writeUInt16LE(16, 34); tone.write("data", 36); tone.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) tone.writeInt16LE(Math.sin(i * .06) * 20000 | 0, 44 + i * 2);
  const upload = (name, body, t = token) => fetch(`${http}/upload?t=${t}&name=${encodeURIComponent(name)}`, { method: "POST", body });
  const status = async (path, body) => (await fetch(http + path, body == null ? {} : { method: "POST", body })).status;
  const { file } = await (await upload("tröte.wav", tone)).json();
  assert.equal(fs.statSync(media + file).size, tone.length);
  assert.equal((await upload("böse.exe", tone)).status, 400);
  assert.equal((await upload("x.wav", tone, "falsch")).status, 401);
  const { file: escaped } = await (await upload("..\\..\\weg.png", "x")).json();
  assert(!escaped.includes("\\") && fs.existsSync(media + escaped));
  assert.equal(await status("/media/x?t=1"), 401);
  assert.equal(await status(`/media/..%5Cconfig.json?t=${token}`), 404);
  assert.equal(await status("/claude", "{}"), 401);
  assert.equal(await status("/pair", "quatsch"), 400);
  const stranger = new WebSocket(`ws://${ip}:7619/ws?t=falsch`);
  assert.equal((await new Promise(r => stranger.onclose = r)).code, 4401);
  ok("Hochladen klappt, fremde Zugriffe und falsche Dateien abgelehnt");

  phone.send({ t: "save", pages: [...phone.hello.pages, { id: "T", name: "T", cols: 4, game: "", tiles: [
    key("cam", { type: "source", name: "Webcam", mode: "toggle" }, { type: "key", keys: "Ctrl+Shift+F9" }), key("mic", { type: "mute", name: "Mikro", mode: "toggle" }),
    key("scene", { type: "scene", name: "Pause" }), key("rec", { type: "record", mode: "toggle" }), key("clip", { type: "replay" }),
    key("live", { type: "stream", mode: "on" }, { type: "record", mode: "on" }, { type: "stopsounds" }), key("end", { type: "stream", mode: "off" }, { type: "record", mode: "off" }),
    key("hot", { type: "key", keys: "Ctrl+Shift+F9" }), key("f5", { type: "key", keys: "F5" }), key("emo", { type: "text", text: "Hä? 😂❤️🔥 ß€" }),
    key("sound", { type: "sound", file, volume: .5 }), key("stop", { type: "stopsounds" }),
    key("badkey", { type: "key", keys: "Quatsch" }), key("dead", { type: "source", name: "gibtsnicht", mode: "on" }, { type: "key", keys: "A" })] }] });
  await wait(300);
  assert(phone.saved, "Speichern wird bestätigt");
  const press = async (id, ms = 600) => { phone.send({ t: "press", id }); await wait(ms); };

  // ---- keys and OBS ----
  sh("W=$(xdotool search --name Testfenster); xdotool windowraise $W windowfocus $W; xdotool mousemove --window $W 200 100 click 1 key ctrl+a key BackSpace");
  await wait(500);
  fs.writeFileSync(log, "");
  const visible = async () => [(await obs("GetSceneItemEnabled", { sceneName: "Spiel", sceneItemId: 1 })).sceneItemEnabled, (await obs("GetSceneItemEnabled", { sceneName: "Pause", sceneItemId: 1 })).sceneItemEnabled];
  const v = await visible();
  await press("cam");
  assert.deepEqual(await visible(), [!v[0], !v[0]]);
  assert.equal(phone.state.obs.source.Webcam, !v[0]);
  await press("cam");
  assert.deepEqual(await visible(), v);
  assert(/DOWN F9, Shift, Control/.test(keys()) && /UP F9/.test(keys()) && /UP ControlKey/.test(keys()), keys());
  ok("Kamera in allen OBS-Szenen aus und an, der Hotkey Ctrl+Shift+F9 kommt gleichzeitig an");

  fs.writeFileSync(log, "");
  for (const id of ["hot", "f5", "hot", "emo", "f5"]) phone.send({ t: "press", id });
  await wait(800);
  assert.equal(keys().match(/DOWN F5\n/g)?.length, 2, "F5 bleibt F5: " + keys());
  assert(!/DOWN (F5|Packet), /.test(keys()), keys());
  ok("Mehrere Knöpfe auf einmal: Ctrl und Shift des einen gelten nicht für den anderen");

  sh("xdotool key ctrl+a key BackSpace");
  await wait(200);
  await press("emo");
  assert(keys().trim().split("\n").filter(l => l.startsWith("TEXT")).pop().endsWith("Hä? 😂❤️🔥 ß€"), keys());
  ok("Text und Emojis kommen an");

  const muted = async () => (await obs("GetInputMute", { inputName: "Mikro" })).inputMuted, m = await muted();
  await press("mic");
  assert.equal(await muted(), !m);
  await press("mic");
  await press("scene");
  assert.equal((await obs("GetCurrentProgramScene")).currentProgramSceneName, "Pause");
  assert.equal(phone.state.obs.scene, "Pause");
  await obs("SetCurrentProgramScene", { sceneName: "Spiel" });
  await wait(500);
  assert.equal(phone.state.obs.scene, "Spiel");
  await press("rec", 1500);
  assert.equal(phone.state.obs.record, true);
  await press("rec", 2000);
  assert.equal(phone.state.obs.record, false);
  ok("Mikro, Szene, Aufnahme; Änderungen in OBS kommen am Handy an");

  // ---- going live ----
  const service = await obs("GetStreamServiceSettings"), rtmp = "rtmp://127.0.0.1:1936/live";
  const channel = key => obs("SetStreamServiceSettings", { streamServiceType: "rtmp_custom", streamServiceSettings: { server: rtmp, key } });
  phone.toasts = [];
  await channel("test"); // nobody answers there, like a wrong stream key
  await press("live");
  await until(() => phone.toasts.length, "Meldung", 25000);
  assert.match(phone.toasts.join(), /konnte nicht live gehen.*Konto verbinden/);
  assert.equal(phone.state.obs.stream, false);
  await press("end", 1500);
  assert.equal(phone.state.obs.record, false);
  const twitch = spawn("ffmpeg", ["-v", "quiet", "-listen", "1", "-i", rtmp + "/test", "-f", "null", "-"], { stdio: "ignore" });
  await wait(700);
  phone.toasts = [];
  await press("live");
  await until(() => phone.state.obs.stream && phone.state.obs.record && phone.state.live != null, "live mit Aufnahme");
  await press("live", 1000); // twice does no harm
  assert(phone.state.obs.stream && phone.state.obs.record);
  await press("end");
  await until(() => !phone.state.obs.stream && !phone.state.obs.record && phone.state.live == null, "beendet");
  await press("end", 1000);
  assert.deepEqual(phone.toasts, []);
  twitch.kill();
  await obs("SetStreamServiceSettings", service);
  ok("Live gehen startet Stream und Aufnahme, Live beenden stoppt beides, ohne Kanal kommt eine klare Meldung");

  phone.toasts = [];
  await press("clip", 1500);
  if (/aktivieren/.test(phone.toasts[0])) console.log("-- Clip nicht geprüft, der Replay-Puffer ist in OBS aus");
  else {
    assert.match(phone.toasts.join(), /läuft jetzt/);
    await wait(2500);
    await press("clip", 1500);
    assert.equal(phone.toasts.length, 1, phone.toasts.join());
    await obs("StopReplayBuffer");
    ok("Clip gespeichert");
  }

  const db = async () => (await obs("GetInputVolume", { inputName: "Mikro" })).inputVolumeDb, level = async value => { phone.send({ t: "level", key: "obs:Mikro", value }); await wait(500); return db(); };
  assert(Math.abs(await level(50) - (6 - 102 / Math.sqrt(17))) < .1);
  assert.equal(phone.state.levels["obs:Mikro"], 50);
  assert(await level(0) <= -96);
  assert(Math.abs(await level(100)) < .01);
  await obs("SetInputVolume", { inputName: "Mikro", inputVolumeDb: -20 });
  await wait(500);
  assert.equal(phone.state.levels["obs:Mikro"], 48);
  await level(100);
  ok("OBS-Regler in beide Richtungen, gleiche Kurve wie in OBS");

  // ---- sounds ----
  const sounding = () => (sh("pactl list sink-inputs short").match(/\n/g) ?? []).length, silent = sounding();
  await press("sound", 900);
  const heard = execSync("timeout 0.6 parec -d out.monitor --format=s16le --rate=44100 --channels=1 || true");
  let peak = 0;
  for (let i = 0; i + 1 < heard.length; i += 2) peak = Math.max(peak, Math.abs(heard.readInt16LE(i)));
  await press("stop", 700);
  assert.equal(sounding(), silent);
  assert(peak > 7000 && peak < 13000, "Pegel " + peak);
  const second = phone.state.app.devices.at(-1).id;
  phone.send({ t: "device2", id: second });
  await wait(300);
  assert.equal(config().Device2, second);
  await press("sound", 700);
  assert.equal(sounding(), silent + 2);
  await press("stop", 700);
  phone.send({ t: "device2", id: null });
  ok("Sound mit halber Lautstärke, auf zwei Ausgaben, und Stopp");

  // ---- the rest ----
  const autostart = () => { try { return sh(`${process.env.S1XDECK_WINE ?? "wine"} reg query 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' /v s1xdeck`); } catch { return ""; } };
  for (const on of [true, false]) {
    phone.send({ t: "autostart", on });
    await wait(400);
    assert.equal(/s1xdeck\.exe"? --tray/.test(autostart()), on);
  }
  ok("Mit Windows starten an und aus");

  sh("W=$(xdotool search --name Testfenster); xdotool windowraise $W windowfocus $W; xdotool mousemove --window $W 200 100 click 1"); // OBS showed a message that it cannot go live, and took the focus
  phone.toasts = [];
  await press("badkey");
  await press("dead");
  assert.match(phone.toasts[0], /Unbekannte Taste/);
  assert.match(phone.toasts[1], /gibt es in OBS nicht/);
  assert.match(keys(), /DOWN A/);
  ok("Fehler werden gemeldet, übrige Aktionen laufen weiter");

  const udp = dgram.createSocket("udp4"), question = "s1xdeck?" + crypto.randomUUID(), answer = new Promise(r => udp.once("message", m => r(m.toString())));
  udp.send(question, 7619, ip);
  assert.equal(await answer, "s1xdeck!" + crypto.createHmac("sha256", token).update(question).digest("hex"));
  ok("PC-Suche antwortet mit gültigem Beweis");

  const pages = config().Pages.length;
  phone.send({ t: "save", pages: "kaputt" });
  await wait(300);
  assert.equal(config().Pages.length, pages);
  ok("Kaputte Daten werden nicht gespeichert");
});
