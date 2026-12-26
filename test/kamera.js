// Cameras in the stream and in Discord. OBS is made up and has no camera at first. s1xdeck must run with S1XDECK_CAMERAS="Testkamera A|Testkamera B|Testkamera C", no real OBS may run.
// Usage: node test/kamera.js
const assert = require("assert"), { config, connect, until, wait, ok, key } = require("./env.js");
const A = "Testkamera A", B = "Testkamera B", C = "Testkamera C", a = "Kamera: " + A, b = "Kamera: " + B, own = "s1xdeck Discord";
module.exports = async () => {
  const obs = require("./fakeobs.js")([A, B]), me = await connect("127.0.0.1"), cams = scene => obs.seen(scene).filter(s => s.startsWith("Kamera")), before = structuredClone(config().Pages);
  const said = async what => { await until(() => me.toasts.some(t => t.includes(what)), "Meldung: " + what + " statt " + JSON.stringify(me.toasts)); me.toasts.length = 0; };
  const pick = (type, name, mode, on) => me.send({ t: "pick", type, name, mode, on }), press = id => me.send({ t: "press", id }), see = (scene, ...what) => until(() => String(cams(scene)) === String(what), `${scene}: ${what} statt ${cams(scene)}`), box = (scene, source) => { const t = obs.item(scene, source).transform; return [t.positionX, t.positionY, t.boundsWidth, t.boundsHeight].map(Math.round); };
  try {
    const pages = structuredClone(before);
    pages[0].tiles.push({ ...key("kam", { type: "cam", name: "" }, { type: "vcam", mode: "toggle" }), y: 40 }, { ...key("dnext", { type: "dcamdev", name: "next" }), y: 41 }, { ...key("full", { type: "view", name: "now", mode: "full" }), y: 42 }, { ...key("react", { type: "view", name: A, mode: "reaction" }), y: 43 });
    me.send({ t: "save", pages });
    await until(() => me.state.obs.connected && me.state.obs.scene === "Szene", "OBS verbunden", 30000);
    assert.deepEqual(me.state.cams.map(c => c.name), [A, B, C], "Kameras vom PC, obwohl OBS noch keine hat");
    assert.equal(config().CamPage, true); assert(before.some(p => p.id === "kameras" && p.tiles.some(t => t.widget === "cams")) || before.every(p => p.id !== "kameras"), "Seite Kameras");

    // ---- in the stream ----
    pick("cam", B, "", "kam");
    await see("Szene", b); await said("unten rechts");
    assert.deepEqual([obs.inputs.length, obs.inputs[0].settings.video_device_id, obs.item("Szene", b).transform.alignment, ...box("Szene", b)], [1, obs.device(B), 10, 1882, 1042, 576, 324]);
    await until(() => obs.vcam && me.state.obs.cam === B && me.state.obs.view === "small", "der Rest vom Knopf läuft mit, das Handy weiß es");
    // The user has put it somewhere else and cut out the background: the second one goes there too and looks the same.
    Object.assign(obs.item("Szene", b).transform, { positionX: 30, positionY: 40, scaleX: .25, scaleY: .25, alignment: 5, boundsType: "OBS_BOUNDS_NONE", boundsWidth: 0, boundsHeight: 0 }); obs.inputs[0].filters.push({ filterName: "Weg", filterKind: "background_removal", filterSettings: { x: 1 } });
    pick("cam", A);
    await see("Szene", a); await until(() => me.state.obs.cam === A, "gewechselt");
    assert.deepEqual([box("Szene", a), obs.inputs[1].filters], [[30, 40, 320, 180], [{ filterName: "Weg", filterKind: "background_removal", filterSettings: { x: 1 } }]]);
    pick("cam", obs.device(B)); await see("Szene", b); // as buttons from before have it
    pick("cam", "next"); await until(() => me.toasts.some(t => t.includes("findet diese Kamera nicht")), "C kennt OBS nicht"); me.toasts.length = 0;
    assert.deepEqual([obs.seen("Szene"), obs.inputs.length], [[b], 2], "die alte bleibt, nichts Halbes übrig");
    me.send({ t: "press", id: "kam", pick: "toggle" }); await see("Szene"); await until(() => me.state.obs.view === "off", "aus");
    me.send({ t: "press", id: "kam", pick: "toggle" }); await see("Szene", b);
    ok("Kamera im Stream: jede mit eigener Quelle am selben Platz und mit denselben Filtern, halten = an und aus");

    // ---- big and back ----
    press("full"); await until(() => me.state.obs.view === "full", "Fullcam");
    assert.deepEqual([box("Szene", b), config().Big && Object.keys(config().Big).length], [[0, 0, 1920, 1080], 1]);
    pick("cam", A); await see("Szene", a); await until(() => me.state.obs.view === "full" && me.state.obs.cam === A, "die andere, genauso groß");
    assert.deepEqual([box("Szene", a), obs.item("Szene", b).transform.scaleX, obs.item("Szene", b).transform.boundsType], [[0, 0, 1920, 1080], .25, "OBS_BOUNDS_NONE"]);
    press("full"); await until(() => me.state.obs.view === "small", "zurück"); assert.deepEqual([box("Szene", a), config().Big], [[30, 40, 320, 180], {}]);
    obs.add("Szene", "Spiel", "game_capture", {}, { boundsType: "OBS_BOUNDS_STRETCH", boundsWidth: 1920, boundsHeight: 1080 }); obs.add("Szene", "Rahmen", "image_source", {}, { scaleX: .1, scaleY: .1 }); obs.event(); await wait(300);
    press("react"); await until(() => me.state.obs.view === "reaction", "Reaction");
    const t = obs.item("Szene", a).transform;
    assert.deepEqual([box("Szene", "Spiel"), box("Szene", a), obs.item("Szene", "Rahmen").transform.scaleX], [[0, 0, 1267, 1080], [1267, 0, 653, 1080], .1], "nur das Spiel macht Platz");
    assert(Math.abs((1280 - t.cropLeft - t.cropRight) / 720 - 653 / 1080) < .01, "füllt die Höhe, nichts verzerrt");
    press("full"); await until(() => me.state.obs.view === "full", "von Reaction zu Fullcam"); assert.deepEqual([box("Szene", "Spiel"), t.cropLeft], [[0, 0, 1920, 1080], 0]);
    pick("view", "now", "small"); await until(() => me.state.obs.view === "small", "klein"); assert.deepEqual(box("Szene", a), [30, 40, 320, 180]);
    // On a scene without a camera nobody is shown by surprise, but Fullcam works and leaves nothing behind.
    obs.scenes.Pause = []; obs.onAir = "Pause"; obs.event(); await until(() => me.state.obs.scene === "Pause", "Pause");
    pick("cam", A); await said("keine Kamera"); await see("Pause");
    press("full"); await see("Pause", a); press("full"); await see("Pause"); await until(() => me.state.obs.view === "off", "wieder weg");
    obs.onAir = "Szene"; obs.event(); await until(() => me.state.obs.scene === "Szene", "Szene");
    ok("Fullcam und Reaction: groß, wechseln, zurück an genau den alten Platz");

    // ---- in Discord ----
    obs.vcam = false; obs.live = true; pick("dcamdev", A); await said("während du live bist"); assert.equal(obs.shows, "");
    obs.live = false; press("dnext"); await said("Wähl jetzt in Discord einmal");
    assert.deepEqual([obs.shows, obs.vcam, obs.collection, obs.file().keep, obs.file()["virtual-camera"].scene], [own, true, "s1xdeck Test", "ü 1.50", own]);
    await see(own, a); assert.deepEqual([box(own, a), cams("Szene"), me.state.obs.scenes.includes(own)], [[0, 0, 1920, 1080], [a], false]);
    obs.live = true; press("dnext"); await see(own, b); await until(() => me.state.obs.dcamdev === B, "Handy weiß es"); assert.deepEqual(cams("Szene"), [a], "der Stream bleibt, wie er ist");
    obs.asked.length = 0; pick("dcamdev", A); await see(own, a); await wait(300); assert(!obs.asked.some(r => /Collection$/.test(r) || r === "CreateInput"), "nur beim ersten Mal");
    obs.held.add(obs.device(B)); pick("dcamdev", B); await see(own, b); await said("Meist hält sie ein anderes Programm fest"); obs.held.clear();
    me.send({ t: "press", id: "kam", pick: "toggle" }); await see("Szene"); assert.deepEqual(cams(own), [b], "Kamera im Stream aus, in Discord nicht");
    ok("Kamera in Discord: eigenes Bild hinter der virtuellen Kamera, einmal eingerichtet, wechselt auch live und unabhängig vom Stream");
    await obs.close();
    await until(() => !me.state.obs.connected, "OBS weg");
    pick("cam", A); await said("OBS läuft gerade nicht");
  } finally { await obs.close().catch(() => { }); me.send({ t: "save", pages: before }); await wait(400); me.close(); }
};
if (require.main === module) module.exports().then(() => process.exit(), e => { console.error(e); process.exit(1); });
