// Choosing a camera: OBS has none at first, s1xdeck puts it there. s1xdeck must run with S1XDECK_CAMERAS="Testkamera A|Testkamera B|Testkamera C", no real OBS may run.
// Usage: node test/kamera.js
const assert = require("assert"), { config, connect, until, wait, ok } = require("./env.js");
module.exports = async () => {
  const obs = require("./fakeobs.js")(["Testkamera A", "Testkamera B"]), me = await connect("127.0.0.1"), before = structuredClone(config().Pages), tile = { id: "kam", x: 0, y: 40, w: 1, h: 1, label: "Kam", icon: "", color: "", widget: "", actions: [{ type: "cam", name: "" }, { type: "vcam", mode: "toggle" }] };
  const pick = name => me.send({ t: "pick", type: "cam", name, on: "kam" }), said = what => until(() => me.toasts.some(t => t.includes(what)), "Meldung: " + what + " statt " + JSON.stringify(me.toasts));
  try {
    const pages = structuredClone(before); pages[0].tiles.push(tile); me.send({ t: "save", pages });
    await until(() => me.state.obs.connected && me.state.obs.scene === "Szene", "OBS verbunden", 30000);
    assert.deepEqual(me.state.cams.map(c => c.name), ["Testkamera A", "Testkamera B", "Testkamera C"], "Kameras vom PC, obwohl OBS noch keine hat");
    assert.deepEqual([me.state.obs.camSources, me.state.obs.hasCam], [[], false]);
    pick("Testkamera B");
    await until(() => obs.camera()?.settings.video_device_id === obs.device("Testkamera B"), "in OBS angelegt");
    assert.deepEqual([obs.camera().kind, obs.camera().on, obs.camera().transform.boundsWidth, obs.camera().transform.alignment], ["dshow_input", true, 576, 10]);
    await said("unten rechts");
    await until(() => obs.vcam && me.state.obs.camSources[0] === "s1xdeck Kamera" && me.state.obs.cam === obs.device("Testkamera B"), "der Rest vom Knopf läuft mit, das Handy weiß es");
    pick("Testkamera A");
    await until(() => obs.camera().settings.video_device_id === obs.device("Testkamera A") && me.state.obs.cam === obs.device("Testkamera A"), "gewechselt");
    assert.equal(obs.inputs.length, 1, "keine zweite Quelle");
    me.send({ t: "pick", type: "cam", name: obs.device("Testkamera B"), on: "kam" }); // as buttons from before have it
    await until(() => obs.camera().settings.video_device_id === obs.device("Testkamera B"), "auch mit dem Namen von OBS");
    me.send({ t: "press", id: "kam", pick: "toggle" });
    await until(() => !obs.camera().on, "gehalten: aus");
    await until(() => me.state.obs.source["s1xdeck Kamera"] === false, "Handy sieht: aus");
    pick("Testkamera B");
    await until(() => obs.camera().on, "gewählt heißt an");
    me.toasts.length = 0; pick("Testkamera C"); await said("findet diese Kamera nicht");
    assert.equal(obs.camera().settings.video_device_id, obs.device("Testkamera B"), "die alte bleibt");
    obs.inputs = []; me.send({ t: "lookaround" }); await until(() => !me.state.obs.hasCam, "ohne Kamera");
    me.toasts.length = 0; pick("Testkamera C"); await said("findet diese Kamera nicht"); await wait(300);
    assert.equal(obs.inputs.length, 0, "nichts bleibt übrig");
    me.toasts.length = 0; me.send({ t: "press", id: "kam", pick: "toggle" }); await said("wähl eine aus");
    await obs.close();
    await until(() => !me.state.obs.connected, "OBS weg");
    me.toasts.length = 0; pick("Testkamera A"); await said("OBS läuft gerade nicht");
    ok("Kamera: Liste vom PC, erste kommt von selbst in OBS, wechseln, halten = an und aus, klare Meldungen");
  } finally { await obs.close().catch(() => { }); me.send({ t: "save", pages: before }); await wait(400); me.close(); }
};
if (require.main === module) module.exports().then(() => process.exit(), e => { console.error(e); process.exit(1); });
