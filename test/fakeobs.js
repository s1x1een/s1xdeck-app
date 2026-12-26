// An OBS that is only made up. It knows as much of the protocol as s1xdeck uses for cameras, and keeps its scene collection in a file as the real one does.
const fs = require("fs"), path = require("path"), { data } = require("./env.js"), { wsServer } = require(path.join(path.dirname(require.resolve("playwright-core/package.json", { paths: [require.resolve("playwright")] })), "lib/utilsBundle.js"));
module.exports = (cameras, port = 4455) => {
  const dir = path.join(data, "../obs-studio/basic/scenes"), collection = "s1xdeck Test", file = name => path.join(dir, name.replace(/\W/g, "_") + ".json"), save = (name, more) => fs.writeFileSync(file(name), JSON.stringify({ name, sources: [], ...more }));
  fs.mkdirSync(dir, { recursive: true });
  save(collection, { "virtual-camera": { type2: 3 }, keep: "ü 1.50" });
  // held: cameras another program has open right now
  const me = { scenes: { Szene: [] }, inputs: [], onAir: "Szene", vcam: false, shows: "", live: false, held: new Set(), collection, collections: [collection], asked: [], clients: new Set() }, device = name => `${name}:\\\\?\\usb#22${name.replace(/ /g, "_").toLowerCase()}`;
  let id = 6;
  const input = name => me.inputs.find(i => i.name === name), all = d => me.scenes[d.sceneName], item = d => all(d)?.find(i => i.id === d.sceneItemId), off = { outputActive: false, outputDuration: 0 };
  const add = (scene, source, on) => { const i = { id: ++id, source, on, transform: { positionX: 0, positionY: 0, rotation: 0, scaleX: 1, scaleY: 1, alignment: 5, boundsType: "OBS_BOUNDS_NONE", boundsAlignment: 0, boundsWidth: 0, boundsHeight: 0, cropLeft: 0, cropRight: 0, cropTop: 0, cropBottom: 0 } }; me.scenes[scene].push(i); return i; };
  const size = i => { const c = input(i.source), seen = c.kind !== "dshow_input" || c.settings.video_device_id && !me.held.has(c.settings.video_device_id); return seen ? [1280, 720] : [0, 0]; };
  // The real one writes its file anew after every change, and for a moment there is none.
  let gone, back = () => { clearTimeout(gone); if (gone) fs.renameSync(file(me.collection) + ".bak", file(me.collection)); gone = null; };
  const write = () => { if (gone) return; fs.renameSync(file(me.collection), file(me.collection) + ".bak"); gone = setTimeout(back, 250); };
  const load = name => { back(); me.collection = name; if (!me.collections.includes(name)) { me.collections.push(name); save(name); } me.shows = (v => v?.type2 === 1 ? v.scene : "")(JSON.parse(fs.readFileSync(file(name)))["virtual-camera"]); return {}; };
  const answers = {
    GetSceneList: () => ({ currentProgramSceneName: me.onAir, scenes: Object.keys(me.scenes).map(sceneName => ({ sceneName })) }),
    SetCurrentProgramScene: d => { me.onAir = d.sceneName; return {}; },
    CreateScene: d => { me.scenes[d.sceneName] = []; return {}; },
    GetSceneItemList: d => ({ sceneItems: all(d).map((i, n) => ({ sourceName: i.source, sceneItemId: i.id, sceneItemEnabled: i.on, sceneItemIndex: n, isGroup: null })) }),
    GetInputList: () => ({ inputs: me.inputs.map(i => ({ inputName: i.name, unversionedInputKind: i.kind })) }),
    GetInputKindList: () => ({ inputKinds: ["image_source", "browser_source", "dshow_input"] }),
    GetInputSettings: d => ({ inputSettings: input(d.inputName).settings }),
    SetInputSettings: d => { Object.assign(input(d.inputName).settings, d.inputSettings); return {}; },
    CreateInput: d => { me.inputs.push({ name: d.inputName, kind: d.inputKind, settings: { ...d.inputSettings }, filters: [] }); return { sceneItemId: add(d.sceneName, d.inputName, d.sceneItemEnabled).id }; },
    RemoveInput: d => { me.inputs = me.inputs.filter(i => i.name !== d.inputName); for (const s in me.scenes) me.scenes[s] = me.scenes[s].filter(i => i.source !== d.inputName); return {}; },
    CreateSceneItem: d => ({ sceneItemId: add(d.sceneName, d.sourceName, d.sceneItemEnabled).id }),
    GetInputMute: d => { const i = input(d.inputName); return i?.kind === "wasapi_input_capture" && { inputMuted: !!i.muted }; }, SetInputMute: d => { input(d.inputName).muted = d.inputMuted; return {}; },
    GetSourceFilterList: d => ({ filters: input(d.sourceName)?.filters ?? [] }),
    GetSourceFilter: d => input(d.sourceName)?.filters.find(f => f.filterName === d.filterName), SetSourceFilterEnabled: d => { input(d.sourceName).filters.find(f => f.filterName === d.filterName).filterEnabled = d.filterEnabled; return {}; },
    GetSceneTransitionList: () => ({ currentSceneTransitionName: me.transition ?? "Schnitt", transitions: ["Schnitt", "Überblenden"].map(transitionName => ({ transitionName })) }), SetCurrentSceneTransition: d => { me.transition = d.transitionName; return {}; },
    GetStudioModeEnabled: () => ({ studioModeEnabled: !!me.studio }), SetStudioModeEnabled: d => { me.studio = d.studioModeEnabled; return {}; }, SetCurrentPreviewScene: d => { me.preview = d.sceneName; return {}; }, TriggerStudioModeTransition: () => { if (!me.studio) return; me.onAir = me.preview; return {}; },
    CreateSourceFilter: d => { input(d.sourceName).filters.push({ filterName: d.filterName, filterKind: d.filterKind, filterSettings: d.filterSettings }); return {}; },
    GetSceneItemTransform: d => { const i = item(d); if (!i) return; const t = i.transform, [w, h] = size(i), free = t.boundsType === "OBS_BOUNDS_NONE"; return { sceneItemTransform: { ...t, sourceWidth: w, sourceHeight: h, width: free ? w * t.scaleX : t.boundsWidth, height: free ? h * t.scaleY : t.boundsHeight } }; },
    SetSceneItemTransform: d => { const t = d.sceneItemTransform; if (t.boundsWidth < 1 || "sourceWidth" in t) return; Object.assign(item(d).transform, t); return {}; },
    SetSceneItemIndex: () => ({}),
    SetSceneItemEnabled: d => { item(d).on = d.sceneItemEnabled; return {}; },
    GetInputPropertiesListPropertyItems: d => input(d.inputName) && { propertyItems: [...cameras, "OBS Virtual Camera"].map(n => ({ itemName: n, itemValue: device(n) })) },
    GetVideoSettings: () => ({ baseWidth: 1920, baseHeight: 1080 }),
    StartStream: () => { me.live = true; me.since = Date.now(); setTimeout(() => me.event("StreamStateChanged", { outputState: "OBS_WEBSOCKET_OUTPUT_STARTED" }), 60); return {}; }, StopStream: () => { me.live = false; setTimeout(() => me.event("StreamStateChanged", { outputState: "OBS_WEBSOCKET_OUTPUT_STOPPED" }), 60); return {}; },
    GetStreamStatus: () => ({ ...off, outputActive: me.live, outputReconnecting: !!me.again, outputDuration: Date.now() - (me.since ?? Date.now()), outputSkippedFrames: me.skipped ?? 0, outputTotalFrames: me.frames ?? 0 }), GetRecordStatus: () => me.records ? { outputActive: true, outputDuration: Date.now() - me.records } : off, GetVirtualCamStatus: () => ({ outputActive: me.vcam }), StartVirtualCam: () => { me.vcam = true; return {}; }, StopVirtualCam: () => { me.vcam = false; return {}; },
    GetSceneCollectionList: () => ({ currentSceneCollectionName: me.collection, sceneCollections: me.collections }), CreateSceneCollection: d => load(d.sceneCollectionName), SetCurrentSceneCollection: d => load(d.sceneCollectionName),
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
      if (/^(Create|Remove|Set)(?!.*Collection)/.test(d.requestType)) write();
      const answer = answers[d.requestType]?.(d.requestData ?? {});
      say(7, { requestType: d.requestType, requestId: d.requestId, requestStatus: { result: !!answer, code: answer ? 100 : 600, comment: answer ? undefined : "gibt es nicht" }, responseData: answer });
      if (/^(Create|Remove|Set|Start|Trigger)/.test(d.requestType)) say(5, { eventType: d.requestType === "SetSourceFilterEnabled" ? "SourceFilterEnableStateChanged" : "SceneItemEnableStateChanged", eventIntent: 128, eventData: {} });
    });
  });
  const seen = scene => (me.scenes[scene] ?? []).filter(i => i.on).map(i => i.source);
  return Object.assign(me, { device, seen, item: (scene, source) => me.scenes[scene]?.find(i => i.source === source), file: () => back() || JSON.parse(fs.readFileSync(file(collection))), event: (eventType = "x", eventData = {}) => { for (const c of me.clients) c.send(JSON.stringify({ op: 5, d: { eventType, eventData } })); },
    add: (scene, name, kind, settings, transform) => { me.inputs.push({ name, kind, settings, filters: [] }); Object.assign(add(scene, name, true).transform, transform); },
    close: () => new Promise(r => { clearTimeout(gone); for (const f of fs.readdirSync(dir).filter(f => /^s1xdeck_(Test|_kurz_)/.test(f))) fs.unlinkSync(path.join(dir, f)); for (const c of me.clients) c.terminate(); server.close(r); }) });
};
