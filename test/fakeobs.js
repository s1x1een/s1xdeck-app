// An OBS that is only made up: one scene, no camera yet. It knows as much of the protocol as s1xdeck uses for cameras.
const path = require("path"), { wsServer } = require(path.join(path.dirname(require.resolve("playwright-core/package.json", { paths: [require.resolve("playwright")] })), "lib/utilsBundle.js"));
module.exports = (cameras, port = 4455) => {
  const me = { inputs: [], vcam: false, asked: [], clients: new Set() }, device = name => `${name}:\\\\?\\usb#22${name.replace(/ /g, "_").toLowerCase()}`;
  const find = name => me.inputs.find(i => i.name === name), off = { outputActive: false, outputDuration: 0 };
  const answers = {
    GetSceneList: () => ({ currentProgramSceneName: "Szene", scenes: [{ sceneName: "Szene" }] }),
    GetSceneItemList: () => ({ sceneItems: me.inputs.map(i => ({ sourceName: i.name, sceneItemId: i.id, sceneItemEnabled: i.on, isGroup: null })) }),
    GetInputList: () => ({ inputs: me.inputs.map(i => ({ inputName: i.name, unversionedInputKind: i.kind })) }),
    GetInputKindList: () => ({ inputKinds: ["image_source", "browser_source", "dshow_input"] }),
    GetInputSettings: d => ({ inputSettings: find(d.inputName).settings }),
    SetInputSettings: d => { Object.assign(find(d.inputName).settings, d.inputSettings); return {}; },
    CreateInput: d => { const i = { id: me.inputs.length + 7, name: d.inputName, kind: d.inputKind, settings: { ...d.inputSettings }, on: d.sceneItemEnabled }; me.inputs.push(i); return { sceneItemId: i.id }; },
    RemoveInput: d => { me.inputs = me.inputs.filter(i => i.name !== d.inputName); return {}; },
    SetSceneItemTransform: d => { me.inputs.find(i => i.id === d.sceneItemId).transform = d.sceneItemTransform; return {}; },
    SetSceneItemEnabled: d => { me.inputs.find(i => i.id === d.sceneItemId).on = d.sceneItemEnabled; return {}; },
    GetInputPropertiesListPropertyItems: d => find(d.inputName) && { propertyItems: [...cameras, "OBS Virtual Camera"].map(n => ({ itemName: n, itemValue: device(n) })) },
    GetVideoSettings: () => ({ baseWidth: 1920, baseHeight: 1080 }),
    GetStreamStatus: () => off, GetRecordStatus: () => off, GetVirtualCamStatus: () => ({ outputActive: me.vcam }), StartVirtualCam: () => { me.vcam = true; return {}; },
  };
  const server = new wsServer({ port, host: "127.0.0.1" });
  server.on("connection", c => {
    me.clients.add(c);
    const say = (op, d) => c.send(JSON.stringify({ op, d }));
    say(0, { rpcVersion: 1 });
    c.on("message", m => {
      const { op, d } = JSON.parse(m);
      if (op === 1) return say(2, { negotiatedRpcVersion: 1 });
      if (op !== 6) return;
      me.asked.push(d.requestType);
      const answer = answers[d.requestType]?.(d.requestData ?? {});
      say(7, { requestType: d.requestType, requestId: d.requestId, requestStatus: { result: !!answer, code: answer ? 100 : 600, comment: answer ? undefined : "gibt es nicht" }, responseData: answer });
      if (/^(Create|Remove|Set|Start)/.test(d.requestType)) say(5, { eventType: "SceneItemEnableStateChanged", eventIntent: 128, eventData: {} });
    });
  });
  return Object.assign(me, { device, camera: () => find("s1xdeck Kamera"), close: () => new Promise(r => { for (const c of me.clients) c.terminate(); server.close(r); }) });
};
