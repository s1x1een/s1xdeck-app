// A second program that talks to OBS. "node test/obs.js" once creates the scenes and sources the tests use.
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { data } = require("./env.js");
const hash = s => crypto.createHash("sha256").update(s).digest("base64");

const connect = () => new Promise((done, failed) => {
  const conf = JSON.parse(fs.readFileSync(path.join(data, "../obs-studio/plugin_config/obs-websocket/config.json"), "utf8").replace(/^\uFEFF/, ""));
  const ws = new WebSocket("ws://127.0.0.1:" + conf.server_port), waiting = {};
  let n = 0;
  ws.onerror = () => failed(new Error("OBS läuft nicht, oder sein WebSocket-Server ist aus."));
  ws.onmessage = e => {
    const { op, d } = JSON.parse(e.data);
    if (op === 0) ws.send(JSON.stringify({ op: 1, d: { rpcVersion: 1, eventSubscriptions: 0,
      authentication: d.authentication && hash(hash(conf.server_password + d.authentication.salt) + d.authentication.challenge) } }));
    if (op === 2) done((requestType, requestData) => new Promise(r => {
      waiting[++n] = r;
      ws.send(JSON.stringify({ op: 6, d: { requestType, requestId: String(n), requestData } }));
    }));
    if (op === 7) waiting[d.requestId](d.requestStatus.result ? d.responseData ?? {} : { error: d.requestStatus.comment });
  };
});
module.exports = connect;

if (require.main === module) connect().then(async obs => {
  for (const sceneName of ["Spiel", "Pause"]) await obs("CreateScene", { sceneName });
  await obs("CreateInput", { sceneName: "Spiel", inputName: "Webcam", inputKind: "color_source_v3", inputSettings: {} });
  await obs("CreateSceneItem", { sceneName: "Pause", sourceName: "Webcam" });
  await obs("CreateInput", { sceneName: "Spiel", inputName: "Mikro", inputKind: "pulse_input_capture", inputSettings: {} });
  await obs("SetCurrentProgramScene", { sceneName: "Spiel" });
  process.exit();
});
