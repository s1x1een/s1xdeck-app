"use strict";
const $ = id => document.getElementById(id);
const token = new URLSearchParams(location.search).get("t") || "";
const only = decodeURIComponent(/^\/p\/([^/]+)$/.exec(location.pathname)?.[1] ?? ""); // the one page this window on the PC shows
const COLORS = ["", "#7d1a28", "#7a4a1e", "#5f5a22", "#2a5a3c", "#23545c", "#33497f", "#533a72"];

// What a button can do. `make` is the stored action, `icon` and `label` the first look of a new button.
const ACTIONS = {
  source: { name: "Kamera / Quelle in OBS an/aus", icon: "i:video", label: "Kamera", make: { name: "", mode: "toggle" } },
  scene: { name: "Szene in OBS wechseln", icon: "i:clapperboard", label: "Szene wechseln", make: { name: "" } },
  mute: { name: "Mikro / Ton in OBS an/aus", icon: "i:mic", label: "Mikro", make: { name: "", mode: "toggle" } },
  stream: { name: "Live an/aus", icon: "i:radio", label: "Live", hold: true, make: { mode: "toggle" } },
  record: { name: "Aufnahme an/aus", icon: "i:circle-dot", label: "Aufnahme", make: { mode: "toggle" } },
  replay: { name: "Letzte Sekunden als Clip speichern (OBS)", icon: "i:scissors", label: "Clip", make: {} },
  vcam: { name: "Virtuelle Kamera an/aus", icon: "i:webcam", label: "Virtuelle Kamera", make: { mode: "toggle" } },
  dmute: { name: "Discord-Mikro an/aus", icon: "i:mic", label: "Discord-Mikro", make: { mode: "toggle" } },
  ddeaf: { name: "Discord-Ton an/aus", icon: "i:headphones", label: "Discord-Ton", make: { mode: "toggle" } },
  dcam: { name: "Discord-Kamera an/aus", icon: "i:video", label: "Discord-Kamera", make: { mode: "toggle" } },
  dshare: { name: "Bildschirm in Discord teilen", icon: "i:screen-share", label: "Teilen", make: { name: "", mode: "toggle" } },
  dleave: { name: "In Discord auflegen", icon: "i:phone-off", label: "Auflegen", make: {} },
  cam: { name: "Kamera im Stream wechseln (OBS)", icon: "i:switch-camera", label: "Kamera wechseln", make: { name: "" } },
  view: { name: "Fullcam oder Reaction: Kamera groß und zurück (OBS)", icon: "i:maximize", label: "Fullcam", make: { name: "now", mode: "full" } },
  dcamdev: { name: "Kamera in Discord wechseln", icon: "i:switch-camera", label: "Discord-Cam wechseln", make: { name: "next" } },
  micdev: { name: "Mikro wechseln", icon: "i:arrow-left-right", label: "Mikro wechseln", make: { name: "" } },
  outdev: { name: "Ton-Ausgabe wechseln (Kopfhörer, Boxen)", icon: "i:headphones", label: "Ton-Ausgabe", make: { name: "" } },
  dsound: { name: "Discord-Sound abspielen", icon: "i:megaphone", label: "Discord-Sound", make: { name: "" } },
  mic: { name: "Mikro überall an/aus", icon: "i:mic", label: "Mikro überall", make: { name: "", mode: "toggle" } },
  volume: { name: "Lautstärke von PC, Spotify, Discord …", icon: "i:volume-2", label: "Lauter", make: { name: "master", mode: "up" } },
  sound: { name: "Eigenen Sound abspielen", icon: "i:music", label: "Sound", make: { file: "", volume: 1 } },
  stopsounds: { name: "Alle eigenen Sounds stoppen", icon: "i:volume-x", label: "Sounds aus", make: {} },
  open: { name: "Programm / Link öffnen", icon: "i:rocket", label: "Öffnen", make: { target: "" } },
  text: { name: "Emoji / Text tippen", icon: "", label: "", make: { text: "😂" } },
  key: { name: "Hotkey drücken", icon: "i:keyboard", label: "Hotkey", make: { keys: "" } },
  music: { name: "Musik pausieren, weiterspielen, nächstes Lied", icon: "i:pause", label: "Pause", make: { mode: "pause" } },
  medal: { name: "Medal-Clip speichern", icon: "i:scissors", label: "Medal-Clip", make: { keys: "F8" } },
  lyrics: { name: "Songtext auf dem Bildschirm an/aus", icon: "i:type", label: "Songtext", make: { mode: "toggle" } },
  timer: { name: "Countdown starten (Overlay, Stream, Kachel)", icon: "i:timer", label: "Countdown", make: { mode: "toggle", minutes: 5 } },
  panic: { name: "Panik: Mikro stumm, Kamera aus, Pause-Szene", icon: "i:shield-alert", label: "Panik", make: { name: "" } },
  speak: { name: "Vorlesen: Text, Chat, Stopp", icon: "i:speech", label: "Vorlesen", make: { mode: "say", text: "" } },
  watch: { name: "Timer oder Stoppuhr auf dem Knopf", icon: "i:timer", label: "Stoppuhr", make: { mode: "up", minutes: 5 } },
  filter: { name: "Filter in OBS an/aus", icon: "i:sliders-horizontal", label: "Filter", make: { name: "", mode: "toggle" } },
  transition: { name: "Szenen-Übergang in OBS wählen", icon: "i:arrow-left-right", label: "Übergang", make: { name: "" } },
  studio: { name: "Studio-Modus in OBS", icon: "i:layers", label: "Studio-Modus", make: { mode: "toggle" } },
  stage: { name: "Stream-Overlay steuern (Zähler, Glücksrad, Umfrage …)", icon: "i:monitor", label: "Overlay", make: { name: "", mode: "test", row: 0 } },
  twitch: { name: "Twitch: Titel, Umfrage, Raid, Werbung, Chat …", icon: "i:message-circle", label: "Twitch", make: twitchMake("title") },
  overlay: { name: "Gespeichertes Overlay laden", icon: "i:layers", label: "Overlay", make: { name: "" } },
  pc: { name: "PC sperren, Standby, neu starten, aus", icon: "i:lock", label: "Sperren", make: { name: "lock" } },
  page: { name: "Andere Seite öffnen", icon: "i:folder", label: "Seite", make: { page: "" } },
  claude: { name: "Claude-Fenster öffnen", icon: "i:bot", label: "Claude", make: {} },
  wait: { name: "Warten (zwischen zwei Aktionen)", icon: "i:hourglass", label: "", make: { seconds: 2 } },
};
// Where a tap on a display leads if the button does nothing else: a page we deliver, or one that has such a thing on it.
const LEADS = { cpu: "pc", cpuTemp: "pc", gpu: "pc", gpuTemp: "pc", ram: "pc", game: "pc", song: "ton", live: "live", claude5: "claude", claudeWeek: "claude", rec: "live", lost: "live", timer: "live", viewers: "live", play: "pc", net: "pc" };
const HAS = { pc: ["cpu", "cpuTemp", "gpu", "ram"], ton: ["mixer"], live: ["scenes", "live"], chat: ["chat"] };
const widgetName = w => w.filter(Boolean).join(" ");
const vol = (name, mode) => [{ type: "volume", name, mode }], hotkey = keys => [{ type: "key", keys }], power = name => [{ type: "pc", name }];
// The choice for a new button: an action from above, or ready to use as [label, icon, actions, hold to press].
const READY = {
  "Live und OBS": [["Live gehen (mit Aufnahme)", "i:radio", [{ type: "stream", mode: "on" }, { type: "record", mode: "on" }, { type: "stopsounds" }], true],
    ["Live beenden", "i:square", [{ type: "stream", mode: "off" }, { type: "record", mode: "off" }], true], "record", "scene", "cam", ["Fullcam (noch einmal: zurück)", "i:maximize", [{ type: "view", name: "now", mode: "full" }]], ["Countdown 5 Minuten", "i:timer", [{ type: "timer", mode: "toggle", minutes: 5 }]], ["Timer (auf dem Knopf)", "i:timer", [{ type: "watch", mode: "down", minutes: 5 }]], ["Stoppuhr (auf dem Knopf)", "i:timer", [{ type: "watch", mode: "up", minutes: 5 }]], "filter", "transition", "studio", ["Vorschau auf Sendung (Studio-Modus)", "i:monitor", [{ type: "studio", mode: "swap" }]], ["Reaction (Kamera groß neben dem Bild)", "i:panel-right", [{ type: "view", name: "now", mode: "reaction" }]], "source", "mute", "replay", "vcam"],
  "Abläufe, Panik, Vorlesen": [...FLOWS(), "speak", ["Vorlesen stoppen", "i:volume-x", [{ type: "speak", mode: "stop" }]], ["Chat vorlesen an/aus", "i:speech", [{ type: "speak", mode: "chat" }]]],
  "Twitch": twitchReady(),
  "Discord": [["Discord-Cam wechseln (hin und her)", "i:switch-camera", [{ type: "dcamdev", name: "next" }]], "dmute", "ddeaf", "dcam", "dshare", "dleave", "dsound"],
  "Ton und Mikro": ["mic", "micdev", "outdev", ["PC-Ton komplett aus/an", "i:volume-2", vol("master", "toggle")], ["Lauter", "i:volume-2", vol("master", "up")], ["Leiser", "i:volume-1", vol("master", "down")], "volume", "sound", "stopsounds"],
  "Musik": [["Play / Pause", "i:play", hotkey("MediaPlayPause")], ["Musik pausieren", "i:pause", [{ type: "music", mode: "pause" }]], ["Musik weiterspielen", "i:play", [{ type: "music", mode: "play" }]], ["Weiter", "i:skip-forward", hotkey("MediaNextTrack")], ["Zurück", "i:skip-back", hotkey("MediaPreviousTrack")],
    ["Spotify lauter", "i:volume-2", vol("app:Spotify", "up")], ["Spotify leiser", "i:volume-1", vol("app:Spotify", "down")], ["Spotify-Ton aus/an", "i:volume-2", vol("app:Spotify", "toggle")], "lyrics", "overlay"],
  "Clips": [["Medal-Clip (F8)", "i:scissors", [{ type: "medal", keys: "F8" }]], ["Medal-Aufnahme (Alt+F7)", "i:film", [{ type: "medal", keys: "Alt+F7" }]], ["Bildschirmfoto", "i:camera", hotkey("Win+PrintScreen")], ["Ausschnitt kopieren", "i:image", hotkey("Win+Shift+S")]],
  "PC und Programme": ["open", "text", "key", ["Desktop zeigen", "i:app-window", hotkey("Win+D")], ["Task-Manager", "i:cpu", hotkey("Ctrl+Shift+Escape")], ["Vollbild (F11)", "i:monitor", hotkey("F11")], ["Fenster schließen", "i:x", hotkey("Alt+F4"), true],
    ["Kopieren", "i:layers", hotkey("Ctrl+C")], ["Einfügen", "i:layers", hotkey("Ctrl+V")], ["Rückgängig", "i:skip-back", hotkey("Ctrl+Z")],
    ["PC sperren", "i:lock", power("lock")], ["Bildschirm aus, PC läuft weiter", "i:monitor", power("dark")], ["Standby", "i:moon", power("sleep"), true], ["Neu starten", "i:rotate-cw", power("restart"), true], ["Herunterfahren", "i:power", power("shutdown"), true], "page", "claude"],
};
const WIDGETS = {
  cpu: ["CPU", "%"], cpuTemp: ["CPU", "°C"], gpu: ["GPU", "%"], gpuTemp: ["GPU", "°C"], ram: ["RAM", "%"],
  claude5: ["Claude, 5 Stunden", "%"], claudeWeek: ["Claude, Woche", "%"],
  game: ["Aktives Spiel", ""], song: ["Spotify", ""], live: ["Live seit", ""], rec: ["Aufnahme seit", ""], timer: ["Countdown", ""], play: ["Spielzeit", ""], net: ["Internet", ""], lost: ["Verlorene Bilder", ""], clock: ["Uhrzeit", ""], viewers: ["Zuschauer auf Twitch", ""], followers: ["Follower auf Twitch", ""], subs: ["Subs auf Twitch", ""], chat: ["Live-Chat", ""], mixer: ["Mischpult", ""], cams: ["Kamera-Mischpult", ""], scenes: ["OBS-Szenen", ""],
};
const BOXES = { chat: 4, mixer: 3, cams: 4, scenes: 2 }; // these hold more than one thing to tap, and need so many rows
// Actions with a state, and what it is called: [on, off].
const LAMPS = { source: ["An", "Aus"], scene: ["Aktiv", ""], stream: ["Live", "Offline"], record: ["Läuft", "Aus"], vcam: ["An", "Aus"], dcam: ["An", "Aus"], dshare: ["An", "Aus"],
  mute: ["An", "Stumm"], dmute: ["An", "Stumm"], ddeaf: ["An", "Stumm"], mic: ["An", "Stumm"], volume: ["An", "Stumm"], cam: ["Aktiv", ""], dcamdev: ["Aktiv", ""], view: ["An", "Aus"], micdev: ["Aktiv", ""], outdev: ["Aktiv", ""], overlay: ["Aktiv", ""], lyrics: ["An", "Aus"], timer: ["Läuft", "Aus"], stage: ["Läuft", "Aus"], twitch: ["An", "Aus"], watch: ["Läuft", "Pause"], panic: ["Aktiv", ""], speak: ["An", "Aus"], filter: ["An", "Aus"], transition: ["Aktiv", ""], studio: ["An", "Aus"], pc: ["An", ""] };
// A button without a name for these asks when it is pressed.
/** A camera as a button has it stored: what Windows calls it, or OBS in buttons from before. */
const camera = id => state.cams.find(c => c.id === id || c.also && c.also === id)?.id;
const CAMS = ["cam", "dcamdev", "view"];
const CHOICES = { overlay: s => [s.overlays.list.map(name => ({ id: name, name })), s.overlays.now], scene: s => [s.obs.scenes?.map(name => ({ id: name, name })), s.obs.scene], transition: s => [s.obs.transitions?.map(name => ({ id: name, name })), s.obs.transition], dsound: s => [s.discord.sounds], cam: s => [s.cams, s.obs.cam], view: s => [s.cams, s.obs.cam], dcamdev: s => [s.cams, s.obs.dcamdev], micdev: s => [s.mics, s.mics.find(d => d.main)?.id], outdev: s => [s.outputs, s.outputs.find(d => d.main)?.id] }; // [all, the one in use]
const CROSSED = { "i:mic": "i:mic-off", "i:video": "i:video-off", "i:volume-2": "i:volume-x", "i:headphones": "i:headphone-off" };

let ws, via = "wlan", heard = 0, local = false, pages = [], current = 0, state = null, editing = false, selected = null, panel = "", code = "";
let section = "", pcName = ""; // the open part of the settings, "" is the list on a phone
let version, apps, fails = 0, saveTimer, unsent = false, onPc = [], toastTimer, lastGames = [], greeted = false, liveStart = null, tiles = [], settingsKey = "", stateAt = 0;
const draft = { id: "", secret: "" };

// ---------- language and colors ----------

// Before a phone is paired nobody knows the chosen language, so take the one of the phone.
let lang = navigator.language.startsWith("de") ? "de" : "en";
const patterns = Object.entries(EN).filter(([k]) => k.includes("{}")).map(([k, v]) => [new RegExp("^" + k.split("{}").map(s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("([^]*?)") + "$"), v]);
/** The program is written in German, en.js holds the English for it. "{}" stands for a name or number. */
function tr(text) {
  if (lang !== "en" || typeof text !== "string") return text;
  if (text in EN) return EN[text];
  for (const [r, v] of patterns) { const m = r.exec(text); if (m) { let i = 1; return v.replaceAll("{}", () => word(m[i++])); } }
  return text;
}
// shortcut: names of buttons and pages are only looked up as a whole, so the ones we deliver appear in English and one's own stay. A name that happens to be such a German word changes too.
const word = text => lang === "en" && Object.hasOwn(EN, text) ? EN[text] : text;

const fixed = []; // the German text that stands in index.html
for (const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); walk.nextNode();) if (walk.currentNode.data.trim() && !walk.currentNode.parentElement.closest("script, #language")) fixed.push([walk.currentNode, "data", walk.currentNode.data]);
for (const e of document.body.querySelectorAll("[aria-label], [placeholder]")) for (const a of ["aria-label", "placeholder"]) if (e.hasAttribute(a) && e.id !== "language") fixed.push([e.getAttributeNode(a), "value", e.getAttribute(a)]);
function setLanguage(next) {
  if (next) lang = next;
  document.documentElement.lang = lang;
  for (const [node, key, german] of fixed) node[key] = german.replace(/\S(?:[^]*\S)?/, tr);
}

const FLAGS = {
  de: ["Deutsch", '<path d="M0 0h60v40H0z"/><path fill="#d00" d="M0 13.3h60V40H0z"/><path fill="#ffce00" d="M0 26.7h60V40H0z"/>'],
  en: ["English", '<path fill="#012169" d="M0 0h60v40H0z"/><path stroke="#fff" stroke-width="8" d="m0 0 60 40m0-40L0 40"/><path stroke="#c8102e" stroke-width="3" d="m0 0 60 40m0-40L0 40"/><path stroke="#fff" stroke-width="13" d="M30 0v40M0 20h60"/><path stroke="#c8102e" stroke-width="8" d="M30 0v40M0 20h60"/>'],
};
const flags = done => Object.entries(FLAGS).map(([k, [name, svg]]) => {
  const b = el("button", { class: "btn flag", "aria-pressed": String(state?.look.lang === k), onclick: () => { if (send({ t: "look", lang: k })) done?.(); } }, el("span"), name);
  b.firstChild.innerHTML = `<svg viewBox="0 0 60 40" aria-hidden="true">${svg}</svg>`;
  return b;
});

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (hex, other, part) => "#" + rgb(hex).map((v, i) => Math.round(v + (rgb(other)[i] - v) * part).toString(16).padStart(2, 0)).join("");
const light = hex => { const [r, g, b] = rgb(hex); return (r * .3 + g * .59 + b * .11) / 255; };
let painted = "";
/** Own colors. Without them everything stays as style.css has it. */
function paint({ accent, background, picture, dim, winter }) {
  document.documentElement.classList.toggle("winter", winter !== "off");
  document.documentElement.classList.toggle("still", winter === "still");
  const now = [accent, background, picture, dim].join("|");
  if (painted === now) return;
  painted = now;
  const s = document.documentElement.style, set = (name, value) => value ? s.setProperty(name, value) : s.removeProperty(name);
  document.documentElement.classList.toggle("picture", !!picture);
  set("--picture", picture && `url("/media/${encodeURIComponent(picture)}?t=${encodeURIComponent(token)}")`);
  set("--dim", String(dim / 100));
  const a = accent || "", to = (other, part) => a && mix(a, other, part);
  set("--red", a);
  set("--red-hi", to("#ffffff", .17));
  set("--pale", to("#ffffff", .55));
  set("--ink", a && light(a) > .62 ? "#101013" : "");
  set("--glass-red", a && `linear-gradient(155deg, ${to("#ffffff", .13)}, ${to("#000000", .08)} 55%, ${to("#000000", .22)})`);
  set("--glow", a && mix(a, "#000000", .68));
  let b = background || "";
  while (b && light(b) > .16) b = mix(b, "#000000", .12); // the text on it is white
  set("--back", b);
  document.querySelector("meta[name=theme-color]").content = b || "#000000";
}

// ---------- dashboards ----------

// Every device shows one dashboard and remembers which. "" is the main one. The Android app has no storage, only cookies.
const kept = name => decodeURIComponent(new RegExp(`(?:^|; )${name}=([^;]*)`).exec(document.cookie)?.[1] ?? ""), keep = (name, value) => { document.cookie = `${name}=${encodeURIComponent(value)}; max-age=31536000; path=/; samesite=strict`; };
let board = kept("board");
// What s1xdeck opens with on this device. page: "" the first one, "last" where one was, or a certain one. back: after how many seconds away it opens anew, -1 never. game: the page of a running game comes first.
const opens = { page: kept("start"), back: +(kept("back") || 0), game: kept("startgame") !== "no" };
document.body.classList.toggle("only", !!only);
const mine = p => only ? p.id === only : (p.board || "") === board;
const boards = () => [...new Set(["", ...pages.map(p => p.board || "")])];
function useBoard(name) {
  board = name;
  keep("board", name);
  current = Math.max(0, pages.findIndex(mine));
}

const page = () => pages[current] ?? pages[0];
/** False if the PC cannot hear us. It reports every 2 s, so silence means a radio gap: taps would pile up and all go off later. */
function send(m) {
  const ok = ws?.readyState === 1 && performance.now() - heard < 4000;
  if (ok) ws.send(JSON.stringify(m)); else toast("PC nicht erreichbar.");
  return ok;
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Tiny element builder: el("button", {class, onclick, …}, ...children) */
function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k !== "value") e.setAttribute(k, v === true ? "" : ["aria-label", "title", "placeholder", "alt"].includes(k) ? tr(v) : v);
  }
  if ("value" in props) e.value = props.value; // after type, min and step, which would round it
  e.append(...flat(children).map(tr));
  return e;
}

/** A symbol ("i:radio") or an emoji. */
function picture(icon, cls = "") {
  const e = el("span", { class: cls });
  if (!icon.startsWith("i:")) { e.append(icon); return e; }
  e.className += " glyph";
  const name = icon.slice(2), d = drawing(name);
  if (!d) e.dataset.late = name;
  e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  return e;
}

function toast(text) {
  $("toast").textContent = tr(text);
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").hidden = true, 4500);
}

// ---------- connection ----------

function connect() {
  ws = new WebSocket(`ws://${location.host}/ws?t=${encodeURIComponent(token)}`);
  heard = performance.now();
  ws.onopen = () => { fails = 0; $("offline").hidden = true; };
  ws.onclose = e => {
    if (e.code === 4401) return location.replace("/");
    $("offline").hidden = false;
    window.s1xdeckApp?.lost();
    // The app searches the WLAN again when a page fails to load, which also finds a PC with a new address.
    // Unsaved edits would be lost, so they get a minute.
    if (++fails > (unsaved() ? 40 : 4) && navigator.userAgent.includes("s1xdeck-app")) return location.reload();
    setTimeout(connect, 1500);
  };
  ws.onmessage = e => {
    heard = performance.now();
    const m = JSON.parse(e.data);
    if (m.t === "hello") { local = m.local; told = ""; catchUp(m.pages); introduce(); if (local && !only && location.hash) { landing = location.hash.slice(1); history.replaceState(null, "", location.pathname + location.search); } }
    else if (m.t === "goto") lead(m.to);
    else if (m.t === "pages") setPages(m.pages);
    else if (m.t === "saved") { if (onPc.length > 1) onPc.shift(); }
    else if (m.t === "state") {
      if (version && version !== m.app.version && !unsaved()) return location.reload(); // the PC was updated, this page comes from it
      version ??= m.app.version;
      state = m;
      if (unsent && !saveTimer) savePages();
      if (m.look.lang && m.look.lang !== lang) { setLanguage(m.look.lang); draw(); if (panel === "tile") drawEditor(); if (panel === "page") drawPage(); }
      paint(m.look);
      askLanguage();
      window.s1xdeckApp?.parts?.(JSON.stringify(m.notice?.parts ?? [])); // apps before 1.3.1 only show the text
      window.s1xdeckApp?.connected(m.notice?.title ?? "", m.notice?.text ?? "", lang);
      if (pcName !== m.app.name) { pcName = m.app.name; window.s1xdeckApp?.pc?.(pcName); document.querySelector("[name=apple-mobile-web-app-title]").content = `s1xdeck ${pcName}`; } // several PCs, several symbols on the iPhone
      liveStart = m.live == null ? null : performance.now() - m.live * 1000;
      stateAt = performance.now();
      if (!opened) { opened = true; home(); }
      followGame(); update(); showAsk(); greet(); drawSettings(); showNote();
      if (landing) { lead(landing); landing = ""; }
    }
    else if (m.t === "pair") {
      code = m.code;
      drawSettings(true);
      if (code) setTimeout(() => { if (code === m.code) { code = ""; drawSettings(true); } }, 15 * 60e3); // so long the PC takes it
    }
    else if (m.t === "toast") toast(m.text);
    else if (m.t === "chat") { if (m.clear) { talk = []; seekPerson(""); } addChat(m.list); }
    else if (m.t === "stage") stageNews(m);
    else if (m.t === "alarm") ring(m.id);
    else if (m.t === "rules") { rules = m.list; if (panel === "settings" && section === "auto" && !document.activeElement?.closest("#panel select, #panel input, #panel textarea")) drawSettings(true); }
    else if (m.t === "games") gameField.show?.(m.list);
    else if (m.t === "friends") twitchFriends(m.list);
    else if (m.t === "stageadded") { stageOpen = m.id; if (panel === "settings" && section === "stage") { drawSettings(true); $("scroll").scrollTop = 0; } }
    else if (m.t === "song") { song = m; if (section === "overlays") drawSettings(); }
    else if (m.t === "overlaycode") giveOverlay(m);
    else if (m.t === "tabcode") copy(m.code, m.code.length > 1900 ? "Code kopiert. Für eine Discord-Nachricht ist er zu lang, nimm dafür die Datei." : "Code kopiert. Schick ihn weiter: oben eine Seite lange drücken → „Seite von jemandem einfügen“.");
    else if (m.t === "tab") showTab(m.page);
    else if (m.t === "pressed") pressed(m.id);
    else if (m.t === "learned") learned(m);
    else if (m.t === "chats") drawChats(m.list);
    else if (m.t === "claudechat") drawChat(m);
    else if (m.t === "openonpc") {
      waiting = waiting.filter(w => w !== m.text);
      if (confirm(tr("Dieser Chat ist am PC noch offen. Dort kann ich nicht mitschreiben. In einer Kopie des Chats weitermachen?"))) say(m.text, true); else if (!$("say").firstChild.value) $("say").firstChild.value = m.text;
    }
    else if (m.t === "moved") { if (chat === m.from) { chat = m.to; send({ t: "chats" }); send({ t: "openchat", id: chat }); } }
    else if (m.t === "windows") openWindows(m.list);
    else if (m.t === "apps") { apps = m.list; if (panel === "tile") drawEditor(); }
    else if (m.t === "icon") {
      const t = tile(selected);
      if (m.file && t?.actions.some(a => a.target === m.path)) { t.image = m.file; t.small = true; save(); redraw(t); if (panel === "tile") drawEditor(); }
    }
  };
}

/** The PC reports every 2 s. A phone that slept or changed networks keeps a dead connection that never closes by itself. */
function checkAlive() {
  if (!ws || ws.readyState > 1 || performance.now() - heard < 10000) return;
  const closed = ws.onclose;
  ws.onclose = ws.onmessage = ws.onopen = null;
  ws.close();
  closed({ code: 0 });
}

/** The other device edited: an open editor must continue on the new objects, not on the old ones. */
function setPages(next) {
  if (unsent) toast("Ein anderes Gerät hat gerade etwas geändert. Deine letzte Änderung ist weg.");
  clearTimeout(saveTimer);
  saveTimer = 0;
  unsent = false;
  onPc = [JSON.stringify(next)];
  const id = page()?.id; // pages may have been moved or deleted
  // The page of this window was deleted, maybe because another deck was loaded.
  pages = only && !next.some(mine) ? [{ id: only, name: "Diese Seite gibt es nicht mehr", cols: 1, game: "", tiles: [newTile({ label: "Diese Seite gibt es nicht mehr" })] }] : next;
  current = pages.findIndex(p => p.id === id && mine(p));
  if (current < 0) { if (!pages.some(mine)) board = ""; current = Math.max(0, pages.findIndex(mine)); }
  if (selected && !tile(selected)) { selected = null; closePanel(); }
  if (only) introduce(); // maybe renamed
  draw();
  if (panel === "tile") drawEditor();
  if (panel === "page") drawPage();
  forget();
}

let opened = false, told = "", landing = ""; // landing: where this window was opened for
/** Tells the PC who this is, for the list of connected phones. */
function introduce() {
  const me = { name: local ? "" : deviceName(), main: !only, title: only ? `${only}|${word(pages.find(mine)?.name ?? "")}` : "" }, text = JSON.stringify(me);
  if (text !== told && ws?.readyState === 1) { told = text; ws.send(JSON.stringify({ t: "iam", ...me })); }
}
// iPhones do not say which one they are, only how big their screen is.
const IPHONES = { "320x568@2": "iPhone SE", "375x667@2": "iPhone 7 / 8 / SE", "414x736@3": "iPhone 7 / 8 Plus", "375x812@3": "iPhone X / 11 Pro / 13 mini", "414x896@2": "iPhone 11 / XR", "414x896@3": "iPhone 11 Pro Max", "390x844@3": "iPhone 12 / 13 / 14",
  "428x926@3": "iPhone 12 / 13 / 14 Pro Max", "393x852@3": "iPhone 15 / 16", "430x932@3": "iPhone 15 / 16 Plus", "402x874@3": "iPhone 16 Pro / 17", "420x912@3": "iPhone Air", "440x956@3": "iPhone 16 / 17 Pro Max" };
function deviceName() {
  const own = decodeURIComponent(/(?:^|; )device=([^;]*)/.exec(document.cookie)?.[1] ?? ""), agent = navigator.userAgent;
  if (own) return own;
  if (window.s1xdeckApp?.device) return s1xdeckApp.device();
  if (/iPhone/.test(agent)) return IPHONES[`${Math.min(screen.width, screen.height)}x${Math.max(screen.width, screen.height)}@${devicePixelRatio}`] ?? "iPhone";
  if (/iPad/.test(agent) || /Macintosh/.test(agent) && navigator.maxTouchPoints > 1) return "iPad";
  return /Android [^;]+; (?!K\))([^;)]+?)(?: Build[^;)]*)?[;)]/.exec(agent)?.[1] ?? (/Android/.test(agent) ? "Android" : "Browser");
}

/** Shows a place in this window: "settings:phone", "claude" or a page. */
function lead(to) {
  if (to === "home") return home();
  if (to.startsWith("settings")) { section = to.split(":")[1] ?? ""; openPanel("settings"); return; }
  if (panel === "settings") closePanel();
  if (to === "claude") { draw(); if (!$("claude").open) openClaude(); return; }
  let i = pages.findIndex(p => mine(p) && p.id === to);
  if (i < 0) i = pages.findIndex(p => mine(p) && p.tiles.some(t => HAS[to]?.includes(t.widget)));
  if (i >= 0) goTo(i); else draw();
}

/** What was chosen to open with. Whoever is changing the deck, or reading in a window on top, stays there. */
function home() {
  if (only || editing || document.querySelector("dialog[open]")) return;
  closePanel();
  const find = test => pages.findIndex(p => mine(p) && test(p)), game = opens.game ? find(p => p.game && state.games.includes(p.game)) : -1;
  const wanted = game >= 0 ? game : find(p => p.id === (opens.page === "last" ? kept("page") : opens.page));
  goTo(wanted >= 0 ? wanted : Math.max(0, find(() => true)));
}
// A phone comes back from another app. Only choosing a picture or following a link is no reason to leave the place.
let away = 0, choosing = false;
addEventListener("click", e => { if (e.target.closest?.("a[href], input[type=file]")) choosing = true; }, true);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { away = Date.now(); return; }
  if (!local && !choosing && opened && opens.back >= 0 && Date.now() - away >= opens.back * 1000 && ["", "settings"].includes(panel)) home();
  choosing = false;
});

/** First thing to see on the PC before the first phone was ever connected: how to connect one. */
function greet() {
  if (!greeted && local && !only && !state.app.phones && !state.app.paired) openPanel("settings");
  greeted = true;
}

function save() {
  unsent = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(savePages, 350);
}
function savePages() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  remember(JSON.stringify(pages));
  if (!send({ t: "save", pages })) return; // the next sign of life from the PC tries again
  unsent = false;
  onPc.push(JSON.stringify(pages));
}
/** onPc: first what the PC surely has, then what we sent and it has not confirmed. */
const unsaved = () => unsent || onPc.length > 1;

/** Connected again: edits that never arrived are sent now, unless someone else changed the pages meanwhile. */
function catchUp(theirs) {
  const text = JSON.stringify(theirs);
  if (!unsaved()) return setPages(theirs);
  unsent = true;
  if (!onPc.includes(text)) return setPages(theirs);
  onPc = [text];
  savePages();
}

/** Jumps to the page that belongs to a game the moment it starts. */
function followGame() {
  const started = state.games.filter(g => !lastGames.includes(g));
  lastGames = state.games;
  const i = pages.findIndex(p => mine(p) && p.game && started.includes(p.game));
  if (i >= 0 && !editing) goTo(i);
}

function goTo(i) {
  if (i !== current) $("grid").animate?.([{ opacity: 0, transform: `translateX(${i > current ? 24 : -24}px)` }, { opacity: 1, transform: "none" }], { duration: calm.matches ? 0 : 200, easing: "cubic-bezier(.2,.8,.3,1)" });
  current = i;
  if (pages[i]) keep("page", pages[i].id);
  selected = null;
  if (panel !== "settings") closePanel();
  draw();
  $("main").scrollTop = 0;
}

// Swipe to the next page. A slider, the chat and a list keep their own movements.
let swipe;
$("main").addEventListener("touchstart", e => { swipe = !editing && !only && e.touches.length === 1 && !e.target.closest(".fader, input") ? e.touches[0] : null; }, { passive: true });
$("main").addEventListener("touchend", e => {
  if (!swipe) return;
  const to = e.changedTouches[0], dx = to.clientX - swipe.clientX, dy = to.clientY - swipe.clientY, up = parentOf(page()), mineAll = pages.filter(p => mine(p) && !parentOf(p));
  swipe = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.8 || $("menu").open) return;
  if (up) return dx > 0 && goTo(pages.indexOf(up)); // out of a folder
  const next = mineAll[mineAll.indexOf(page()) + (dx < 0 ? 1 : -1)];
  if (next) goTo(pages.indexOf(next));
}, { passive: true });

// ---------- grid ----------

const tile = id => pages.flatMap(p => p.tiles).find(t => t.id === id);
const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const fits = (p, r, ...ignore) => r.x >= 0 && r.y >= 0 && r.x + r.w <= p.cols && !p.tiles.some(t => !ignore.includes(t.id) && hits(t, r));

/** Every covered cell as "x,y". Keeps pages with thousands of buttons fast. */
function* cells(t) { for (let y = t.y; y < t.y + t.h; y++) for (let x = t.x; x < t.x + t.w; x++) yield `${x},${y}`; }
const taken = list => new Set(list.flatMap(t => [...cells(t)]));

/** Puts each new tile on the next free spot. */
function place(p, ...news) {
  const busy = taken(p.tiles);
  let from = 0;
  for (const t of news) {
    t.w = Math.min(t.w, p.cols);
    search: for (let y = from; ; y++) for (let x = 0; x <= p.cols - t.w; x++) {
      Object.assign(t, { x, y });
      if ([...cells(t)].every(c => !busy.has(c))) { if (t.w === 1 && t.h === 1) from = y; break search; }
    }
    for (const c of cells(t)) busy.add(c);
    p.tiles.push(t);
  }
}

$("tabs").onscroll = () => $("tabs").classList.toggle("scrolled", $("tabs").scrollLeft > 4);

const byPlace = (a, b) => a.y - b.y || a.x - b.x;

/** After fewer columns: keep what still fits, move the rest to the next free spot. */
function reflow(p) {
  const all = p.tiles.sort(byPlace), stay = all.filter(t => t.x + t.w <= p.cols);
  p.tiles = stay;
  place(p, ...all.filter(t => !stay.includes(t)));
}

function draw() {
  if (!pages[current] || !mine(pages[current])) current = Math.max(0, pages.findIndex(mine));
  const p = page();
  if (only) document.title = `${word(p.name)} – s1xdeck`;
  const up = parentOf(p), root = rootOf(p);
  $("tabs").replaceChildren(...[up && el("button", { class: "up", "aria-label": `${tr("Zurück zu")} ${word(up.name)}`, onclick: () => goTo(pages.indexOf(up)) }, "← ", own(p.name)), ...pages.map((q, i) => mine(q) && !parentOf(q) && el("button", {
    "aria-current": q === root && "page",
    "data-id": q.id,
    onclick: () => { if (held) return; if (i === current && editing) openPanel("page"); else goTo(i); },
    oncontextmenu: e => { e.preventDefault(); if (e.pointerType !== "touch") tabMenu(e, i); },
    onpointerdown: e => dragTab(e, i),
    class: q.color && "tinted", style: q.color && `--tint:${q.color}`,
  }, q.icon && document.createTextNode(q.icon + " "), own(q.name) || "Seite"))].filter(Boolean), editing ? el("button", { class: "add", onclick: e => menu(e, "Neue Seite", ["Leer anfangen", addPage], ...templateItems(), ["Seite von jemandem einfügen", pasteTab]) }, "+ Seite") : "");
  $("tabs").querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  showUndo();
  $("edit").setAttribute("aria-pressed", editing);
  $("edit").lastElementChild.textContent = tr(editing ? "Fertig" : "Bearbeiten");
  $("settings").setAttribute("aria-pressed", panel === "settings");

  const grid = $("grid");
  $("main").classList.toggle("edit", editing);
  tiles = p.tiles.map(t => [drawTile(t), t]);
  const slots = [];
  if (editing) {
    const busy = taken(p.tiles), rows = p.tiles.reduce((n, t) => Math.max(n, t.y + t.h), 1) + 1;
    for (let y = 0; y < rows; y++) for (let x = 0; x < p.cols; x++)
      if (!busy.has(`${x},${y}`)) slots.push(el("button", {
        class: "slot", style: `grid-area:${y + 1}/${x + 1}`, "aria-label": "Neuer Knopf hier", onclick: () => openPanel("new", { x, y }),
      }, "+"));
  }
  grid.replaceChildren(...tiles.map(([b]) => b), ...slots);
  drawBar();
  layout();
  update();
}

let held = false; // the tab under the pointer was lifted, so letting go does not count as a tap
/** Drags a tab to another place: with the mouse right away, with a finger after holding it down. Held down and not moved opens the menu. */
function dragTab(e, i) {
  held = false;
  if (e.button) return;
  const tab = e.currentTarget, all = $("tabs"), finger = e.pointerType !== "mouse", x0 = e.clientX, grab = x0 - tab.getBoundingClientRect().left;
  let moved = false;
  const lift = () => { held = true; tab.setPointerCapture(e.pointerId); tab.classList.add("lifted"); navigator.vibrate?.(15); };
  const timer = finger && setTimeout(lift, 450);
  const move = e => {
    if (!held && !finger && Math.abs(e.clientX - x0) > 8) lift();
    if (!held || !moved && Math.abs(e.clientX - x0) <= 8) return;
    moved = true;
    const edge = all.getBoundingClientRect();
    all.scrollLeft += e.clientX < edge.left + 24 ? -12 : e.clientX > edge.right - 24 ? 12 : 0;
    const middle = o => { const r = o.getBoundingClientRect(); return r.left + r.width / 2; };
    const [before, after] = [tab.previousElementSibling, tab.nextElementSibling];
    if (before && e.clientX < middle(before)) before.before(tab); else if (after?.dataset.id && e.clientX > middle(after)) after.after(tab);
    tab.style.transform = "";
    tab.style.transform = `translateX(${e.clientX - grab - tab.getBoundingClientRect().left}px)`;
  };
  const end = up => {
    clearTimeout(timer);
    for (const [n, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) tab.removeEventListener(n, f);
    if (!held) return;
    if (moved) {
      const now = page(), order = [...all.children].filter(t => t.dataset.id).map(t => pages.find(p => p.id === t.dataset.id));
      if (order.every(Boolean)) pages = pages.map(p => mine(p) ? order.shift() : p);
      current = pages.indexOf(now);
      save();
      draw();
    }
    else { tab.classList.remove("lifted"); if (up.type === "pointerup") tabMenu(e, i); }
    setTimeout(() => held = false); // after the click that follows
  };
  for (const [n, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) tab.addEventListener(n, f);
}
$("tabs").addEventListener("touchmove", e => held && e.preventDefault(), { passive: false }); // else the browser scrolls

function tabMenu(e, i) {
  const p = pages[i], step = by => () => { goTo(i); movePage(by); draw(); }, count = pages.filter(mine).length;
  menu(e, own(p.name) || "Seite", ["Umbenennen und einstellen", () => rename(i)], local && ["In eigenem Fenster öffnen", () => send({ t: "window", page: p.id })],
    ["Kopieren", () => copyTab(p)], ["Code zum Verschicken", () => send({ t: "tabcode", page: p.id })], ["Als Datei, mit Bildern und Sounds", () => tabFile(p)], ["Seite von jemandem einfügen", pasteTab],
    count > 1 && ["← Nach links", step(-1)], count > 1 && ["Nach rechts →", step(1)], count > 1 && ["Seite löschen", () => deleteTab(p)]);
}
function deleteTab(p) {
  if (!confirm(tr(`Seite „${word(p.name)}“ mit ${p.tiles.length} Knöpfen löschen?`))) return;
  const seen = page();
  pages = pages.filter(o => o !== p);
  save();
  if (seen === p) closePanel();
  goTo(Math.max(0, seen === p ? pages.findIndex(mine) : pages.indexOf(seen)));
}
/** Beside the one it comes from. */
function addTab(p, after) {
  const c = { game: "", ...structuredClone(p), id: newId(), board, tiles: p.tiles.map(t => { const c = newTile({ ...structuredClone(t), id: newId() }); delete c.keys; return c; }) };
  delete c.keys;
  pages.splice(after ? pages.indexOf(after) + 1 : pages.length, 0, c);
  save();
  goTo(pages.indexOf(c));
  return c;
}
function copyTab(p) { addTab({ ...p, name: (word(p.name) + " 2").slice(0, 24), game: "" }, p); toast("Kopiert. Ändere jetzt, was du willst."); }
const tabFile = p => { savePages(); el("a", { href: `/tab?page=${encodeURIComponent(p.id)}&t=${token}`, download: "" }).click(); toast("Die Datei landet in deinen Downloads."); };
function pasteTab() {
  const code = el("textarea", { rows: 4, placeholder: "S1XT1.…", autocapitalize: "off", autocomplete: "off", spellcheck: "false" });
  openPanel("tab");
  show(head("Seite von jemandem einfügen"), el("p", {}, "Füge den Code ein, den du bekommen hast, oder wähle die Datei. Bevor etwas dazukommt, siehst du, was die Knöpfe machen."),
    field("Code", code), el("div", { class: "row" }, button("Ansehen", () => code.value.trim() && send({ t: "tabread", code: code.value }), "btn main"),
      el("label", { class: "btn" }, "Datei wählen", el("input", { type: "file", accept: ".s1xtab", hidden: true, onchange: async e => {
        const [file] = e.target.files; e.target.value = "";
        if (!file) return;
        toast("Lade …");
        const r = await fetch(`/tab?t=${token}`, { method: "POST", body: file }).catch(() => null);
        if (r?.ok) showTab(await r.json()); else toast(r ? await r.text() : "PC nicht erreichbar.");
      } }))));
}
/** What a stranger's tab would do, in plain words. Only then can it be added. */
function showTab(p) {
  const does = a => ({ text: () => [tr("tippt"), a.text], key: () => [tr("drückt"), a.keys], medal: () => [tr("drückt"), a.keys], open: () => a.target ? [tr("öffnet"), a.target] : [tr("Programm, das du selbst auswählst"), ""], pc: () => [tr("PC"), tr({ lock: "Sperren", dark: "Bildschirm aus, PC läuft weiter", sleep: "Standby", restart: "Neu starten", shutdown: "Herunterfahren" }[a.name] ?? "")] }[a.type]?.() ?? [tr(ACTIONS[a.type]?.name ?? a.type), ["next", "now"].includes(a.name) ? "" : a.name || ""]);
  const risky = a => ["text", "key", "open", "pc", "medal"].includes(a.type), list = p.tiles.flatMap(t => t.actions.map(a => [t, a])).sort((a, b) => risky(b[1]) - risky(a[1]));
  if (panel !== "tab") openPanel("tab");
  show(head("Seite ansehen"), el("h2", {}, document.createTextNode(p.name)), el("p", {}, `${p.tiles.length} Knöpfe. Das machen sie, wenn du sie drückst:`),
    el("ul", { class: "does" }, list.slice(0, 200).map(([t, a]) => { const [verb, what] = does(a); return el("li", { class: risky(a) && "risky" }, el("b", {}, document.createTextNode(word(t.label) || (t.icon.startsWith("i:") ? tr(ICONS[t.icon.slice(2)]?.[0] ?? "Knopf") : t.icon) || tr("Knopf"))), document.createTextNode(` ${verb}${what ? ": " + what : ""}`)); })),
    !list.length && el("p", {}, "Nur Anzeigen, keine Aktionen."),
    list.some(([, a]) => risky(a)) && el("p", { class: "warn" }, "Die rot markierten tippen Text, drücken Tasten oder öffnen etwas an deinem PC. Nimm die Seite nur, wenn du das von dieser Person erwartest."),
    el("div", { class: "row" }, button("Seite hinzufügen", () => { closePanel(); addTab(p); toast(`Seite „${p.name}“ angelegt.`); }, "btn main"), button("Nicht nehmen", () => { closePanel(); draw(); })));
}
/** The clipboard belongs to https and this PC only, so phones take the old way. */
async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); return toast(done); } catch { }
  const box = el("textarea", { class: "copybox", readonly: true }); // an iPhone zooms and needs it to be visible
  box.value = text;
  document.body.append(box);
  box.focus(); box.select(); box.setSelectionRange(0, text.length);
  const ok = document.execCommand("copy");
  box.remove();
  if (ok) toast(done); else prompt(tr("Diesen Code kopieren:"), text);
}
/** A small menu where the mouse or finger is. title: text or elements. now: this one is chosen already. */
function menu(e, title, ...items) {
  const box = $("menu");
  box.replaceChildren(el("p", {}, title), ...items.filter(Boolean).map(([text, go, now]) => el("button", { "aria-current": now && "true", onclick: () => { box.close(); go(); } }, text)));
  if (!box.open) box.showModal();
  box.scrollTop = 0;
  box.style.left = Math.max(8, Math.min(e?.clientX || innerWidth / 2 - box.offsetWidth / 2, innerWidth - box.offsetWidth - 8)) + "px"; // pressed with the keyboard, there is no place
  box.style.top = Math.max(8, Math.min(e?.clientY || innerHeight / 3, innerHeight - box.offsetHeight - 8)) + "px";
}
$("menu").onpointerdown = e => { if (e.target === $("menu")) $("menu").close(); }; // beside it
function rename(i) {
  goTo(i);
  openPanel("page");
  $("panel").querySelector("input").select();
}

/** Reads the space that is really visible: without browser bars, notch and keyboard. */
function measure() {
  const v = window.visualViewport;
  if (v?.scale > 1.01) return;
  let changed = false;
  for (const [name, px] of [["--h", v?.height ?? innerHeight], ["--top", v?.offsetTop ?? 0]])
    if (document.documentElement.style.getPropertyValue(name) !== px + "px") { document.documentElement.style.setProperty(name, px + "px"); changed = true; }
  // The keyboard just opened: keep the field above it.
  if (changed && document.activeElement?.matches("#scroll input, #scroll textarea")) document.activeElement.scrollIntoView({ block: "nearest" });
}

/** Wide screens show the lower half of a page beside the upper one. cut: the row where the second half starts, 0 if a button lies across or there is little to show. */
let cut = 0;
function halves(p, rows, wide) {
  if (editing || !wide || rows < 5 || p.cols > 8) return 0;
  const half = Math.ceil(rows / 2);
  return [half, half + 1, half - 1].find(y => y > 1 && y < rows && !p.tiles.some(t => t.y < y && t.y + t.h > y)) ?? 0;
}
const area = t => cut && t.y >= cut ? `${t.y - cut + 1}/${t.x + page().cols + 1}/span ${t.h}/span ${t.w}` : `${t.y + 1}/${t.x + 1}/span ${t.h}/span ${t.w}`;

/** The whole page fills this screen without scrolling as long as the buttons stay big enough to hit; they stretch a little for that. Bigger pages scroll. */
function layout() {
  const p = page();
  if (!p) return;
  const s = getComputedStyle($("main")), w = $("main").clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), h = $("main").clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom);
  const all = p.tiles.reduce((n, t) => Math.max(n, t.y + t.h), 1), split = halves(p, all, w > h * 1.25);
  if (split !== cut) { cut = split; for (const [b, t] of tiles) b.style.gridArea = area(t); }
  const rows = cut ? Math.max(cut, all - cut) : all, cols = cut ? p.cols * 2 : p.cols, gap = Math.min(10, w / cols * .1);
  const wide = (w - (cols - 1) * gap) / cols, high = (h - (rows - 1) * gap) / rows;
  const ch = !editing && high >= Math.min(32, wide) ? Math.min(high, wide * 1.5, 170) : Math.min(wide, Math.max(44, h / 2.6), 170), cw = Math.min(wide, ch * 1.8);
  $("grid").style.setProperty("--cols", cols);
  for (const [k, v] of [["--gap", gap], ["--cw", cw], ["--ch", ch], ["--cell", Math.min(cw, ch)]]) $("grid").style.setProperty(k, Math.floor(v * 10) / 10 + "px");
  $("main").classList.toggle("scrolls", $("main").scrollHeight > $("main").clientHeight);
}

/** Only this one button, so typing a label stays quick on huge pages. */
function redraw(t) {
  const i = tiles.findIndex(([, o]) => o === t);
  if (i < 0) return draw();
  const b = drawTile(t);
  tiles[i][0].replaceWith(b);
  tiles[i] = [b, t];
  update();
}

function drawTile(t) {
  const b = drawFace(faceOf(t)); // what it looks like now. Taps still belong to the button itself.
  if (t.two) b.dataset.on = String(isOn(t));
  return arrange(b, t);
}
function drawFace(t) {
  const wide = t.w > t.h, folder = t.w > 1 && t.label && t.icon.startsWith("i:") && t.actions.length === 1 && ["page", "claude"].includes(t.actions[0].type);
  const many = t.widget in BOXES, b = el(many ? "div" : "button", { // buttons do not scroll on iPhones
    class: ["tile", many && "box " + t.widget, t.color && "tint", editing && "editing", t.id === selected && "selected", folder && "folder", t.fader && (t.knob ? "knob" : "fader" + (wide ? " wide" : ""))].filter(Boolean).join(" "),
    style: "grid-area:" + area(t) + (t.color ? `;--tint:${t.color}` : ""),
    "aria-label": word(t.label) || (ICONS[t.icon.slice(2)]?.[0] ?? t.icon) || WIDGETS[t.widget]?.join(" ") || "Knopf",
  });
  if (t.fader) b.append(el("div", { class: t.knob ? "dial" : "fill" }));
  if (WIDGETS[t.widget]?.[1]) b.append(el("div", { class: "dial" }));
  const img = t.image && el("img", { src: `/media/${encodeURIComponent(t.image)}?t=${token}`, alt: "", draggable: "false", class: t.small ? "icon" : "full" });
  if (img && !t.small) b.append(img);
  const text = t.actions.find(a => a.type === "text")?.text, lamp = !t.widget && t.actions.some(a => LAMPS[a.type] && (a.type !== "volume" || !["up", "down"].includes(a.mode)));
  // A plain emoji button needs no extra icon: it shows what it types.
  const icon = t.image ? "" : t.icon || (!t.label && !t.widget && !t.fader ? text : "");
  b.append(el("div", { class: "face" }, t.small && img,
    icon && picture(icon, "icon" + (icon.length > 12 && !icon.startsWith("i:") ? " long" : "")),
    (t.widget || t.fader) && !many && el("div", { class: "value" }), t.widget && !many && el("div", { class: "kind" }),
    t.label && el("div", { class: "label" }, own(t.label)), lamp && (t.w * t.h > 1 || t.actions.some(running) || t.actions.some(a => a.type === "wait")) && el("div", { class: "kind status" + (t.actions.some(running) ? " count" : "") })));
  if (lamp) b.append(el("div", { class: "lamp" }));
  if (t.widget === "chat") {
    const list = el("div", { class: "chatlist", role: "log", tabindex: editing ? null : 0 }, el("p", { class: "chathint" }));
    b.append(list);
    if (t.h > 2 && !editing) b.append(input(seek.name, v => seekPerson(v), { type: "search", class: "seek", placeholder: "Person suchen", maxlength: 60, autocomplete: "off", autocapitalize: "off", spellcheck: "false" }));
    fillChat(list);
  }
  if (many && t.widget !== "chat") b.append(el("div", { class: "inside" }));
  return b;
}

/** What happens when one touches it. */
function arrange(b, t) {
  const wide = t.w > t.h, many = t.widget in BOXES;
  if (editing) {
    b.append(el("div", { class: "grip" }));
    b.addEventListener("pointerdown", e => drag(e, t, b));
    b.addEventListener("keydown", e => (e.key === "Enter" || e.key === " ") && select(t));
  }
  else if (t.fader) t.knob ? turn(b, t) : slide(b, t, wide);
  else if (t.actions.length || special(t)) { if (special(t)) gestures(b, t); arm(b, t); }
  else if (LEADS[t.widget] && !only) b.addEventListener("click", () => lead(LEADS[t.widget]));
  let again; // right click once: choose quickly, twice: edit
  b.addEventListener("contextmenu", e => {
    e.preventDefault();
    if (editing) return e.pointerType === "mouse" && select(t);
    if (e.pointerType === "touch") return; // see below
    if (only) return quick(t, e);
    if (again) { clearTimeout(again); again = 0; editing = true; return select(t); }
    again = setTimeout(() => { again = 0; quick(t, e); }, 280);
  });
  // The same by holding it down, or by two quick taps. A camera is the other way round: a tap shows all of them, holding switches it on or off.
  if (!editing && !t.hold && !risky(t) && !many && !t.fader && !special(t)) {
    let timer, long = false, last = -1e3; // long ago, or the first tap after loading is the second
    b.addEventListener("pointerdown", e => { long = false; if (!e.button) timer = setTimeout(() => { long = true; navigator.vibrate?.(15); if (isCamera(t)) send({ t: "press", id: t.id, pick: "toggle" }); else quick(t, e); }, isCamera(t) ? 400 : 500); });
    for (const n of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(n, () => clearTimeout(timer));
    b.addEventListener("click", e => {
      if (long) { long = false; return e.stopImmediatePropagation(); }
      if (isCamera(t)) { e.stopImmediatePropagation(); return quick(t, e); }
      if (!quickType(t)) return;
      const twice = performance.now() - last < 320;
      last = performance.now();
      if (twice) { last = -1e3; quick(t, e); }
    }, true);
  }
  return b;
}

// What one can choose for a button that does this. Discord has no choice of its own, but follows the microphone and output of Windows and shows the virtual camera of OBS.
const QUICK = { scene: "scene", cam: "cam", view: "cam", source: "cam", vcam: "dcamdev", dcam: "dcamdev", dcamdev: "dcamdev", micdev: "micdev", mic: "micdev", mute: "micdev", dmute: "micdev", outdev: "outdev", volume: "outdev", ddeaf: "outdev", dsound: "dsound", overlay: "overlay" };
const quickType = t => t.actions.map(a => QUICK[a.type]).find(Boolean) ?? (t.fader === "mic" ? "micdev" : t.fader ? "outdev" : "");
/** A button for the camera, but not one for a certain camera. */
const isCamera = t => t.actions.some(a => a.type === "dcam" || a.type === "cam" && !a.name || a.type === "source" && state?.obs.camSources?.includes(a.name));
function quick(t, e) {
  const items = [], type = quickType(t), [all, now] = CHOICES[type]?.(state) ?? [];
  if (isCamera(t)) {
    const a = t.actions.find(a => ["dcam", "source"].includes(a.type)), on = a ? look(a)[1] : state.obs.source?.[state.obs.camSources?.[0]];
    items.push([on ? "Kamera ausschalten" : "Kamera einschalten", () => send({ t: "press", id: t.id, pick: "toggle" })]);
  }
  // on: a camera one picks here is also switched on, in Discord too if the button is for that
  for (const d of all ?? []) items.push([document.createTextNode(d.name), () => send({ t: "pick", type, name: d.id, on: t.id }), d.id === now]);
  if (!only) items.push(["Knopf bearbeiten (2× Rechtsklick)", () => { editing = true; select(t); }]);
  const which = !all?.length ? "Windows findet gerade keine Kamera." : type === "dcamdev" ? "Welche Kamera soll Discord zeigen?" : isCamera(t) ? "Welche Kamera? Gedrückt halten: an und aus." : "Welche Kamera?";
  if (items.length) menu(e, { scene: "Szene wechseln", cam: which, dcamdev: which, micdev: "Mikro wechseln", outdev: "Ton-Ausgabe wechseln", dsound: "Discord-Sound abspielen", overlay: "Overlay laden" }[all?.length || CAMS.includes(type) ? type : ""] ?? (own(t.label) || "Knopf"), ...items);
}

function fire(t, e) {
  navigator.vibrate?.(15);
  if (state && twitchAsk(t, e)) return;
  const ask = t.actions.find(a => CHOICES[a.type] && !a.name), share = t.actions.find(a => a.type === "dshare" && !a.name && a.mode !== "off");
  if (ask) return choose1(t, ask, e);
  if (share && state.discord.connected && !state.discord.dshare) { sharing = { t, e }; return send({ t: "windows" }); }
  if (t.actions.some(a => !["page", "claude"].includes(a.type))) send({ t: "press", id: t.id, on: t.two ? isOn(t) : undefined });
  if (t.actions.some(a => a.type === "claude")) openClaude();
  const to = pages.findIndex(p => t.actions.some(a => a.type === "page" && a.page === p.id));
  if (to >= 0) if (only) send({ t: "window", page: pages[to].id }); else goTo(to);
}

let sharing, windows; // sharing: the button that waits for the list of open programs
function openWindows(list) {
  windows = list;
  if (panel === "tile") drawEditor();
  if (!sharing) return;
  const { t, e } = sharing, share = id => () => send({ t: "press", id: t.id, pick: id });
  sharing = null;
  menu(e, "Was willst du in Discord teilen?", ["Ganzer Bildschirm", share("screen")], ...list.map(w => [document.createTextNode(w.name), share(w.id)]));
}

const NO_OVERLAY = "Noch kein Overlay gespeichert. Das geht unter Einstellungen → Overlays.";
/** This button changes a scene, a microphone and so on, without saying to which: show them all. */
function choose1(t, a, e) {
  const [all, now] = CHOICES[a.type](state);
  if (!all?.length) return toast(a.type === "overlay" ? NO_OVERLAY : a.type === "dsound" ? state.discord.hint || "Discord ist nicht verbunden (siehe Einstellungen)." : a.type === "scene" ? state.obs.hint || "OBS ist nicht verbunden." : "Windows findet gerade kein Gerät.");
  menu(e, own(t.label) || ACTIONS[a.type].name, ...all.map(d => [document.createTextNode(d.name), () => send({ t: "press", id: t.id, pick: d.id }), d.id === now]));
}

/** Tap to press, or keep the finger down for buttons that must not go off by accident. */
function arm(b, t) {
  if (!t.hold && !risky(t)) return b.addEventListener("click", e => fire(t, e));
  let timer;
  const stop = () => {
    clearTimeout(timer);
    if (b.classList.contains("arming")) toast("Zum Auslösen gedrückt halten.");
    b.classList.remove("arming");
  };
  b.addEventListener("pointerdown", e => { b.classList.add("arming"); timer = setTimeout(() => { b.classList.remove("arming"); fire(t, e); }, 700); });
  for (const e of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(e, stop);
  b.addEventListener("click", e => e.detail === 0 && confirm(tr(`„${word(t.label) || t.icon}“ auslösen?`)) && fire(t)); // keyboard
}

function slide(b, t, wide) {
  let last = 0;
  const set = (value, final) => {
    value = Math.max(0, Math.min(100, Math.round(value)));
    state.levels[t.fader] = value;
    showLevel(b, value);
    if (final || performance.now() - last > 60) { last = performance.now(); send({ t: "level", key: t.fader, value }); }
  };
  const at = e => { const r = b.getBoundingClientRect(); return wide ? (e.clientX - r.left) / r.width * 100 : (r.bottom - e.clientY) / r.height * 100; };
  b.addEventListener("pointerdown", e => { if (t.fader in state.levels) { b.setPointerCapture(e.pointerId); b.dataset.busy = 1; set(at(e)); } });
  b.addEventListener("pointermove", e => b.dataset.busy && set(at(e)));
  for (const n of ["pointerup", "pointercancel"]) b.addEventListener(n, e => { if (b.dataset.busy) { set(at(e), true); setTimeout(() => delete b.dataset.busy, 400); } });
  b.addEventListener("keydown", e => {
    const by = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key];
    if (by && t.fader in state.levels) { e.preventDefault(); set(state.levels[t.fader] + by, true); }
  });
}
function showLevel(b, value) {
  b.style.setProperty("--level", value ?? 0);
  b.querySelector(".value").textContent = value == null ? "–" : value + " %";
}

/** Actions that have more to say than on and off: a number, or the time that is left. It stands on the smallest button too. */
const running = a => ["stage", "timer", "watch"].includes(a.type) || a.type === "twitch" && ["poll", "raid", "ad"].includes(a.mode);
const liveText = (a, t) => a.type === "watch" ? watchText(t) : a.type === "twitch" ? twitchLamp(a)[2] : a.type === "stage" ? stageLamp(a)[2] : a.type === "timer" && state.timer > 0 ? short(Math.max(0, Math.ceil(state.timer - (performance.now() - stateAt) / 1000))) : null;
/** What an action switches: [can it work right now, is it on (undefined = unknown)]. */
function look(a, t) {
  if (a.type === "watch") return [true, !!state.watches?.[t.id]?.on];
  if (a.type === "panic") return [true, state.panic];
  if (a.type === "speak") return [true, a.mode === "stop" ? undefined : a.mode === "say" ? state.speak.now !== "" : state.speak[a.mode]];
  if (a.type === "filter") { const [s, f] = a.name.split("\n"), on = state.obs.filters?.[s]?.[f]; return [on != null, on]; }
  if (a.type === "studio") return [state.obs.connected, a.mode === "swap" ? undefined : state.obs.studio];
  if (a.type === "lyrics") return [true, state.lyrics.on];
  if (a.type === "stage") return stageLamp(a);
  if (a.type === "twitch") return twitchLamp(a);
  if (a.type === "timer") return [true, a.mode === "more" ? undefined : state.timer > 0];
  if (a.type === "pc") return [true, a.name === "dark" && state.app.dark ? true : undefined];
  if (a.type === "mic") { const one = a.name && state.mics.find(d => d.id === a.name); return a.name ? [!!one, one?.on] : [state.mic != null, state.mic]; }
  if (CAMS.includes(a.type)) {
    const any = ["", "next", "now"].includes(a.name ?? ""), id = camera(a.name), now = CHOICES[a.type](state)[1];
    return [state.cams.length > 0 && (any || !!id), a.type === "view" ? state.obs.view === a.mode && (any || now === id) : any ? undefined : now === id];
  }
  if (CHOICES[a.type]) { const [all, now] = CHOICES[a.type](state); return [all?.length > 0 && (!a.name || all.some(d => d.id === a.name)), a.name ? now === a.name : undefined]; }
  if (a.type === "volume") return [a.name in state.levels, ["up", "down"].includes(a.mode) ? undefined : state.levels[a.name] > 0];
  const from = a.type[0] === "d" ? state.discord : state.obs, v = from[a.type];
  return [from.connected, typeof v === "object" ? v?.[a.name] : v];
}

/** Live values only, so running numbers never rebuild the buttons. */
function update() {
  if (!state) return;
  document.body.classList.toggle("onair", liveStart != null);
  const gone = (performance.now() - stateAt) / 1000, long = s => `${s / 3600 | 0}:${String((s / 60 | 0) % 60).padStart(2, 0)}:${String((s | 0) % 60).padStart(2, 0)}`, short = n => n.toLocaleString(lang === "de" ? "de" : "en", { minimumFractionDigits: n < 10 ? 1 : 0, maximumFractionDigits: n < 10 ? 1 : 0 });
  for (const [i, [b0, t]] of tiles.entries()) {
    let b = b0;
    // The other of its two states: it looks different now.
    if (t.two && !b.dataset.busy && b.dataset.on !== String(isOn(t))) { b = drawTile(t); b0.replaceWith(b); tiles[i] = [b, t]; }
    if (t.fader) {
      b.classList.toggle("dead", !(t.fader in state.levels));
      if (!b.dataset.busy) showLevel(b, state.levels[t.fader]);
    }
    if (t.widget === "scenes") fillScenes(b.querySelector(".inside"));
    else if (t.widget === "mixer") fillMixer(b.querySelector(".inside"), t);
    else if (t.widget === "cams") fillCams(b.querySelector(".inside"));
    else if (t.widget === "chat") {
      const { on, hints } = state.chat, open = Object.entries(hints).filter(([, h]) => h).map(([site, h]) => `${SITES[site][0]}: ${tr(h)}`);
      const hint = b.querySelector(".chathint"), text = on ? [...open, seek.name && !talk.some(sought) && tr(`Noch keine Nachricht von „${seek.name}“.`)].filter(Boolean).join("\n") : tr("Der Live-Chat ist aus. Trag deine Namen unter Einstellungen → Live-Chat ein.");
      if (hint.textContent !== text) hint.textContent = text;
    }
    else if (t.widget) {
      const [kind, unit] = WIDGETS[t.widget], n = state.stats[t.widget];
      b.querySelector(".value").textContent = {
        clock: () => new Date().toLocaleTimeString(lang === "de" ? "de" : "en-GB", { hour: "2-digit", minute: "2-digit" }),
        game: () => state.games.join(", ") || tr("Kein Spiel"),
        song: () => state.song ?? tr("Keine Musik"),
        live: () => liveStart == null ? "Offline" : long((performance.now() - liveStart) / 1000),
        rec: () => state.rec == null ? tr("Aus") : long(state.rec + gone), play: () => state.play == null ? tr("Kein Spiel") : long(state.play + gone),
        timer: () => { if (state.timer == null) return tr("Aus"); const s = Math.max(0, state.timer - gone); return s < 3600 ? `${s / 60 | 0}:${String(Math.floor(s) % 60).padStart(2, 0)}` : long(s); },
        net: () => state.net ? `↓${short(state.net[0])} ↑${short(state.net[1])}` : "–", lost: () => state.lost == null ? "Offline" : short(state.lost) + " %",
        viewers: () => state.twitch.live ? state.twitch.viewers : "Offline", followers: () => state.twitch.followers ?? "–", subs: () => state.twitch.subs ?? "–",
      }[t.widget]?.() ?? (n ?? "–") + (unit === "%" || n == null ? " " : "") + unit;
      b.querySelector(".value").classList.toggle("long", ["game", "song"].includes(t.widget));
      const until = state.claude?.until[t.widget];
      b.querySelector(".kind").textContent = until ? `${tr(kind)}, ${tr("neu")} ${clock(until)}` : tr(kind);
      if (unit) { b.style.setProperty("--p", Math.min(100, n ?? 0)); b.classList.toggle("hot", n >= (unit === "%" ? 90 : 85)); }
    }
    const a = t.actions.find(a => LAMPS[a.type]);
    if (a) {
      // Red means: on air, or cannot be heard. A button that only stops something wakes up when there is something to stop.
      const [works, on] = look(a, t), live = works && on && ["stream", "record"].includes(a.type), stops = a.mode === "off" && ["stream", "record"].includes(a.type), sound = LAMPS[a.type][1] === "Stumm", off = works && on === false;
      b.classList.toggle("dead", !works || stops && !on);
      b.classList.toggle("on", !!(works && on && !live));
      b.classList.toggle("quiet", !!(works && on && sound));
      b.classList.toggle("off", off && !sound && ["source", "dcam"].includes(a.type));
      b.classList.toggle("muted", off && sound);
      b.classList.toggle("live", !!live && !stops);
      const status = !stops && b.querySelector(".status"), icon = b.querySelector(".glyph"), shown = t.two ? faceOf(t).icon : t.icon, want = !t.two && off && CROSSED[t.icon] || shown;
      const [all, now] = CHOICES[a.type]?.(state) ?? []; let more;
      if (status) status.textContent = (more = liveText(a, t)) != null ? more : !works ? "" : all && (!a.name || a.name === "next") ? all.find(d => d.id === now)?.name ?? "" : on == null ? "" : tr(LAMPS[a.type][on ? 0 : 1]);
      if (icon && (b.dataset.icon ?? shown) !== want) { b.dataset.icon = want; icon.replaceWith(picture(want, "icon")); }
    }
    // A run of actions says how far it is.
    const step = state.flows?.[t.id], says = b.querySelector(".status"); b.classList.toggle("flowing", !!step); if (step && says) says.textContent = step;
  }
  showWarnings();
}

/** Every camera for the stream and for Discord, and how big it is. */
function fillCams(box) {
  const { connected, cam, view, dcamdev } = state.obs, cams = state.cams, key = JSON.stringify([connected, cam, view, dcamdev, cams, lang]);
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  const press = (on, icon, label, more) => el("button", { "aria-pressed": String(!!on), tabindex: editing ? -1 : null, onclick: () => { navigator.vibrate?.(15); send({ t: "pick", ...more }); } }, icon && picture(icon), label);
  const each = (type, now) => el("div", { class: "row" }, cams.map(c => press(c.id === now, "", document.createTextNode(c.name), { type, name: c.id, mode: "" })));
  box.replaceChildren(...!cams.length ? [el("p", { class: "chathint" }, "Windows findet gerade keine Kamera.")] : [
    el("h3", {}, connected ? "Im Stream" : "Im Stream (OBS ist zu)"), each("cam", cam),
    el("div", { class: "row views" }, [["small", "i:small-view", "Klein"], ["full", "i:maximize", "Fullcam"], ["reaction", "i:panel-right", "Reaction"], ["off", "i:video-off", "Aus"]].map(([mode, icon, label]) => press(connected && view === mode, icon, label, { type: "view", name: "now", mode }))),
    el("h3", {}, "In Discord"), each("dcamdev", dcamdev)]);
}

/** All scenes of OBS, a tap changes to that one. */
function fillScenes(box) {
  const { connected, scenes = [], scene, hint } = state.obs, key = JSON.stringify([connected, scenes, scene, hint, lang]);
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.replaceChildren(...connected && scenes.length ? scenes.map(name => el("button", { "aria-pressed": String(name === scene), tabindex: editing ? -1 : null, onclick: () => { navigator.vibrate?.(15); send({ t: "pick", type: "scene", name }); } }, document.createTextNode(name)))
    : [el("p", { class: "chathint" }, hint || "OBS ist nicht verbunden.")]);
}

let desk = "PC"; // which half of the mixer a small tile shows
/** A slider with a switch for the whole PC, the microphone and every program that makes a sound right now. The channels of OBS stand on their own: below if there is room, else behind a switch. */
const MIX = { PC: "PC und Programme", OBS: "OBS" }, half = k => k.startsWith("obs:") ? "OBS" : "PC", channel = k => k === "master" ? "PC" : k.startsWith("obs:") ? k.slice(4) : levelName(k);
/** In the order of this mixer: moved ones where they were put, then the PC, the mic and the rest by name. */
function channels(t, keys) {
  const place = k => t.order?.includes(k) ? t.order.indexOf(k) - 1e3 : ["master", "mic"].indexOf(k) + 1 || 3;
  return keys.sort((a, b) => place(a) - place(b) || channel(a).localeCompare(channel(b)));
}
function fillMixer(box, t) {
  const name = k => k === "master" ? "PC" : k.startsWith("obs:") ? k.slice(4) : levelName(k);
  const all = channels(t, Object.keys(state.levels).filter(k => !t.hide?.includes(k) && !t.hide?.includes(half(k)))), halves = Object.keys(MIX).map(h => [h, all.filter(k => half(k) === h)]).filter(h => h[1].length);
  const both = halves.length > 1 && box.clientHeight > 330, shown = both ? halves : [halves.find(h => h[0] === desk) ?? halves[0] ?? ["PC", []]], key = JSON.stringify([shown, halves.length, both, lang]);
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    box.replaceChildren(halves.length > 1 && !both ? el("div", { class: "seg" }, halves.map(([h]) => el("button", { "aria-pressed": String(h === shown[0][0]), tabindex: editing ? -1 : null, onclick: () => { desk = h; update(); } }, h === "PC" ? "PC und Programme" : h))) : "",
      ...shown.flatMap(([h, keys]) => [both ? el("h3", {}, h === "PC" ? "PC und Programme" : h) : "", el("div", { class: "desk" }, keys.map(k => {
        const track = el("button", { class: "track fader", "aria-label": levelName(k), tabindex: editing ? -1 : null }, el("div", { class: "fill" }), el("div", { class: "value" }));
        slide(track, { fader: k });
        return el("div", { class: "strip", "data-key": k, title: name(k) }, el("button", { class: "mute", "aria-label": `${levelName(k)} stumm`, tabindex: editing ? -1 : null, onclick: () => { navigator.vibrate?.(15); send({ t: "mixmute", key: k }); } }), track, el("span", {}, own(name(k))));
      }), !keys.length && el("p", { class: "chathint" }, t.hide?.length ? "Hier ist gerade nichts. Knopf bearbeiten → Kanäle." : "Windows hat gerade keine Tonausgabe."))]));
  }
  for (const strip of box.querySelectorAll(".strip")) {
    const k = strip.dataset.key, [mute, track] = strip.children, off = k.startsWith("obs:") ? state.obs.mute?.[k.slice(4)] === false : state.levels[k] === 0, icon = k === "mic" ? off ? "i:mic-off" : "i:mic" : off ? "i:volume-x" : "i:volume-2";
    if (!track.dataset.busy) showLevel(track, state.levels[k]);
    mute.classList.toggle("muted", off);
    track.classList.toggle("off", off);
    if (mute.dataset.icon !== icon) { mute.dataset.icon = icon; mute.replaceChildren(picture(icon)); }
  }
}

/** When a limit starts anew: the time, or the day if it is not today. */
const clock = seconds => { const d = new Date(seconds * 1000), l = lang === "de" ? "de" : "en-GB"; return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString(l, { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString(l, { weekday: "short" }); };

/** Someone's own text: shown as it is, unless it is a name that s1xdeck itself brought along. */
const own = text => document.createTextNode(word(text ?? ""));

/** A key on the PC pressed this button or page. */
function pressed(id) {
  if (editing) return;
  const p = pages.findIndex(p => p.id === id && mine(p)), t = tile(id);
  if (p >= 0) return goTo(p);
  const to = t && pages.findIndex(p => mine(p) && t.actions.some(a => a.type === "page" && a.page === p.id));
  if (to >= 0) return goTo(to);
  tiles.find(([, o]) => o === t)?.[0].animate?.([{ filter: "brightness(1.8)" }, { filter: "none" }], 350);
}

let talk = []; // the last messages of the shared chat
let seek = { name: "" }; // whose messages to show. site: exactly this person, otherwise every name with these letters in it
const sought = m => seek.site ? m.platform === seek.site && m.name === seek.name : m.name.toLowerCase().includes(seek.name.trim().toLowerCase());
function fillChat(list) {
  list.replaceChildren(list.firstElementChild, ...talk.filter(sought).map(talkLine));
  requestAnimationFrame(() => list.scrollTop = 1e9);
}
function seekPerson(name, site) {
  seek = { name, site };
  for (const box of document.querySelectorAll(".chat")) {
    const field = box.querySelector(".seek");
    if (field && field.value !== name) field.value = name;
    fillChat(box.querySelector(".chatlist"));
  }
  update();
}
/** Tap the name, or right-click anywhere on the message. */
function talkLine(m) {
  const line = chatLine(m), open = e => {
    e.preventDefault();
    e.stopPropagation();
    const alone = seek.site === m.platform && seek.name === m.name;
    menu(e, [logo(m.platform), document.createTextNode(m.name)], alone ? ["Wieder alle zeigen", () => seekPerson("")] : ["Nur diese Person zeigen", () => seekPerson(m.name, m.platform)],
      [local ? `Bannen, Timeout … (${SITES[m.platform][0]})` : `Bannen, Timeout … (öffnet ${SITES[m.platform][0]} am PC)`, () => { if (send({ t: "person", id: m.id })) toast(`${SITES[m.platform][0]} öffnet sich am PC.`); }]);
  };
  line.addEventListener("contextmenu", open);
  line.querySelector("b").addEventListener("click", open);
  return line;
}
function addChat(list) {
  const news = list.filter(m => SITES[m.platform] && !talk.some(o => o.id === m.id));
  talk = [...talk, ...news].slice(-400);
  for (const [b, t] of tiles) if (t.widget === "chat") {
    const box = b.querySelector(".chatlist"), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    box.append(...news.filter(sought).map(talkLine));
    while (box.children.length > 401) box.children[1].remove();
    if (atEnd) box.scrollTop = 1e9; // whoever scrolled up is reading
  }
}

function drag(e, t, b) {
  if (e.button) return;
  const p = page(), [sx, sy] = ["--cw", "--ch"].map(k => parseFloat(b.parentElement.style.getPropertyValue(k)) + parseFloat(b.parentElement.style.getPropertyValue("--gap"))), x0 = e.clientX, y0 = e.clientY;
  const resize = e.target.classList.contains("grip"), limit = (n, min, max) => Math.max(min, Math.min(max, n));
  let to = null;
  b.setPointerCapture(e.pointerId);
  // Dropping on one button of the same size swaps the two.
  const swap = () => {
    if (resize) return null;
    const under = p.tiles.filter(o => o !== t && hits(o, to));
    return under.length === 1 && under[0].w === t.w && under[0].h === t.h ? under[0] : null;
  };
  const move = e => {
    if (e.pointerType === "touch" && selected !== t.id && $("main").matches(".scrolls")) return; // a finger scrolls, only the selected button can be dragged
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (!to && Math.hypot(dx, dy) < 8) return;
    to = resize ? { ...t, w: limit(Math.round(t.w + dx / sx), 1, p.cols - t.x), h: Math.max(1, Math.round(t.h + dy / sy)) }
      : { ...t, x: limit(Math.round(t.x + dx / sx), 0, p.cols - t.w), y: Math.max(0, Math.round(t.y + dy / sy)) };
    b.classList.add("dragging");
    if (resize) b.style.gridArea = `${to.y + 1}/${to.x + 1}/span ${to.h}/span ${to.w}`;
    else b.style.transform = `translate(${dx}px,${dy}px)`;
    b.classList.toggle("blocked", !fits(p, to, t.id) && !swap());
  };
  const end = e => {
    for (const [n, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) b.removeEventListener(n, f);
    if (!to) { if (e.type === "pointerup") if (small() && selected !== t.id) { selected = t.id; closePanel(); draw(); } else select(t); return; }
    if (e.type === "pointerup") {
      const other = swap();
      if (fits(p, to, t.id)) { Object.assign(t, { x: to.x, y: to.y, w: to.w, h: to.h }); save(); }
      else if (other) { [t.x, t.y, other.x, other.y] = [other.x, other.y, t.x, t.y]; save(); }
      else toast("Da ist kein Platz.");
    }
    draw();
    if (panel === "tile" && selected === t.id) drawEditor();
  };
  b.addEventListener("pointermove", move);
  b.addEventListener("pointerup", end);
  b.addEventListener("pointercancel", end);
}

// ---------- panels ----------

function select(t) { selected = t.id; openPanel("tile"); }

function openPanel(name, at) {
  panel = name;
  if (name !== "tile") selected = null;
  if (name === "settings") { editing = false; send({ t: "lookaround" }); drawSettings(true); }
  if (name === "tile") drawEditor();
  if (name === "page") drawPage();
  if (name === "new") drawPicker(at);
  $("panel").classList.toggle("big", name === "settings");
  $("panel").hidden = false;
  $("scroll").scrollTop = 0;
  draw();
}
function closePanel() { panel = ""; $("panel").hidden = true; }

const flat = list => list.flat(Infinity).filter(c => c != null && c !== false);
const show = (...children) => $("scroll").replaceChildren(...flat(children));
const head = title => el("div", { class: "head" }, el("h1", {}, title), el("button", { class: "btn", onclick: () => { closePanel(); draw(); } }, "Schließen"));
const field = (label, input) => el("label", {}, label, input);
const input = (value, set, props = {}) => el("input", { value: value ?? "", oninput: set && (e => set(e.target.value)), ...props });
const button = (text, onclick, kind = "btn") => el("button", { class: kind, onclick }, text);
const check = (text, on, set) => { const i = el("input", { type: "checkbox", onchange: e => set(e.target.checked) }); i.checked = !!on; return el("label", { class: "check" }, i, text); };
function choose(value, options, set) {
  const s = el("select", { onchange: e => set(e.target.value) }, options.map(([v, text]) => el("option", { value: v }, typeof text === "string" ? own(text) : text)));
  s.value = value;
  return s;
}

const newTile = props => ({ id: newId(), x: 0, y: 0, w: 1, h: 1, label: "", icon: "", color: "", widget: "", actions: [], ...props });
function addPage() { pages.push({ id: newId(), name: "Neue Seite", board, cols: page().cols, game: "", tiles: [] }); current = pages.length - 1; save(); openPanel("page"); }

const paint2 = (label, now, set) => el("section", {}, el("h2", {}, label), el("div", { class: "swatches", role: "group", "aria-label": label }, COLORS.map(c => el("button", { style: `--c:${c || "#1b1b1f"}`, "aria-label": c || "Standardfarbe", "aria-pressed": now === null ? null : String((now || "") === c), onclick: () => set(c) }))));
function drawPage() {
  const p = page(), change = f => v => { f(v); save(); draw(); };
  const games = [...new Set([p.game, ...(state?.games ?? [])].filter(Boolean))];
  const setCols = n => { if (!(n >= 1)) return; p.cols = Math.round(n); reflow(p); save(); draw(); };
  const cols = input(p.cols, null, { type: "number", min: 1, step: 1, inputmode: "numeric",
    onchange: () => { setCols(+cols.value); cols.value = p.cols; } }); // not while typing: "12" starts with "1"
  const by = n => () => { setCols(p.cols + n); cols.value = p.cols; };
  show(head("Seite"),
    el("div", { class: "row" }, field("Name", input(word(p.name), change(v => p.name = v), { maxlength: 24 })), field("Emoji davor", input(p.icon ?? "", change(v => p.icon = v), { maxlength: 24, class: "short" }))),
    paint2("Farbe oben in der Leiste", p.color, c => { p.color = c; save(); draw(); drawPage(); }),
    keysField(p, "Diese Seite am Handy zeigen"),
    field("Knöpfe nebeneinander (mehr = kleiner)", cols),
    el("div", { class: "row" }, button("Größere Knöpfe", by(-1)), button("Kleinere Knöpfe", by(1)),
      button("Lücken füllen", () => { const all = p.tiles.sort(byPlace); p.tiles = []; place(p, ...all); save(); draw(); })),
    field("Automatisch öffnen, wenn dieses Spiel startet", choose(p.game, [["", "Nie"], ...games.map(g => [g, g])], change(v => p.game = v))),
    games.length ? "" : el("section", {}, el("p", {}, "Starte das Spiel einmal, dann steht es hier zur Auswahl.")),
    paint2("Alle Knöpfe auf dieser Seite einfärben", null, c => { for (const t of p.tiles) t.color = c; save(); draw(); }),
    el("section", {}, el("h2", {}, "Verschicken"), el("p", {}, "Freunde fügen den Code oder die Datei bei sich ein und haben dieselben Knöpfe. Programme, Geräte und Tasten von deinem PC gehen nicht mit."),
      el("div", { class: "row" }, button("Code kopieren", () => { savePages(); send({ t: "tabcode", page: p.id }); }), button("Als Datei, mit Bildern und Sounds", () => tabFile(p)), button("Seite von jemandem einfügen", pasteTab))),
    el("section", { class: "row" }, button("← Nach links", () => movePage(-1)), button("Nach rechts →", () => movePage(1)), button("Kopieren", () => copyTab(p)),
      pages.filter(mine).length > 1 && button("Seite löschen", () => deleteTab(p), "btn danger")));
}
function movePage(by) {
  let to = current + by;
  while (pages[to] && !mine(pages[to])) to += by;
  if (!pages[to]) return;
  [pages[current], pages[to]] = [pages[to], pages[current]];
  current = to; save(); draw();
}

function newPage(name, tiles) {
  const p = { id: newId(), name, board, cols: 4, game: "", tiles: [] };
  place(p, ...tiles);
  pages.push(p); save(); goTo(pages.length - 1);
  toast(`Seite „${name}“ angelegt.`);
}

function drawPicker(at) {
  const p = page();
  const add = props => { const t = newTile({ ...at, ...props }); p.tiles.push(t); save(); select(t); };
  const many = news => { place(p, ...news); save(); closePanel(); draw(); toast(`${news.length} Knöpfe angelegt.`); };
  const emojis = el("textarea", { rows: 2, placeholder: "😂🔥💀👀" });
  const levels = Object.keys(state?.levels ?? {});
  // One button for one scene, one microphone and so on.
  const each = (type, list) => (list ?? []).map(d => [d.name, ACTIONS[type].icon, [{ type, ...ACTIONS[type].make, name: d.id ?? d.name }]]), named = list => Object.keys(list ?? {}).map(name => ({ name }));
  const mine = state ? { "Szenen in OBS, je ein Knopf": each("scene", (state.obs.scenes ?? []).map(name => ({ name }))), "Deine Kameras, je ein Knopf": state.cams.flatMap(c => [["Discord", "dcamdev"], ["Stream", "cam"], ["Fullcam", "view", "full"], ["Reaction", "view", "reaction"]].map(([word, type, mode]) => [`${word}: ${c.name}`, mode === "reaction" ? "i:panel-right" : ACTIONS[type].icon, [{ type, name: c.id, ...mode && { mode } }]])), "Kameras und Quellen in OBS": each("source", named(state.obs.source)),
    "Deine Stream-Overlays, je ein Knopf": stageReady(), "Deine Titel-Vorlagen, je ein Knopf": titleReady(), "Mikros und Ausgaben, je ein Knopf": [...each("micdev", state.mics), ...each("outdev", state.outputs)] } : {};
  show(head("Neuer Knopf"), button("Neuer Ordner", () => addFolder(at), "btn"),
    Object.entries({ ...READY, ...mine }).filter(([, list]) => list.length).map(([name, list]) => [name, list]).map(([name, list]) => el("details", { class: "group" }, el("summary", {}, name), el("div", { class: "pick" }, list.map(r => {
      const a = ACTIONS[r], [label, icon, actions, hold] = a ? [a.label, a.icon, [{ type: r, ...a.make }], a.hold] : r;
      // The text in brackets explains the choice and would only fill the button.
      return el("button", { class: "btn", onclick: () => add({ label: r[4] ?? (name in mine ? label.slice(0, 60) : label.replace(/ \(.*/, "")), icon, hold, actions: structuredClone(actions) }) }, picture(icon || "i:smile"), name in mine ? document.createTextNode(label) : a?.name ?? label);
    })))),
    el("section", {}, el("h2", {}, "Anzeigen"), el("div", { class: "row" }, Object.entries(WIDGETS).map(([k, w]) => button(widgetName(w), () => add({ widget: k, ...(BOXES[k] ? { w: p.cols - at.x, h: BOXES[k], ...(fits(p, { ...at, w: p.cols - at.x, h: BOXES[k] }) ? {} : { w: 1, h: 1 }) } : { w: fits(p, { ...at, w: 2, h: 1 }) && !w[1] ? 2 : 1 }) }))))),
    el("section", {}, el("h2", {}, "Lautstärke-Regler"), el("div", { class: "row" }, levels.map(k => button(levelName(k), () => add({ fader: k, label: levelName(k), h: fits(p, { ...at, w: 1, h: 2 }) ? 2 : 1 })))),
      el("h2", {}, "Drehregler"), el("p", {}, "Drehen ändert die Lautstärke, antippen schaltet stumm."), el("div", { class: "row" }, levels.map(k => button(levelName(k), () => add({ fader: k, knob: true, label: levelName(k) })))),
      el("p", {}, "Programme stehen hier, sobald sie Ton abspielen.")),
    el("section", {}, el("h2", {}, "Viele auf einmal"),
      upload("Mehrere Sounds hochladen", "audio/*", files => many(files.map(f => newTile({ icon: "i:music", label: f.replace(/\.[^.]+$/, ""), actions: [{ type: "sound", file: f, volume: 1 }] }))), true),
      field("Mehrere Emojis, jedes wird ein Knopf", emojis),
      button("Emoji-Knöpfe anlegen", () => {
        const list = [...new Intl.Segmenter("de", { granularity: "grapheme" }).segment(emojis.value)].map(s => s.segment).filter(s => s.trim());
        if (list.length) many(list.map(text => newTile({ actions: [{ type: "text", text }] })));
      })));
}
const PROGRAMS = { MedalEncoder: "Medal", RobloxPlayerBeta: "Roblox", RobloxStudioBeta: "Roblox Studio", javaw: "Minecraft", msedge: "Edge", obs64: "OBS" };
const levelName = k => k === "master" ? "PC gesamt" : k === "mic" ? "Mikro" : k.startsWith("obs:") ? k.slice(4) + " (OBS)" : PROGRAMS[k.slice(4)] ?? k[4].toUpperCase() + k.slice(5);

/** Take channels out of a mixer, bring them back and change their order. */
function mixerFields(t, again) {
  const known = channels(t, [...new Set([...Object.keys(state?.levels ?? {}), ...(t.hide ?? []), ...(t.order ?? [])])].filter(k => !(k in MIX)));
  const gone = k => !!t.hide?.includes(k), flip = k => again(() => { t.hide = gone(k) ? t.hide.filter(o => o !== k) : [...t.hide ?? [], k]; });
  const step = (list, k, by) => again(() => { const all = [...list], i = all.indexOf(k); [all[i], all[i + by]] = [all[i + by], all[i]]; t.order = [...(t.order ?? []).filter(o => !all.includes(o)), ...all]; });
  return el("section", { class: "channels" }, el("h2", {}, "Kanäle"), Object.entries(MIX).map(([h, name]) => {
    const list = known.filter(k => half(k) === h);
    return [el("div", { class: "row half" }, el("b", {}, name), button(gone(h) ? "Wieder zeigen" : "Kategorie löschen", flip(h), gone(h) ? "btn" : "btn danger")),
      !gone(h) && list.map((k, i) => el("div", { class: "row" + (gone(k) ? " gone" : "") }, el("span", {}, document.createTextNode(word(channel(k)))),
        el("button", { class: "btn", "aria-label": `${channel(k)} nach vorn`, disabled: !i, onclick: step(list, k, -1) }, "↑"), el("button", { class: "btn", "aria-label": `${channel(k)} nach hinten`, disabled: i === list.length - 1, onclick: step(list, k, 1) }, "↓"),
        el("button", { class: gone(k) ? "btn" : "btn danger", "aria-label": gone(k) ? `${channel(k)} wieder zeigen` : `${channel(k)} löschen`, onclick: flip(k) }, gone(k) ? "+" : "✕")))];
  }), el("p", {}, "Programme stehen hier, sobald sie Ton abspielen."));
}

/** One step bigger or smaller, if there is room. */
function resizeTile(t, key, by) {
  const p = page(), to = { ...t, [key]: t[key] + by };
  if (to[key] < 1) return;
  // At the right edge it grows to the left.
  if (key === "w" && by > 0 && !fits(p, to, t.id)) to.x--;
  if (to.x < 0 || !fits(p, to, t.id)) return toast("Da ist kein Platz.");
  Object.assign(t, { x: to.x, [key]: to[key] }); save(); draw();
}
function removeTile(t) {
  if (!dropFolder(t)) return;
  const p = page();
  p.tiles = p.tiles.filter(o => o !== t); selected = null; save(); closePanel(); draw();
}
function doubleTile(t) { const c = { ...structuredClone(t), id: newId() }; delete c.keys; place(page(), c); save(); return c; }

/** On a phone the settings of a button cover half the page. So the first tap only brings this bar, and the button can be dragged and pulled bigger. */
const small = () => matchMedia("(max-width: 899px), (max-height: 500px)").matches;
function drawBar() {
  const t = editing && !panel && small() && tile(selected), bar = $("bar");
  bar.hidden = !t;
  $("main").classList.toggle("barred", !!t);
  if (!t) return;
  const step = (key, name, sign) => el("div", { class: "step" }, el("button", { class: "btn", "aria-label": name + " kleiner", onclick: () => resizeTile(t, key, -1) }, "−"), el("span", { "aria-hidden": "true" }, sign), el("button", { class: "btn", "aria-label": name + " größer", onclick: () => resizeTile(t, key, 1) }, "+"));
  bar.replaceChildren(step("w", "Breite", "↔"), step("h", "Höhe", "↕"), el("button", { class: "btn main", "aria-label": "Knopf bearbeiten", onclick: () => openPanel("tile") }, $("edit").firstElementChild.cloneNode(true)),
    el("button", { class: "btn", "aria-label": "Duplizieren", onclick: () => { selected = doubleTile(t).id; draw(); } }, picture("i:layers")), el("button", { class: "btn danger", "aria-label": "Knopf löschen", onclick: () => removeTile(t) }, "✕"));
}

function drawEditor() {
  const t = tile(selected);
  if (!t) return closePanel();
  const change = f => v => { f(v); save(); redraw(t); }, again = f => v => { f(v); save(); redraw(t); drawEditor(); };
  const resize = (key, by) => () => { resizeTile(t, key, by); drawEditor(); }, box = t.widget in BOXES; // those show no name and no symbol
  const size = (key, name) => el("div", { class: "step" }, name,
    el("button", { class: "btn", "aria-label": name + " kleiner", onclick: resize(key, -1) }, "−"), el("output", {}, t[key]),
    el("button", { class: "btn", "aria-label": name + " größer", onclick: resize(key, 1) }, "+"));
  const faders = [...new Set([t.fader, ...Object.keys(state?.levels ?? {})])].filter(Boolean);
  const top = $("scroll").scrollTop;
  show(head("Knopf"),
    el("div", { class: "row" }, size("w", "Breite"), size("h", "Höhe")),
    t.widget === "mixer" && mixerFields(t, again),
    !box && [field("Beschriftung", input(word(t.label), change(v => { t.label = v; const f = folderOf(t); if (f) f.name = v.slice(0, 24); }), { maxlength: 60 })),
    !t.widget && !t.fader && keysField(t, "Taste am PC"),
    el("div", { class: "row" }, field("Emoji", input(t.icon.startsWith("i:") ? "" : t.icon, change(v => t.icon = v), { maxlength: 24 })),
      upload("Bild wählen", "image/*", ([f]) => again(() => t.image = f)()),
      t.image && button("Bild weg", again(() => delete t.image))),
    glyphPicker(t, again)],
    t.image && check("Bild füllt den ganzen Knopf", !t.small, change(v => t.small = !v)),
    el("div", { class: "swatches", role: "group", "aria-label": "Farbe" },
      COLORS.map(c => el("button", { style: `--c:${c || "#1b1b1f"}`, "aria-label": c || "Standardfarbe", "aria-pressed": String((t.color || "") === c), onclick: again(() => t.color = c) })),
      input(t.color || "#1b1b1f", change(v => t.color = v), { type: "color", "aria-label": "Eigene Farbe" })),
    t.fader ? [field("Regelt", choose(t.fader, faders.map(k => [k, levelName(k)]), change(v => t.fader = v))), check("Als Drehregler (drehen: Lautstärke, antippen: stumm)", t.knob, change(v => { if (v) t.knob = true; else delete t.knob; }))]
      : [field("Anzeige auf dem Knopf", choose(t.widget || "", [["", "Keine"], ...Object.entries(WIDGETS).map(([k, w]) => [k, widgetName(w)])], change(v => t.widget = v))),
        el("section", {}, el("h2", {}, "Beim Tippen"),
          el("p", {}, t.actions.length ? "Ein Knopf kann mehrere Dinge auf einmal: Kamera wechseln und dabei Spotify pausieren. Füg einfach weitere Aktionen dazu, sie laufen von oben nach unten." : "Noch keine Aktion."),
          actionList(t.actions, t, change, again),
          risky(t) ? el("p", {}, "Live gehen, Live beenden und Raid lösen immer erst beim Halten aus.") : check("Nur auslösen, wenn ich gedrückt halte", t.hold, again(v => t.hold = v))),
        moreWays(t, change, again)],
    el("section", { class: "row" },
      button("Duplizieren", () => select(doubleTile(t))), button("Knopf löschen", () => removeTile(t), "btn danger")));
  $("scroll").scrollTop = top;
}

/** One key or several at once on the keyboard of the PC. It works in every program and also types there as usual. */
function keysField(o, title) {
  const busy = learning === o.id;
  return el("div", { class: "keys" }, el("span", {}, title), el("b", {}, busy ? "Jetzt am PC drücken …" : o.keys ? own(o.keysName) : "Keine"),
    !busy && el("button", { class: "btn", onclick: () => { document.activeElement.blur(); if (send({ t: "learn", id: o.id })) { learning = o.id; again(); } } }, o.keys ? "Ändern" : "Taste festlegen"),
    !busy && o.keys && el("button", { class: "btn", "aria-label": "Taste entfernen", onclick: () => { delete o.keys; delete o.keysName; save(); again(); } }, "✕"));
  function again() { if (panel === "page") drawPage(); else drawEditor(); }
}
let learning = "";
function learned(m) {
  const o = pages.find(p => p.id === m.id) ?? tile(m.id);
  learning = "";
  if (o && m.keys) {
    o.keys = m.keys; o.keysName = m.name; save();
    if ([...pages, ...pages.flatMap(p => p.tiles)].some(x => x !== o && x.keys === m.keys)) toast(`„${m.name}“ löst noch einen anderen Knopf aus.`);
  }
  if (panel === "page") drawPage();
  if (panel === "tile") drawEditor();
}
// The key that is being learned must not do anything in this window, such as Enter on a button.
for (const e of ["keydown", "keyup"]) addEventListener(e, e => { if (learning) { e.preventDefault(); e.stopPropagation(); } }, true);

function actionFields(a, t, change, again) {
  const open = () => { if (!windows) { windows = []; send({ t: "windows" }); } return [...windows, ...a.name && a.name !== "screen" && !windows.some(w => w.id === a.name) ? [{ id: a.name, name: a.name }] : []]; };
  const o = state?.obs ?? {}, d = state?.discord ?? {}, note = text => el("section", {}, el("p", {}, text));
  const mode = (on, off) => field("Was passiert", choose(a.mode, [["toggle", "Umschalten"], ["on", on], ["off", off]], change(v => a.mode = v)));
  const device = (label, list, all, ...more) => field(label, choose(a.name ?? "", [...more, ["", all], ...(list ?? []).map(d => [d.id, document.createTextNode(d.name)]), ...(a.name && !list?.some(d => d.id === a.name) && !more.some(m => m[0] === a.name) ? [[a.name, "Gerade nicht angeschlossen"]] : [])], change(v => a.name = v)));
  const pick = (label, names) => [
    field(label, choose(a.name, [["", "Bitte wählen"], ...[...new Set([a.name, ...names])].filter(Boolean).map(n => [n, document.createTextNode(n)])], change(v => a.name = v))),
    !o.connected && note(o.hint || "OBS ist nicht verbunden.")];
  switch (a.type) {
    case "watch": return [field("Was", choose(a.mode, [["up", "Stoppuhr, zählt hoch"], ["down", "Timer, zählt herunter und klingelt"]], again(v => a.mode = v))), a.mode === "down" && field("Minuten", input(a.minutes, change(v => a.minutes = +v || 1), { type: "number", inputmode: "decimal", min: .1, max: 1440, step: .5 })), el("p", {}, "Antippen startet und hält an, lange drücken setzt zurück.")];
    case "filter": return [state.obs.connected ? field("Filter", choose(a.name, [["", "Bitte wählen"], ...filterChoices(), ...(a.name && !filterChoices().some(([v]) => v === a.name) ? [[a.name, own(a.name.replace("\n", ": "))]] : [])], change(v => a.name = v))) : el("p", { class: "hint" }, "Starte OBS, dann stehen hier alle Filter."), field("Was passiert", choose(a.mode, [["toggle", "Umschalten"], ["on", "An"], ["off", "Aus"]], change(v => a.mode = v)))];
    case "transition": return field("Übergang (leer: fragt beim Drücken)", choose(a.name, [["", "Beim Drücken fragen"], ...[...new Set([...(state.obs.transitions ?? []), a.name])].filter(Boolean).map(t => [t, own(t)])], change(v => a.name = v)));
    case "studio": return field("Was passiert", choose(a.mode, [["toggle", "Umschalten"], ["on", "An"], ["off", "Aus"], ["swap", "Vorschau auf Sendung"]], change(v => a.mode = v)));
    case "source": return [pick("Kamera / Quelle (schaltet in allen Szenen)", Object.keys(o.source ?? {})), mode("Immer an", "Immer aus")];
    case "mute": return [pick("Mikro / Tonquelle", Object.keys(o.mute ?? {})), mode("Ton an", "Stumm")];
    case "scene": return [field("Szene", choose(a.name, [["", "Beim Drücken auswählen"], ...[...new Set([a.name, ...o.scenes ?? []])].filter(Boolean).map(n => [n, document.createTextNode(n)])], again(v => { if (v && t.actions.includes(a)) t.label = v.slice(0, 60); a.name = v; }))),
      check("Nur in die Vorschau legen (Studio-Modus)", a.mode === "preview", change(v => { if (v) a.mode = "preview"; else delete a.mode; })),
      note(o.connected ? "Wähl eine Szene, dann wechselt der Knopf immer genau dorthin. Für jede Szene kannst du einen eigenen Knopf machen." : o.hint || "OBS ist nicht verbunden.")];
    case "medal": return [field("Taste, die in Medal eingestellt ist", input(a.keys, change(v => a.keys = v), { autocapitalize: "off", autocomplete: "off", spellcheck: "false", onkeydown: e => keyInto(e, change(v => a.keys = v)) })),
      note("In Medal unter Einstellungen → Hotkeys muss dieselbe Taste stehen, sonst passiert nichts. Medal speichert nur, wenn es dein Spiel gerade aufnimmt.")];
    case "music": return [field("Was passiert", choose(a.mode, [["pause", "Pausieren"], ["play", "Weiterspielen"], ["toggle", "Umschalten"], ["next", "Nächstes Lied"], ["previous", "Voriges Lied"]], change(v => a.mode = v))), note("Spielt Spotify gerade nicht, nimmt der Knopf das Programm, das Windows bei den Medientasten zeigt.")];
    case "stage": return stageFields(a, change, again);
    case "twitch": return twitchFields(a, t, change, again);
    case "timer": return [field("Minuten", input(a.minutes, change(v => a.minutes = +v), { type: "number", min: .5, max: 1440, step: .5 })),
      field("Was passiert", choose(a.mode, [["toggle", "Starten, noch einmal drücken stoppt"], ["on", "Immer neu starten"], ["more", "Zeit dazugeben"], ["off", "Stoppen"]], change(v => a.mode = v))),
      note("Zu sehen als Kachel („Anzeige auf dem Knopf“), über dem Spiel und im Stream: Einstellungen → Overlays.")];
    case "lyrics": return [mode("Immer an", "Immer aus"), note("Zeigt den Text vom laufenden Lied auf dem PC über allem. Aussehen und Platz: Einstellungen → Overlays.")];
    case "overlay": return [field("Overlay", choose(a.name, [["", "Beim Drücken auswählen"], ...[...new Set([a.name, ...state?.overlays.list ?? []])].filter(Boolean).map(n => [n, document.createTextNode(n)])], again(v => { if (v) t.label = v.slice(0, 60); a.name = v; }))), !state?.overlays.list.length && note(NO_OVERLAY)];
    case "stream": case "record": case "vcam": return mode("Nur starten", "Nur stoppen");
    case "replay": return note("Speichert über den Replay-Puffer von OBS. Wie viele Sekunden, stellst du in OBS unter Ausgabe ein.");
    case "dmute": case "ddeaf": case "dcam": case "dshare": case "dleave": return [a.type === "dleave" ? "" : a.type === "dcam" || a.type === "dshare" ? [a.type === "dshare" && field("Was wird geteilt", choose(a.name ?? "", [["", "Beim Drücken auswählen"], ["screen", "Ganzer Bildschirm"], ...open().map(w => [w.id, document.createTextNode(w.name)])], change(v => a.name = v))), mode("Immer an", "Immer aus")] : mode("Ton an", "Stumm"),
      a.type === "dcam" && note("Schaltet die Kamera im Anruf. Zum Wechseln gibt es „Kamera in Discord wechseln“."), !d.connected && note(d.hint || "Discord ist nicht verbunden (siehe Einstellungen).")];
    case "mic": return [device("Welches Mikro", state?.mics, "Alle Mikros"), mode("Immer an", "Immer stumm"), note("Schaltet das Mikro in Windows stumm. Dann hört dich kein Programm: Discord, OBS, Spiele.")];
    case "cam": case "view": case "dcamdev": a.name = camera(a.name) ?? a.name; return [
      a.type === "view" && field("Wie", choose(a.mode, [["full", "Fullcam, über das ganze Bild"], ["reaction", "Reaction, groß neben dem Bild"], ["small", "Klein, an ihrem Platz"], ["off", "Kamera aus"]], change(v => a.mode = v))),
      device("Kamera", state?.cams, "Beim Drücken auswählen", ...a.type === "view" ? [["now", "Die gerade zu sehen ist"]] : [["next", "Immer die nächste (hin und her)"]]),
      note(a.type === "dcamdev" ? "Wähl in Discord einmal die Kamera „OBS Virtual Camera“, ab dann wechselt dieser Knopf. Mehr dazu: Einstellungen → Discord." : a.type === "view" ? "Noch einmal drücken bringt die Kamera an ihren Platz zurück. Der Ton läuft weiter." : "Tippen zeigt alle Kameras vom PC, halten schaltet an und aus. Hat OBS noch keine, legt s1xdeck sie dort an."), a.type !== "dcamdev" && !o.connected && note(o.hint || "OBS ist nicht verbunden.")];
    case "micdev": return [device("Mikro", state?.mics, "Beim Drücken auswählen"), note("Stellt das Standard-Mikro von Windows um. Discord zieht mit, andere Programme, wenn dort „Standard“ gewählt ist.")];
    case "outdev": return [device("Ausgabe", state?.outputs, "Beim Drücken auswählen"), note("Stellt die Standard-Ausgabe von Windows um, z. B. von Kopfhörer auf Boxen.")];
    case "volume": {
      const names = [...new Set(["master", "app:Spotify", "app:Discord", a.name, ...Object.keys(state?.levels ?? {}).filter(k => !k.startsWith("obs:"))])];
      return [field("Was", choose(a.name, names.map(k => [k, levelName(k)]), change(v => a.name = v))),
        field("Was passiert", choose(a.mode, [["up", "Lauter"], ["down", "Leiser"], ["toggle", "Ganz aus / wieder an"], ["off", "Ganz aus"], ["on", "Wieder an"]], change(v => a.mode = v))),
        a.name.startsWith("app:") && note("Regelt das Programm im Windows-Mixer. Der Regler im Programm selbst bewegt sich nicht mit, leiser wird es trotzdem.")];
    }
    case "pc": return [field("Was", choose(a.name, [["lock", "Sperren"], ["dark", "Bildschirm aus, PC läuft weiter"], ["sleep", "Standby"], ["restart", "Neu starten"], ["shutdown", "Herunterfahren"]], again(v => { a.name = v; if (t.actions.includes(a)) t.hold = !["lock", "dark"].includes(v); }))), a.name === "dark" && note("Macht die Bildschirme aus, pausiert die Musik und schaltet den Ton stumm. Der PC arbeitet weiter und schläft nicht ein. Eine Taste, die Maus oder noch einmal dieser Knopf macht alles wieder an.")];
    case "dsound": return [
      field("Discord-Sound", choose(a.name, [["", "Beim Drücken auswählen"], ...(d.sounds ?? []).map(s => [s.id, s.name])], again(v => {
        const s = d.sounds.find(s => s.id === v);
        a.name = v;
        if (s) t.label = s.name;
      }))),
      note(d.hint || (d.connected ? "Du musst dafür in einem Sprachkanal sein." : "Discord ist nicht verbunden (siehe Einstellungen)."))];
    case "key": return field("Tasten (hier drücken oder schreiben, z. B. Ctrl+Shift+F9)", input(a.keys, change(v => a.keys = v), { autocapitalize: "off", autocomplete: "off", spellcheck: "false", onkeydown: e => keyInto(e, change(v => a.keys = v)) }));
    case "text": return field("Wird ins aktive Fenster getippt, z. B. Discord", el("textarea", { rows: 2, value: a.text, oninput: e => change(v => a.text = v)(e.target.value) }));
    case "open":
      if (!apps) { apps = []; send({ t: "apps" }); }
      return [field("Programm auf deinem PC", choose(apps.some(p => p.path === a.target) ? a.target : "", [["", apps.length ? "Bitte wählen" : "Suche …"], ...apps.map(p => [p.path, document.createTextNode(p.name)])], again(v => {
        a.target = v;
        t.label = apps.find(p => p.path === v)?.name ?? t.label;
        if (v) send({ t: "icon", path: v });
      }))), field("Oder Pfad / Link", input(a.target, change(v => a.target = v), { placeholder: "C:\\Spiele\\Spiel.exe oder https://…", spellcheck: "false" }))];
    case "sound": return [
      note(a.file || "Noch keine Datei gewählt."), upload("Sound wählen (mp3, wav)", "audio/*", ([f]) => again(() => a.file = f)()),
      field("Lautstärke", input(a.volume, change(v => a.volume = +v), { type: "range", min: 0, max: 1, step: .05 }))];
    case "page": return field("Seite", choose(a.page, [["", "Bitte wählen"], ...pages.filter(mine).map(p => [p.id, p.name])], change(v => a.page = v)));
    case "wait": return waitFields(a, change, again);
    case "panic": return panicFields(a, change);
    case "speak": return speakFields(a, t, change, again);
  }
}

function keyInto(e, set) {
  const k = comboOf(e);
  if (!k) return;
  e.preventDefault(); e.target.value = k; set(k);
}
/** Key press → the name the PC understands. Phone keyboards report no usable code and simply type. */
function comboOf(e) {
  if (["Control", "Shift", "Alt", "Meta", "AltGraph", "Unidentified", "Process"].includes(e.key) || !e.code) return "";
  const names = { ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", Backspace: "Back", NumpadAdd: "Add", NumpadSubtract: "Subtract", NumpadMultiply: "Multiply", NumpadDivide: "Divide",
    MediaTrackNext: "MediaNextTrack", MediaTrackPrevious: "MediaPreviousTrack", AudioVolumeUp: "VolumeUp", AudioVolumeDown: "VolumeDown", AudioVolumeMute: "VolumeMute" };
  // Letters follow the label on the key, so Y and Z are right on German keyboards.
  const key = /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : /^Digit\d$/.test(e.code) ? e.code[5]
    : /^Numpad\d$/.test(e.code) ? "NumPad" + e.code[6] : names[e.code]
    ?? (/^(F\d+|Space|Enter|Escape|Tab|Delete|Insert|Home|End|PageUp|PageDown|MediaPlayPause|MediaStop)$/.test(e.code) ? e.code : "");
  if (!key) return "";
  if (["Tab", "Back", "Delete", "Left", "Right", "Home", "End"].includes(key) && !(e.ctrlKey || e.altKey || e.metaKey)) return "";
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Win", key].filter(Boolean).join("+");
}

/** Pictures become small, at most 512 px on a button: a phone photo has 5 MB, and iPhones may send HEIC, which other browsers cannot show. GIFs stay as they are, to keep moving. */
async function shrink(f, most) {
  if (!/^image\/(?!gif)/.test(f.type)) return [f.name, f];
  const img = await createImageBitmap(f).catch(() => { throw new Error(`${f.name}: ${tr("Dieses Bild kann ich nicht lesen.")}`); });
  const k = Math.min(1, most / Math.max(img.width, img.height)), c = el("canvas", { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, "image/webp", .9)); // Safari answers with png
  return [f.name.replace(/\.[^.]*$/, "") + "." + blob.type.slice(6), blob];
}

/** Calls done([names]) with everything that arrived, even if a later file fails. */
function upload(text, accept, done, multiple = false, most = 512) {
  return el("label", { class: "btn" }, text, el("input", { type: "file", accept, multiple, onchange: async e => {
    const files = [...e.target.files], saved = [];
    try {
      for (const f of files) {
        toast(`Wird übertragen … ${saved.length + 1}/${files.length}`);
        const [name, body] = await shrink(f, most);
        const r = await fetch(`/upload?t=${token}&name=${encodeURIComponent(name)}`, { method: "POST", body });
        if (!r.ok) throw new Error(`${f.name}: ${tr((await r.text()).replaceAll('"', "") || "hat nicht geklappt.")}`);
        saved.push((await r.json()).file);
      }
      toast("Gespeichert.");
    } catch (err) { toast(err.message); }
    if (saved.length) done(saved);
  } }));
}

const ACCENTS = ["", "#d9480f", "#b8860b", "#2b8a3e", "#0b7285", "#1864ab", "#6741d9", "#c2255c"], BACKS = ["", "#16161c", "#1c1210", "#0f1a14", "#0d1826", "#180f24"];
const SHOWN = { phones: "Verbundene Handys", cpuTemp: "CPU-Temperatur", gpuTemp: "GPU-Temperatur", cpu: "CPU-Auslastung", gpu: "GPU-Auslastung", ram: "RAM", live: "Live seit", game: "Aktives Spiel", song: "Spotify-Song", mic: "Mikro an oder stumm", volume: "Lautstärke", claude5: "Claude-Limit (5 Stunden)", claudeWeek: "Claude-Limit (Woche)", claudeUntil: "Claude-Limit: wann es neu startet", rec: "Aufnahme seit", timer: "Countdown", play: "Spielzeit", clock: "Uhrzeit", net: "Internet (laden und senden)", lost: "Verlorene Bilder im Stream" };
const NEWS = ["claude5", "claudeWeek", "claudeUntil", "rec", "timer", "play", "clock", "net", "lost"]; // the notification of the Android app has no symbols for these
/** Rebuilds only when something shown here changed, and never under someone's typing. */
function drawSettings(force) {
  if (panel !== "settings" || !state) return;
  const { obs, app, discord, chat: c, look, lyrics, update: news } = state, cold = state.stats.cpuTemp == null;
  const key = JSON.stringify([obs.connected, obs.hint, obs.scene, app, discord, cold, code, via, c, look, lyrics, news, lang, board, state.claude, state.screen, state.stream, state.overlays, state.warnOn, section === "speak" && { ...state.speak, now: 0, more: 0 }, state.twitch.connected, section === "twitch" && (({ signedIn, name, partner, problem, code, live, titles }) => [signedIn, name, partner, problem, code, live, titles])(state.twitch), section === "claude" && [state.stats.claude5, state.stats.claudeWeek], section === "overlays" && [song?.look, song?.song?.title, song?.song?.on, song?.song?.picture]]);
  if (!force && (key === settingsKey || document.activeElement?.closest("#panel select, #panel input"))) return;
  settingsKey = key;
  const top = $("scroll").scrollTop, outputs = first => [["", first], ...app.devices.map(d => [d.id, d.name])], output = t => v => { document.activeElement.blur(); send({ t, id: v || null }); };
  // ok: undefined = no lamp, otherwise whether it is connected
  const part = (id, icon, title, ok, ...children) => ({ id, icon, title, ok, children });
  // from, key: where the list of what is shown stands in the state
  // What a display shows: those chosen in their order, below them the others to add.
  const shown = (key, from = state.look, name = key, not = []) => {
    const now = from[name].split(",").filter(k => SHOWN[k] && !not.includes(k)), set = list => { from[name] = list.join(","); document.activeElement.blur(); send({ t: "look", [key]: from[name] }); drawSettings(true); };
    const swap = (i, by) => () => { const l = [...now]; [l[i], l[i + by]] = [l[i + by], l[i]]; set(l); };
    return [now.length > 0 && el("div", { class: "channels" }, now.map((k, i) => el("div", { class: "row" }, el("span", {}, SHOWN[k]),
        el("button", { class: "btn", "aria-label": `${tr(SHOWN[k])} nach vorn`, disabled: !i, onclick: swap(i, -1) }, "↑"), el("button", { class: "btn", "aria-label": `${tr(SHOWN[k])} nach hinten`, disabled: i === now.length - 1, onclick: swap(i, 1) }, "↓"),
        el("button", { class: "btn danger", "aria-label": `${tr(SHOWN[k])} löschen`, onclick: () => set(now.filter(o => o !== k)) }, "✕")))),
      el("div", { class: "row adds" }, Object.keys(SHOWN).filter(k => !not.includes(k) && !now.includes(k)).map(k => button("+ " + tr(SHOWN[k]), () => set([...now, k]))))];
  };
  const parts = [
    part("phone", "smartphone", "Handys und Geräte", !!app.phones, app.names.length ? app.names.map(n => el("p", { class: "phone" }, el("i", { class: "dot ok" }), el("b", {}, own(n)))) : el("p", {}, "Noch kein Handy verbunden."),
      !local && field("Name von diesem Gerät", input(deviceName(), null, { maxlength: 40, onchange: e => { document.cookie = `device=${encodeURIComponent(e.target.value.trim())}; max-age=31536000; path=/; samesite=strict`; introduce(); } })), local ? pairing(app) : switching(app),
      !local && turnSettings(), el("h2", {}, "Dashboards für mehrere Handys"), boardSettings(),
      el("h2", {}, "Benachrichtigung am Handy"), el("p", {}, "Die Android-App zeigt oben dauerhaft, dass sie verbunden ist. Nichts angehakt = aus. Am iPhone erlaubt Apple das nicht."), shown("notice", state.look, "notice", NEWS)),
    part("open", "house", "Beim Öffnen", undefined, openSettings()),
    part("look", "palette", "Aussehen", undefined, el("div", { class: "row" }, flags()), lookSettings(look)),
    part("taskbar", "app-window", "Taskleiste", undefined, el("p", {}, "Steht neben Wetter und Uhr. Mit der Maus darüber siehst du die Details, ein Klick springt direkt dorthin. Verschieben: mit der Maus ziehen. Nichts angehakt = aus."), shown("taskbar"),
      look.moved && button("Zurück an den alten Platz", () => send({ t: "look", back: true })),
      look.taskbar && barStyle(look.bar, "bar", look.taskbar)),
    part("overlays", "layers", "Overlays", undefined, overlaySettings(state.overlays), lyricsSettings(lyrics),
      el("h2", {}, "Anzeige auf dem Bildschirm, auch über Spielen"), el("p", {}, "Zum Beispiel wie lange du live bist, dein Claude-Limit oder ein Countdown. Klicks gehen hindurch."), shown("screen", state.screen, "shows"),
      state.screen.shows && [button(state.screen.moving ? "Fertig" : "Verschieben", () => send({ t: "look", movescreen: !state.screen.moving }), state.screen.moving ? "main" : "btn"), barStyle(state.screen.bar, "screenbar", state.screen.shows)],
      el("h2", {}, "Anzeige im Stream"), el("p", {}, "Dasselbe für deine Zuschauer, mit eigener Auswahl und eigenem Aussehen. Liegt als Quelle in OBS."), shown("stream", state.stream, "shows"),
      state.stream.shows && [obs.connected ? button("In OBS einfügen", () => { if (send({ t: "numbersoverlay" })) toast("Die Anzeige liegt jetzt in deiner aktuellen OBS-Szene. Dort kannst du sie verschieben und größer ziehen."); }, "main") : el("p", {}, "Starte OBS, dann kannst du es hier einfügen."), addresses("/numbers", 1200, 700), barStyle(state.stream.bar, "streambar", state.stream.shows)],
      el("h2", {}, "Spotify im Stream"), songSettings(look)),
    part("stage", "monitor", "Stream-Overlays", undefined, section === "stage" && stageSettings()),
    part("obs", "clapperboard", "OBS", obs.connected, el("p", {}, obs.connected ? `Verbunden. Szene: ${obs.scene}` : obs.hint),
      obs.setup && button("Fernsteuerung einschalten", () => send({ t: "obs" }), "main"),
      obs.connected && [button("Seite mit allen Szenen und Kameras anlegen", () => newPage("OBS", [["scene", obs.scenes], ["source", Object.keys(obs.source)], ["mute", Object.keys(obs.mute)]].flatMap(([type, names]) =>
        names.map(name => newTile({ label: name, icon: ACTIONS[type].icon, actions: [{ type, ...ACTIONS[type].make, name }] }))))),
        el("p", {}, "Nur ein Knopf für eine Szene: „Bearbeiten“, auf ein freies Feld tippen, dann „Szenen in OBS, je ein Knopf“.")]),
    part("auto", "zap", "Automatik", undefined, section === "auto" && autoSettings()),
    part("speak", "speech", "Vorlesen", undefined, section === "speak" && speakSettings(state.speak)),
    part("twitch", "message-circle", "Twitch", state.twitch.signedIn ? state.twitch.connected : undefined, section === "twitch" && twitchSettings(state.twitch)),
    part("discord", "headphones", "Discord", discord.connected, discordSettings(discord)),
    part("chat", "message-circle", "Live-Chat", c.on ? Object.values(c.hints).some(h => !h) : undefined, chatSettings(c)),
    part("sound", "volume-2", "Sound-Ausgabe", undefined,
      field("Eigene Sounds abspielen auf", choose(app.device ?? "", outputs("Windows-Standard"), output("device"))),
      field("Zusätzlich abspielen auf (für den Voice-Chat)", choose(app.device2 ?? "", outputs("Nirgends"), output("device2"))),
      el("details", {}, el("summary", {}, "Freunde sollen eigene Sounds hören"),
        el("ol", {}, el("li", {}, link("https://vb-audio.com/Cable/", "VB-CABLE"), " installieren (kostenlos), PC neu starten."),
          el("li", {}, "Oben bei „Zusätzlich“ CABLE Input wählen."),
          el("li", {}, "Windows-Soundeinstellungen → Aufnahme → dein Mikro → Eigenschaften → „Abhören“: anhaken, Wiedergabe über CABLE Input."),
          el("li", {}, "In Discord als Eingabegerät CABLE Output wählen und die Rauschunterdrückung ausschalten.")))),
    part("claude", "bot", "Claude Code", app.claude,
      el("p", {}, "Zeigt deine Claude-Chats: was Claude gerade macht, mitlesen und antworten."),
      button("Claude-Fenster öffnen", openClaude, "main"),
      el("p", {}, app.claude ? "Fragt Claude nach einer Erlaubnis, erscheint sie auf dem Handy. Offene Claude-Sitzungen einmal neu starten." : "Erlaubnis-Fragen von Claude am Handy beantworten. Dafür kommt ein Eintrag in deine Claude-Einstellungen, eine Sicherung wird angelegt."),
      button(app.claude ? "Trennen" : "Claude verbinden", () => send({ t: "hook", on: !app.claude })),
      el("h2", {}, "Limits anzeigen"), el("p", {}, "Wie viel von deinem Claude-Abo verbraucht ist, in 5 Stunden und in der Woche. Danach auswählbar unter Taskleiste, unter Overlays und als Kachel („Bearbeiten“, freies Feld, Anzeigen)."),
      check("Limits lesen", state.claude.on, on => local ? send({ t: "claudelimit", on }) : (toast("Das geht nur am PC."), drawSettings(true))),
      state.claude.on && el("p", { class: "hint" }, state.stats.claude5 == null && state.stats.claudeWeek == null ? "Warte auf die ersten Zahlen. Starte Claude Code einmal im Terminal und schreib ihm etwas." : [state.stats.claude5 != null && `${tr("5 Stunden")}: ${state.stats.claude5} %`, state.stats.claudeWeek != null && `${tr("Woche")}: ${state.stats.claudeWeek} %`].filter(Boolean).join(" · ")),
      el("p", {}, "Die Zahlen gibt nur Claude Code im Terminal heraus (seine Statuszeile). Was du in der Cloud oder App verbrauchst, zählt mit, erscheint hier aber erst, wenn Claude Code im Terminal das nächste Mal antwortet."),
      el("h2", {}, "Cloud-Chats"), el("p", {}, CLOUD), link("https://claude.ai/code", "Cloud-Chats öffnen", "btn")),
    part("deck", "save", "Deck speichern und laden", undefined, el("p", {}, "Alles in einer Datei: Seiten, Knöpfe, Bilder, Sounds, Farben und Overlays. Anmeldungen und Passwörter sind nicht dabei."),
      el("a", { class: "btn main", href: `/deck?t=${token}`, download: "", onclick: () => toast("Die Datei landet in deinen Downloads.") }, "Deck speichern"),
      el("p", {}, "Auf dem anderen PC s1xdeck installieren und die Datei hier laden. Weitere Handys an diesem PC zeigen dein Deck von selbst."),
      loadDeck(), app.before && [el("p", {}, "Das alte Deck von vor dem letzten Laden oder dem großen Update ist noch da."), button("Vorheriges Deck zurückholen", () => { if (confirm(tr("Das vorherige Deck zurückholen? Das jetzige wird dafür aufgehoben."))) send({ t: "deckback" }); })]),
    part("app", "settings", "s1xdeck", undefined, el("p", {}, `Version ${app.version} · braucht gerade etwa ${app.ram} MB RAM.`),
      news ? button(news.busy ? "Wird geladen …" : `Update auf ${news.version} installieren`, () => news.busy || send({ t: "update" }), "main") : button("Nach Updates suchen", () => send({ t: "checkupdate" })),
      check("Mit Windows starten", app.autostart, on => send({ t: "autostart", on })),
      local && el("p", {}, "Dieses Fenster darfst du schließen, das spart noch mehr: s1xdeck läuft unten rechts neben der Uhr weiter."),
      el("h2", {}, "CPU-Temperatur"),
      !cold ? el("p", {}, `${state.stats.cpuTemp} °C, direkt vom Sensor im Prozessor. Beim Spielen sind 60 bis 85 °C normal.`)
        : app.driverProblem ? el("p", { class: "warn" }, app.driverProblem)
        : app.admin && !app.driverMissing ? el("p", {}, "Dein Prozessor meldet keine Temperatur.")
        : [el("p", {}, DRIVER), local ? button("CPU-Temperatur einschalten", () => send({ t: "admin" }), "main") : el("p", {}, "Einschalten geht am PC unter Einstellungen.")],
      local && [el("h2", {}, "Beenden"), button("s1xdeck beenden", () => { if (confirm(tr("s1xdeck beenden? Das Handy hat dann keine Verbindung mehr."))) send({ t: "quit" }); }, "btn danger")]),
  ], now = parts.find(p => p.id === section) ?? parts[0], open = id => { section = id; $("scroll").scrollTop = 0; drawSettings(true); };
  const inNav = document.activeElement?.closest("#panel nav");
  show(el("div", { class: "head" }, section && el("button", { class: "btn back", onclick: () => open("") }, "← Zurück"), el("h1", {}, "Einstellungen"), el("button", { class: "btn", onclick: () => { closePanel(); draw(); } }, "Schließen")),
    el("div", { class: "settings" + (section ? " open" : "") },
      el("nav", { "aria-label": "Einstellungen" }, parts.map(p => el("button", { "aria-current": p === now && "true", onclick: () => open(p.id) }, picture("i:" + p.icon), el("span", {}, p.title),
        p.ok !== undefined && el("i", { class: "dot" + (p.ok ? " ok" : ""), role: "img", "aria-label": p.ok ? "Verbunden" : "Nicht verbunden" })))),
      el("div", { class: "part" }, el("h2", { class: "title" }, now.title), now.children)));
  if (inNav) $("panel").querySelector("nav [aria-current]")?.focus();
  $("scroll").scrollTop = top;
}
const link = (href, text, cls) => el("a", { href, target: "_blank", rel: "noreferrer", class: cls }, text);
const CLOUD = "Chats aus der Cloud gibt Anthropic nur in der eigenen App und auf claude.ai heraus, deshalb stehen sie hier nicht in der Liste. Der Knopf öffnet sie direkt, dort kannst du mitlesen, schreiben und erlauben.";
const swatches = (name, list, now, plain, set) => el("div", {}, el("p", {}, name), el("div", { class: "swatches", role: "group", "aria-label": name },
  list.map(v => el("button", { style: `--c:${v || plain}`, "aria-label": v || "Standardfarbe", "aria-pressed": String((now || "") === v), onclick: () => set(v) })),
  input(now || (plain[0] === "#" ? plain : "#ffffff"), null, { type: "color", "aria-label": "Eigene Farbe", onchange: e => set(e.target.value) })));
const INKS = ["", "#ffffff", "#ff5c6c", "#ffb020", "#4cd07d", "#4dabf7", "#b197fc", "#101013"], EITHER = "linear-gradient(135deg,#fff 50%,#101013 50%)";

function lookSettings(look) {
  const set = change => { document.activeElement.blur(); send({ t: "look", ...change }); };
  return [el("h2", {}, "Sparmodus"), check("Auf diesem Gerät ohne Glas, Schnee und Bewegung", kept("plain"), on => { keep("plain", on ? "1" : ""); plain(); }), el("p", {}, "Braucht weniger Speicher und Akku. Gut für ältere Handys und neben einem Spiel."),
    el("h2", {}, "Winter"), field("Schnee, Lichterkette und Mütze", choose(look.winter, [["snow", "An, es schneit"], ["still", "An, ohne Bewegung"], ["off", "Aus"]], winter => set({ winter }))),
    el("h2", {}, "Farben"), swatches("Farbe", ACCENTS, look.accent, "#c4122b", accent => set({ accent })), swatches("Hintergrund (bleibt dunkel, damit man alles lesen kann)", BACKS, look.background, "#050506", background => set({ background })),
    el("h2", {}, "Eigenes Bild als Hintergrund"), el("p", {}, "Zeigen dann alle Geräte, auch ein bewegtes GIF geht."),
    el("div", { class: "row" }, upload(look.picture ? "Anderes Bild wählen" : "Bild wählen", "image/*", ([picture]) => set({ picture }), false, 2560), look.picture && button("Bild weg", () => set({ picture: "" }))),
    look.picture && field("Wie dunkel, damit man die Knöpfe gut sieht", input(look.dim, null, { type: "range", min: 0, max: 90, step: 5, oninput: e => document.documentElement.style.setProperty("--dim", e.target.value / 100), onchange: e => set({ dim: +e.target.value }) }))];
}

/** For this device alone: no blur, no snow, nothing that moves by itself. */
const plain = () => document.documentElement.classList.toggle("plain", !!kept("plain"));
plain();

/** The app can hold the deck one way. Safari cannot, it follows the lock of the iPhone. */
function turnSettings() {
  const app = window.s1xdeckApp, now = app?.turned?.();
  return [el("h2", {}, "Hoch oder quer"), app?.turn ? el("div", { class: "seg" }, [["auto", "Dreht mit"], ["wide", "Immer quer"], ["high", "Immer hoch"]].map(([how, name]) => el("button", { "aria-pressed": String(now === how), onclick: () => { app.turn(how); setTimeout(() => drawSettings(true), 100); } }, name)))
    : el("p", {}, app ? "Fest auf quer oder hoch stellen kann die neue App. Lade sie einmal neu: s1xdeck.pages.dev" : "Das Deck dreht sich mit dem Handy. Bleibt es am iPhone hochkant: oben rechts nach unten wischen und das Schloss mit dem Pfeil ausschalten.")];
}

/** Works without the connection to Discord. */
const discordCamera = () => [el("h2", {}, "Kamera wechseln"),
  el("p", {}, "Discord lässt kein Programm seine Kamera auswählen. Darum bekommt es einmal die „OBS Virtual Camera“, und s1xdeck wechselt dahinter. Das klappt auch ohne die Verbindung unten."),
  el("ol", {}, el("li", {}, "Tippe hier eine Kamera an. Beim ersten Mal richtet s1xdeck OBS dafür ein, das dauert ein paar Sekunden.", el("div", { class: "row" }, state.cams.map(c => el("button", { class: "btn", "aria-pressed": String(state.obs.dcamdev === c.id), onclick: () => send({ t: "pick", type: "dcamdev", name: c.id }) }, document.createTextNode(c.name))), !state.cams.length && el("p", {}, "Windows findet gerade keine Kamera."))),
    el("li", {}, "In Discord: Einstellungen → Sprache & Video → Kamera → „OBS Virtual Camera“."),
    el("li", {}, "Fertig. Knöpfe dafür liegen auf der Seite „Kameras“ und unter „Neuer Knopf“ → Discord.")),
  el("p", {}, "Die virtuelle Kamera zeigt dann nur deine Kamera statt dem ganzen OBS-Bild. Zurück geht es in OBS mit dem Zahnrad neben „Virtuelle Kamera starten“ → Programm.")];

function discordSettings(d) {
  return [discordCamera(), el("h2", {}, "Verbindung für Mikro, Ton, Kamera an/aus und Sounds"), discordLink(d)];
}
function discordLink(d) {
  if (d.connected) return [el("p", {}, `Verbunden. ${d.sounds.length} Sounds gefunden.`), d.hint && el("p", { class: "warn" }, d.hint), el("div", { class: "row" },
      button("Seite mit allen Sounds anlegen", () => newPage("Discord-Sounds", d.sounds.map(s => newTile({ label: s.name, actions: [{ type: "dsound", name: s.id }] })))),
      button("Sounds neu laden", () => send({ t: "dsounds" }))),
    !d.video && [el("p", { class: "warn" }, "Für Kamera und Bildschirm teilen fehlt noch die Freigabe."), local ? button("Neu freigeben", () => { send({ t: "discord" }); toast("Bestätige jetzt die Anfrage in Discord."); }, "main") : el("p", {}, "Am PC unter Einstellungen → Discord auf „Neu freigeben“ klicken.")]];
  if (!local) return el("p", {}, d.hint || "Am PC unter Einstellungen einrichten.");
  return [d.hint && el("p", {}, d.hint), d.configured && button("Verbinden", () => send({ t: "discord" }), "main"),
    el("details", { open: !d.configured }, el("summary", {}, "Einrichten (einmal, 2 Minuten)"),
      el("p", {}, "Leg dafür eine eigene Discord-App an, auch wenn du schon eine für einen Bot hast. So bleibt der Bot unberührt."),
      el("ol", {}, el("li", {}, link("https://discord.com/developers/applications", "Discord-Portal öffnen"), ", „New Application“, Name z. B. s1xdeck."),
        el("li", {}, "Links auf OAuth2. Bei Redirects ", el("b", {}, "http://localhost"), " eintragen und speichern."),
        el("li", {}, "Client ID und Client Secret hierher kopieren. Beides bleibt auf diesem PC.")),
      field("Client ID", input(draft.id, v => draft.id = v, { inputmode: "numeric", autocomplete: "off" })),
      field("Client Secret", input(draft.secret, v => draft.secret = v, { type: "password", autocomplete: "off" })),
      button("Speichern und verbinden", () => { send({ t: "discord", ...draft }); draft.secret = ""; toast("Bestätige jetzt die Anfrage in Discord."); }, "main"))];
}

/** The text of the running song on the screen of the PC. */
/** Saved sets of everything on this page, each under a name. */
function overlaySettings(o) {
  const say = (what, more) => send({ t: "overlays", do: what, ...more }), ask = old => prompt(tr("Wie soll das Overlay heißen? Zum Beispiel wie das Spiel."), old)?.trim();
  return [el("h2", {}, "Gespeicherte Overlays"), el("p", {}, "Speichert alles auf dieser Seite genau so, wie es gerade ist, auch den Platz. Zum Beispiel eins für jedes Spiel. Es bleibt auch nach Updates. Lädt auch mit einem Knopf auf dem Handy („Bearbeiten“, freies Feld, Musik)."),
    o.list.length > 0 && el("div", { class: "saved" }, o.list.map(name => el("div", {}, el("button", { class: "btn", "aria-pressed": String(o.now === name), onclick: () => say("load", { name }) }, own(name)),
      el("button", { class: "btn more", "aria-label": `${name}: mehr`, onclick: e => menu(e, own(name), ["So wie jetzt überschreiben", () => say("save", { name })], ["Umbenennen", () => { const to = ask(name); if (to && to !== name) say("rename", { name, to }); }],
        ["Code kopieren (für andere PCs und Freunde)", () => say("code", { name })], ...local ? [["Als Datei speichern", () => say("code", { name, file: true })]] : [], ["Löschen", () => { if (confirm(tr(`Overlay „${name}“ löschen?`))) say("delete", { name }); }]) }, "⋯")))),
    el("div", { class: "row" }, button("Jetziges speichern", () => { const name = ask(""); if (name && (!o.list.includes(name) || confirm(tr(`„${name}“ gibt es schon. Überschreiben?`)))) say("save", { name }); }, "main"),
      button("Code einfügen", () => { const code = prompt(tr("Overlay-Code hier einfügen:")); if (code) say("add", { code }); }),
      el("label", { class: "btn" }, "Datei laden", el("input", { type: "file", accept: ".s1xoverlay,.txt", onchange: async e => { const [file] = e.target.files; e.target.value = ""; if (file) say("add", { code: (await file.slice(0, 20000).text()) }); } })))];
}
/** The code holds the whole overlay, so nothing has to be kept anywhere else. */
function giveOverlay({ name, code, file }) {
  if (file) {
    const href = URL.createObjectURL(new Blob([code + "\n"]));
    el("a", { href, download: name.replace(/[\\/:*?"<>|.]+/g, " ").trim() + ".s1xoverlay" }).click();
    setTimeout(() => URL.revokeObjectURL(href), 60e3);
    return toast("Die Datei landet in deinen Downloads.");
  }
  copy(code, "Code kopiert. Füge ihn am anderen PC unter Einstellungen → Overlays ein.");
}

function lyricsSettings(l) {
  const set = change => { document.activeElement.blur(); Object.assign(l, change); send({ t: "lyrics", ...change }); drawSettings(true); };
  return [el("h2", {}, "Songtext auf dem Bildschirm"), el("p", {}, "Liegt am PC über allem, wie das Overlay von Discord, auch über Spielen im randlosen Fenster. Klicks gehen hindurch."),
    check("Songtext zeigen", l.on, on => set({ on })), l.hint && el("p", { class: "hint" }, l.hint),
    l.on && [field("Anordnung", choose(String(l.spread), [["false", "Zeile für Zeile"], ["true", "Einzelne Wörter, über den ganzen Bildschirm verteilt"]], v => set({ spread: v === "true" }))),
      !l.spread && button(l.moving ? "Fertig" : "Verschieben", () => set({ move: !l.moving }), l.moving ? "main" : "btn"),
      field("Größe", choose(String(l.size), [["20", "Klein"], ["28", "Normal"], ["38", "Groß"], ["52", "Sehr groß"]], v => set({ size: +v }))),
      el("p", {}, "Stil"), el("div", { class: "styles", role: "group", "aria-label": "Stil" }, [["xmas", "Weihnachten"], ["plain", "Schatten"], ["outline", "Umrandung"], ["karaoke", "Karaoke"], ["glow", "Leuchten"], ["dark", "Dunkles Feld"], ["color", "Farbiges Feld"]].map(([k, name]) => el("button", { class: "ly " + k, "aria-pressed": String(l.look === k), onclick: () => set({ look: k }) }, el("b", { style: l.font && `font-family:'${l.font}',sans-serif` }, name)))),
      field("Schrift", choose(l.font, FONTS, v => set({ font: v }))),
      !l.spread && field("Zeilen", choose(String(l.rows), [["1", "Nur die gesungene"], ["2", "Auch die nächste"], ["3", "Vorige, gesungene und nächste"]], v => set({ rows: +v }))),
      field("Wenn der Text zu spät oder zu früh kommt", choose(String(l.shift), [["-1", "1 Sekunde später"], ["-0.5", "Etwas später"], ["0", "Genau wie das Lied"], ["0.5", "Etwas früher"], ["1", "1 Sekunde früher"], ["2", "2 Sekunden früher"]], v => set({ shift: +v }))),
      field("Deckkraft", input(l.strong, null, { type: "range", min: 20, max: 100, onchange: e => set({ strong: +e.target.value }) })),
      !l.spread && check("Neue Zeilen weich einblenden", l.soft, on => set({ soft: on })),
      swatches("Textfarbe", INKS, l.color, EITHER, color => set({ color })),
      el("h2", {}, "Songtext im Stream"), el("p", {}, "Genau so, wie du ihn auf deinem Bildschirm siehst, durchsichtig, für OBS und TikTok LIVE Studio."),
      state.obs.connected ? button("In OBS einfügen", () => { if (send({ t: "lyricsoverlay" })) toast("Der Songtext liegt jetzt in deiner aktuellen OBS-Szene."); }) : el("p", { class: "hint" }, "Starte OBS, dann kannst du ihn hier einfügen."),
      check("Nur im Stream zeigen, nicht auf meinem Bildschirm", l.only, only => set({ only })), addresses("/lyrics", l.spread ? 1920 : 1240, l.spread ? 1080 : 330)],
    el("p", {}, "Spotify gibt seine Songtexte nicht an andere Programme. Sie kommen deshalb von lrclib.net, kostenlos und ohne Anmeldung. Dafür schickt s1xdeck Titel und Künstler dorthin, sonst nichts und nur, wenn es eingeschaltet ist. Nicht jedes Lied ist dabei. Dann steht kurz „Songtext nicht verfügbar“ auf dem Bildschirm.")];
}

function loadDeck() {
  return el("label", { class: "btn" }, "Deck laden", el("input", { type: "file", onchange: async e => {
    const [file] = e.target.files;
    e.target.value = "";
    if (!file || !confirm(tr("Dein jetziges Deck wird ersetzt. Du kannst es danach zurückholen. Lade nur Decks von Leuten, denen du vertraust: Knöpfe können Programme öffnen."))) return;
    toast("Wird übertragen …");
    try {
      const r = await fetch(`/deck?t=${token}`, { method: "POST", body: file });
      toast(r.ok ? "Deck geladen." : tr((await r.text()).replaceAll('"', "") || "Das hat nicht geklappt."));
    } catch { toast("Das hat nicht geklappt."); }
  } }));
}

/** How the text in the taskbar looks. The change shows on the PC right away. */
/** key: "bar" for the taskbar, "screenbar" for the display over the screen, "streambar" for the one in the stream. shows: what it displays, for the example. */
const EXAMPLE = { phones: { value: "2" }, live: { word: "LIVE", value: "1:24:07", alert: true }, rec: { word: "REC", value: "0:12:31", alert: true }, timer: { word: "Countdown", value: "4:32" }, cpu: { word: "CPU 34 %", value: "61°", load: 34 }, gpu: { word: "GPU 72 %", value: "68°", load: 72 }, ram: { word: "RAM", value: "57 %", load: 57 }, claude: { word: "Claude", value: "42 %", load: 42 },
  until: { word: "Limit", value: "18:40" }, volume: { value: "80" }, mic: { value: "" }, clock: { word: "Uhr", value: "20:15" }, game: { word: "Spiel", value: "Roblox" }, play: { word: "Spielzeit", value: "0:47:10" }, song: { word: "Künstler", value: "Name vom Lied" }, net: { word: "Mbit/s", value: "↓48 ↑6,2" }, lost: { word: "Verloren", value: "0,0 %" } };
function barStyle(bar, key, shows) {
  const set = change => { document.activeElement.blur(); Object.assign(bar, change); send({ t: "look", [key]: change }); drawSettings(true); };
  const slide = (name, k, min, max) => field(name, input(bar[k], null, { type: "range", min, max, onchange: e => set({ [k]: +e.target.value }) }));
  const kinds = [...new Set(shows.split(",").map(k => k === "claudeUntil" ? "until" : k.startsWith("claude") ? "claude" : k.replace("Temp", "")))], card = numbersCard(kinds.map(k => ({ kind: k, ...EXAMPLE[k], word: tr(EXAMPLE[k].word ?? "") })), bar, state.look.accent, state.look.winter);
  return [el("h2", {}, "Design"), el("div", { class: "preview", "aria-hidden": "true" }, card),
    key !== "bar" && [field("Richtung", choose(String(bar.column), [["false", "Nebeneinander"], ["true", "Untereinander"]], v => set({ column: v === "true" }))),
      field("Zeigen", choose(bar.when, [["", "Immer"], ["game", "Nur wenn ein Spiel läuft"], ["live", "Nur wenn du live bist"]], v => set({ when: v }))), slide("Deckkraft", "strong", 20, 100)],
    field("Anordnung", choose(bar.icons ? bar.numbers ? "both" : "icons" : bar.oneLine ? "line" : "names", [["both", "Symbole mit Zahl"], ["icons", "Nur Symbole"], ["names", "Name über der Zahl"], ["line", "Name und Zahl in einer Zeile"]], v => set({ icons: v === "both" || v === "icons", numbers: v !== "icons", oneLine: v === "line" }))),
    slide("Größe", "size", 9, 32),
    field("Hintergrund", choose(bar.look, [["plain", "Durchsichtig"], ["dark", "Dunkles Feld"], ["light", "Helles Feld"], ["glass", "Glas"], ["color", "Farbiges Feld"], ["outline", "Nur Rahmen"]], v => set({ look: v }))),
    ["color", "outline"].includes(bar.look) && swatches(bar.look === "color" ? "Farbe vom Feld" : "Farbe vom Rahmen", ACCENTS, bar.fill, getComputedStyle(document.documentElement).getPropertyValue("--red").trim() || "#c4122b", fill => set({ fill })),
    bar.look !== "plain" && slide("Runde Ecken", "round", 0, 30),
    slide("Abstand", "gap", 2, 40),
    field("Schrift", choose(bar.font, FONTS, v => set({ font: v }))),
    swatches("Textfarbe", INKS, bar.color, EITHER, color => set({ color })),
    swatches("Farbe der Symbole", INKS, bar.symbols, EITHER, symbols => set({ symbols })),
    el("div", { class: "row" }, button("Alles auf Standard", () => set({ oneLine: false, color: "", symbols: "", fill: "", font: "", numbers: true, column: false, strong: 100, when: "", ...{ bar: { look: "plain", size: 12, icons: true, gap: 12, round: 9 }, screenbar: { look: "dark", size: 14, icons: false, gap: 12, round: 9 }, streambar: { look: "dark", size: 22, icons: true, gap: 18, round: 12 } }[key] })))];
}
const FONTS = [["", "Normal"], ["Arial Black", "Fett"], ["Impact", "Schmal und fett"], ["Segoe Script", "Schreibschrift"], ["Segoe Print", "Handschrift"], ["Georgia", "Buch"], ["Consolas", "Computer"]];

/** With what s1xdeck opens, for every device on its own. */
function openSettings() {
  const set = (key, name, value) => { document.activeElement.blur(); opens[key] = value; keep(name, value); drawSettings(true); }, here = pages.filter(mine), known = ["", "last"].includes(opens.page) || here.some(p => p.id === opens.page);
  return [el("p", {}, local ? "Gilt für das Fenster am PC, wenn du s1xdeck normal öffnest. Jedes Handy stellst du am Handy selbst ein." : "Gilt nur für dieses Handy."),
    field("Zuerst zeigen", choose(known ? opens.page : "", [["", "Startbildschirm (die erste Seite)"], ["last", "Die Seite, auf der ich zuletzt war"], ...here.map(p => [p.id, own(p.name) || "Seite"])], v => set("page", "start", v))),
    !local && field("Wenn ich aus einer anderen App zurückkomme", choose(String(opens.back), [["0", "Sofort wieder dorthin"], ["60", "Erst wenn ich länger als 1 Minute weg war"], ["600", "Erst wenn ich länger als 10 Minuten weg war"], ["-1", "Nie, dort bleiben wo ich war"]], v => set("back", "back", +v))),
    check("Läuft ein Spiel mit eigener Seite, kommt diese zuerst", opens.game, on => { opens.game = on; keep("startgame", on ? "" : "no"); }),
    el("p", {}, "Beim Bearbeiten bleibst du immer dort, wo du warst.")];
}

/** Each phone can show other pages. */
function boardSettings() {
  const name = b => b || "Haupt-Dashboard", go = b => { useBoard(b); editing = false; draw(); drawSettings(true); };
  const ask = old => { const n = prompt(tr("Wie soll das Dashboard heißen? Zum Beispiel: Tablet"), old)?.trim().slice(0, 30); if (n && boards().includes(n)) { toast("Diesen Namen gibt es schon."); return ""; } return n; };
  return [el("p", {}, "Jedes Gerät zeigt sein eigenes Dashboard. Verbinde das zweite Handy genauso wie das erste, dann wähle dort hier ein anderes."),
    field("Auf diesem Gerät zeigen", choose(board, boards().map(b => [b, b ? document.createTextNode(b) : name(b)]), v => { document.activeElement.blur(); go(v); })),
    el("div", { class: "row" },
      button("+ Leeres Dashboard", () => { const n = ask(); if (!n) return; pages.push({ id: newId(), name: "Start", board: n, cols: 4, game: "", tiles: [] }); save(); go(n); }),
      button("+ Kopie von diesem", () => {
        const n = ask();
        if (!n) return;
        const copies = structuredClone(pages.filter(mine)), ids = new Map(copies.map(p => [p.id, newId()]));
        for (const p of copies) {
          Object.assign(p, { id: ids.get(p.id), board: n });
          delete p.keys;
          for (const t of p.tiles) { t.id = newId(); delete t.keys; for (const a of t.actions) if (ids.has(a.page)) a.page = ids.get(a.page); }
        }
        pages.push(...copies); save(); go(n);
      })),
    board && el("div", { class: "row" },
      button("Umbenennen", () => { const n = ask(board); if (!n) return; for (const p of pages.filter(mine)) p.board = n; save(); go(n); }),
      button("Dashboard löschen", () => { if (!confirm(tr(`Dashboard „${board}“ mit allen Seiten löschen?`))) return; pages = pages.filter(p => !mine(p)); save(); go(""); }, "btn danger"))];
}

let song = null; // what is playing, and how the overlay shows it
setInterval(() => document.querySelector(".preview .song")?.tick(), 500);
function songSettings(look) {
  if (!song) return [];
  const set = change => { document.activeElement.blur(); Object.assign(song.look, change); send({ t: "songlook", ...change }); drawSettings(true); }, l = song.look, now = song.song;
  const card = songCard(now ?? { title: tr("Name vom Lied"), artist: tr("Künstler"), on: false, at: 83, length: 214 }, { ...l, hidePaused: false }, look.accent, now ? now.picture ? `/cover?t=${encodeURIComponent(token)}&n=${now.picture}` : "" : "/icon.png", look.winter);
  return [el("p", {}, "Zeigt im Stream, was du gerade hörst. Kommt direkt von Windows, ohne Anmeldung bei Spotify."),
    el("div", { class: "preview" }, card), !now && el("p", {}, "Gerade läuft nichts. Das ist ein Beispiel."),
    state.obs.connected ? button("In OBS einfügen", () => { if (send({ t: "songoverlay" })) toast("Das Lied liegt jetzt in deiner aktuellen OBS-Szene. Dort kannst du es verschieben und größer ziehen."); }, "main") : el("p", {}, "Starte OBS, dann kannst du es hier einfügen."),
    [["cover", "Bild vom Album"], ["title", "Name vom Lied"], ["artist", "Künstler"], ["bar", "Balken"], ["hidePaused", "Bei Pause ausblenden"]].map(([k, name]) => check(name, l[k], on => set({ [k]: on }))),
    field("Zeit", choose(l.time, [["left", "Wie lange es noch geht"], ["both", "Gespielt und gesamt"], ["", "Keine Zeit"]], v => set({ time: v }))),
    field("Aussehen", choose(l.look, [["plain", "Nur Text, durchsichtig"], ["dark", "Auf dunklem Feld"], ["color", "Auf farbigem Feld"]], v => set({ look: v }))),
    field("Anordnung", choose(l.layout, [["side", "Bild links, Text daneben"], ["below", "Bild oben, Text darunter"]], v => set({ layout: v }))),
    check("Auch andere Programme zeigen (Browser, YouTube, …)", l.anyPlayer, on => set({ anyPlayer: on })),
    addresses("/song", 680, 680)];
}

const names = {}; // typed, but not saved yet
function chatSettings(c) {
  const hint = site => c.on && c[site] && el("p", { class: "hint" }, c.hints[site] || (c.hints[site] === "" ? "Verbunden, der Chat läuft." : "Kommt gleich dran."));
  return [el("p", {}, "Ein gemeinsamer Chat aus Twitch, YouTube und TikTok. Trag ein, wie du dort heißt. Was du nicht nutzt, bleibt leer."),
    Object.entries(SITES).map(([site, [title]]) => [el("label", {}, el("span", {}, logo(site), document.createTextNode(title)),
      input(names[site] ?? c[site], v => names[site] = v, { maxlength: 60, autocapitalize: "off", autocomplete: "off", spellcheck: "false", placeholder: "Dein Name dort" })), hint(site),
      site !== "twitch" && c.on && c[site] && local && button("Neu anmelden", () => send({ t: "signin", site }))]),
    el("p", {}, "Bei YouTube und TikTok öffnet sich am PC ein Browser-Fenster. Dort meldest du dich an, danach liest s1xdeck den Chat von der Seite ab. Dein Passwort sieht s1xdeck nicht."),
    el("div", { class: "row" }, button(c.on ? "Speichern" : "Chat einschalten", () => { if (send({ t: "chat", ...Object.fromEntries(Object.keys(SITES).map(s => [s, names[s] ?? c[s]])), on: true })) for (const s in names) delete names[s]; }, "main"),
      c.on && button("Ausschalten", () => send({ t: "chat", ...Object.fromEntries(Object.keys(SITES).map(s => [s, c[s]])), on: false }))),
    !pages.some(p => mine(p) && p.tiles.some(t => t.widget === "chat")) && button("Chat-Seite anlegen", () => newPage("Live-Chat", [newTile({ widget: "chat", w: 4, h: 6 })])),
    el("h2", {}, "Chat im Stream zeigen"),
    el("p", {}, "Durchsichtig, passt über jedes Bild. In OBS kannst du ihn danach verschieben und größer ziehen."),
    state.obs.connected ? button("In OBS einfügen", () => { if (send({ t: "overlay" })) toast("Der Chat liegt jetzt in deiner aktuellen OBS-Szene."); }) : el("p", {}, "Starte OBS, dann kannst du ihn hier einfügen."),
    addresses("/overlay", 576, 648),
    field("Schriftgröße im Stream", choose(String(c.size), [18, 22, 26, 32, 40, 50].concat([18, 22, 26, 32, 40, 50].includes(c.size) ? [] : c.size).map(n => [n, String(n)]), v => save2({ size: +v }))),
    field("Nachrichten verschwinden", choose(String(c.seconds), [["0", "Nie"], ["15", "Nach 15 Sekunden"], ["30", "Nach 30 Sekunden"], ["60", "Nach 1 Minute"]], v => save2({ seconds: +v })))];
  function save2(change) { document.activeElement.blur(); send({ t: "overlaylook", ...change }); }
}

const DRIVER = "Windows gibt sie nur über einen Treiber (PawnIO) und Admin-Rechte her. s1xdeck bringt den Treiber mit und richtet alles ein. Windows fragt dann bei jedem Start von s1xdeck einmal nach.";
const WAYS = [["wlan", "WLAN"], ["usb", "USB-Kabel"]];
const ways = (now, go) => el("div", { class: "seg", role: "group", "aria-label": "Verbindung" }, WAYS.map(([k, name]) => el("button", { "aria-pressed": String(k === now), onclick: () => go(k) }, name)));

/** On the PC: choose WLAN or cable, then connect phones, as many as one likes. */
function pairing(app) {
  const usb = via === "usb", [first, ...others] = app.links.filter(l => l.usb === usb).map(l => l.address), { cable } = app;
  // Behind the # nothing is sent to the website. It opens the app on Android and goes straight on to the PC on an iPhone.
  const url = first && `https://s1xdeck.pages.dev/c#${first}/${code}`;
  const connect = [code ? [url && el("img", { class: "qr", alt: "QR-Code zum Verbinden", src: `/qr?t=${token}&text=${encodeURIComponent(url)}` }), el("div", { class: "code" }, code),
      el("p", {}, "Dieser Code bleibt immer gleich und gilt für alle deine Geräte. Aus Sicherheit nimmt der PC ihn nur an, solange er hier steht (15 Minuten)."), button("Anderen Code machen", () => send({ t: "pair", new: true }))]
    : button("Code anzeigen", () => send({ t: "pair" }), "main")];
  const state = { ok: "Bereit. Öffne die s1xdeck-App.", ask: "Entsperr das Handy und tippe auf „Zulassen“.", wait: "Wird gerade erkannt …" };
  return [ways(via, k => { via = k; drawSettings(true); }),
    usb ? [
      el("h2", {}, "Android am Kabel"), el("p", {}, "Geht ohne WLAN und mit so vielen Handys, wie dein PC Anschlüsse hat. Pro Handy einmal den Entwicklermodus einschalten:"),
      el("details", { open: !cable.phones.some(p => p.state === "ok") }, el("summary", {}, "Entwicklermodus einschalten"), el("ol", {},
        el("li", {}, "Am Handy Einstellungen → „Telefoninfo“ oder „Über das Telefon“. Bei Samsung dort noch auf „Softwareinformationen“."),
        el("li", {}, "7-mal schnell auf „Buildnummer“ tippen, bis dort steht, dass du jetzt Entwickler bist."),
        el("li", {}, "Zurück in den Einstellungen gibt es jetzt „Entwickleroptionen“ (bei Samsung ganz unten, sonst oft unter „System“). Dort „USB-Debugging“ einschalten."),
        el("li", {}, "Handy mit dem Kabel an den PC stecken. Am Handy „Von diesem Computer immer zulassen“ anhaken und auf „Zulassen“ tippen."))),
      cable.on ? [cable.phones.length ? cable.phones.map(p => el("p", { class: "phone" }, el("i", { class: "dot" + (p.state === "ok" ? " ok" : "") }), el("b", {}, document.createTextNode(p.name)), " ", el("span", {}, state[p.state])))
          : el("p", {}, "Noch kein Handy erkannt. Manche Kabel laden nur: Nimm eins, das auch Daten überträgt."),
          cable.hint && el("p", { class: "warn" }, document.createTextNode(cable.hint)), button("Android am Kabel ausschalten", () => send({ t: "cable", on: false }))]
        : [button(cable.busy ? "Wird geladen …" : "Android am Kabel einschalten", () => cable.busy || send({ t: "cable", on: true }), "main"),
          el("p", {}, "Beim ersten Mal lädt s1xdeck dafür das Werkzeug adb von Google (etwa 7 MB). Es gelten die ", link("https://developer.android.com/studio/terms", "Bedingungen von Google"), ".")],
      el("p", {}, "USB-Debugging erlaubt dem PC sehr viel am Handy. Lass es nur an deinem eigenen PC zu, und schalte es aus, wenn du es nicht mehr brauchst."),
      el("h2", {}, "iPhone am Kabel"), el("p", {}, first ? `Handy am Kabel erkannt (${[first, ...others].join(", ")}).` : "Beim iPhone hilft der Entwicklermodus nicht, dort geht es über den Hotspot. Ein iPhone am Kabel, weitere über WLAN."),
      el("details", { open: !first }, el("summary", {}, "Kabel einrichten"), el("ol", {},
        el("li", {}, "Am PC ", link("https://apps.microsoft.com/detail/9np83lwlpz9k", "Apple-Geräte"), " installieren, Kabel einstecken, am iPhone „Vertrauen“ tippen."),
        el("li", {}, "Am iPhone Einstellungen → Persönlicher Hotspot → „Zugriff für andere erlauben“ an."))),
      first && [el("p", { class: app.mobileData && "warn" }, app.mobileData
          ? "Achtung: Dein PC geht gerade über das Handy ins Internet. Ein Stream verbraucht so schnell dein Datenvolumen."
          : "Einmal nötig: s1xdeck in der Firewall freigeben und das PC-Internet auf WLAN/LAN lassen. Windows fragt nach Admin-Rechten."),
        button("Kabel-Verbindung freigeben", () => send({ t: "usb" }), app.mobileData ? "main" : "btn")],
      el("h2", {}, "Code zum Verbinden"), connect]
      : [el("p", {}, first ? "PC und Handy müssen im selben WLAN sein." : "Dieser PC ist mit keinem Netzwerk verbunden."), connect],
    el("ol", {}, el("li", {}, el("b", {}, "iPhone: "), "QR-Code mit der Kamera scannen, dein Deck geht auf. Danach in Safari Teilen → „Zum Home-Bildschirm“."),
      el("li", {}, el("b", {}, "Android: "), "App installieren, dann den QR-Code mit der Kamera oder in der App scannen. Sie geht auf und verbindet sich. Der Code zum Eintippen geht auch.")),
    !usb && first && el("p", {}, `Klappt es nicht: in der Windows-Firewall s1xdeck erlauben und das WLAN in Windows auf „Privates Netzwerk“ stellen. Adresse von Hand: ${[first, ...others].join(", ")}`)];
}

/** On the phone: change to the other way or to another PC without pairing again. */
function switching(app) {
  const inApp = navigator.userAgent.includes("s1xdeck-app"), now = location.hostname === "127.0.0.1" || app.links.find(l => l.address === location.host)?.usb ? "usb" : "wlan", bridge = window.s1xdeckApp;
  return [
    ways(now, k => {
      const to = app.links.find(l => l.usb === (k === "usb"));
      if (k === now) return;
      if (inApp) location.href = "s1xdeck://" + k;
      else if (to) location.href = `http://${to.address}/?t=${token}`;
      else toast(k === "usb" ? "Erst Kabel einstecken und am iPhone den Persönlichen Hotspot einschalten." : "Der PC ist in keinem WLAN oder LAN.");
    }),
    now === "usb" && app.mobileData && el("p", { class: "warn" }, "Achtung: Der PC geht über dieses Handy ins Internet und verbraucht dein Datenvolumen. Am PC unter Einstellungen → USB-Kabel auf „Kabel-Verbindung freigeben“ klicken."),
    el("h2", {}, "Meine PCs"),
    bridge?.pcs ? [JSON.parse(bridge.pcs()).map((p, i) => el("div", { class: "row pc" }, el("b", {}, document.createTextNode(p.name)), p.now ? el("span", {}, "Verbunden") : [button("Verbinden", () => bridge.usePc(i)),
        button("Umbenennen", () => { const n = prompt(tr("Wie soll dieser PC heißen?"), p.name)?.trim().slice(0, 30); if (n) { bridge.renamePc(i, n); drawSettings(true); } }), button("Vergessen", () => { if (confirm(tr(`„${p.name}“ von diesem Handy löschen?`))) { bridge.forgetPc(i); drawSettings(true); } }, "btn danger")])),
      button("+ Weiteren PC verbinden", () => bridge.addPc()), el("p", {}, "Die App findet von selbst den PC, der gerade läuft.")]
    : inApp ? [el("p", {}, "Mehrere PCs und das Kabel mit Entwicklermodus brauchen die neue App. Einfach über die alte installieren, es bleibt alles da."), link("https://s1xdeck.pages.dev/s1xdeck.apk", "Neue App laden", "btn main")]
    : [el("p", {}, "Mehrere PCs: Verbinde dich in Safari mit jedem PC einmal und leg ihn auf den Home-Bildschirm. Jeder PC bekommt sein eigenes Symbol mit seinem Namen."),
      el("p", {}, "Vollbild am iPhone: Teilen → „Zum Home-Bildschirm“. Damit das Display an bleibt: Einstellungen → Anzeige & Helligkeit → Automatische Sperre → Nie.")]];
}

// ---------- news ----------

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const put = {}; // the Android app has no storage and simply asks again after a restart
const postponed = key => { let at = put[key]; try { at ??= localStorage["later " + key]; } catch { } return at && (key === "driver" || Date.now() - at < 864e5); };
function postpone(key) { put[key] = Date.now(); try { localStorage["later " + key] = Date.now(); } catch { } }

/** One window for both: on the phone a new version (the PC has its own window for that), on the PC the driver for the temperature. */
function showNote() {
  const box = $("note"), { update: u, app, stats } = state, cold = stats.cpu != null && stats.cpuTemp == null && !app.driverProblem && (app.driverMissing || !app.admin);
  const note = u && (u.busy || !local && !postponed(u.version)) ? { key: u.version, title: `Neues Update: Version ${u.version}`, go: "Aktualisieren", what: { t: "update" }, busy: u.busy,
      text: u.busy ? "Wird geladen. s1xdeck startet danach von selbst neu …" : u.notes || "Dein PC lädt es herunter und startet s1xdeck neu. Deine Knöpfe bleiben." }
    : local && !only && cold && !postponed("driver") ? { key: "driver", title: "CPU-Temperatur anzeigen?", go: "Einschalten", what: { t: "admin" }, text: DRIVER } : null;
  if (!note) { if (box.open) box.close(); return; }
  $("notetitle").textContent = tr(note.title);
  $("notetext").textContent = tr(note.text);
  $("notego").textContent = tr(note.go);
  $("notego").onclick = () => { if (send(note.what) && note.key === "driver") { postpone("driver"); box.close(); } };
  $("notelater").onclick = box.oncancel = () => { postpone(note.key); box.close(); };
  $("notego").disabled = $("notelater").disabled = !!note.busy;
  if (!box.open && !$("ask").open && !$("language").open) box.showModal();
}

/** Asked once, if the installation did not already do it. */
function askLanguage() {
  const box = $("language");
  if (state.look.lang) { if (box.open) box.close(); return; }
  if (box.open || $("ask").open) return;
  $("languages").replaceChildren(...flags());
  box.showModal();
}
$("language").addEventListener("cancel", e => e.preventDefault());

// ---------- Claude ----------

let chat = "", chats = [], waiting = [], shownChat = ""; // waiting: sent from here, the PC has not confirmed it yet
function openClaude() {
  $("said").replaceChildren(el("p", {}, "Suche deine Claude-Chats …"));
  $("doing").textContent = "";
  shownChat = "";
  if (!send({ t: "chats" })) return;
  $("claude").showModal();
}
function closeClaude() { send({ t: "openchat", id: null }); $("claude").close(); }
$("claudeclose").onclick = closeClaude;
$("claude").addEventListener("cancel", e => { e.preventDefault(); closeClaude(); });
$("chats").onchange = e => { chat = e.target.value; shownChat = ""; send({ t: "openchat", id: chat }); };

const ago = date => { const m = (Date.now() - new Date(date)) / 6e4 | 0; return m < 1 ? "gerade eben" : m < 60 ? `vor ${m} Min.` : m < 1440 ? `vor ${m / 60 | 0} Std.` : `vor ${m / 1440 | 0} Tagen`; };
function drawChats(list) {
  chats = list;
  if (!list.length) return $("said").replaceChildren(el("p", {}, "Auf diesem PC gibt es noch keinen Chat mit Claude Code."));
  if (!list.some(c => c.id === chat)) chat = list[0].id;
  $("chats").replaceChildren(...list.map(c => el("option", { value: c.id }, document.createTextNode(`${c.title}  ·  ${c.folder.split(/[\\/]/).pop()}  ·  ${tr(ago(c.changed))}`))));
  $("chats").value = chat;
  send({ t: "openchat", id: chat });
}

// What the tools of Claude do, in plain words.
const DOING = { Bash: "führt einen Befehl aus", PowerShell: "führt einen Befehl aus", Read: "liest eine Datei", Write: "schreibt eine Datei", Edit: "ändert eine Datei", NotebookEdit: "ändert eine Datei", Glob: "sucht Dateien", Grep: "durchsucht Dateien",
  WebFetch: "öffnet eine Webseite", WebSearch: "sucht im Internet", Task: "startet einen Helfer", Agent: "startet einen Helfer", Skill: "benutzt einen Skill", TodoWrite: "schreibt die Aufgabenliste", TaskCreate: "schreibt die Aufgabenliste", TaskUpdate: "schreibt die Aufgabenliste" };
const doing = tool => DOING[tool] ?? (/browser|chrome|playwright/i.test(tool) ? "bedient einen Browser" : `benutzt ${tool.replace(/^mcp__/, "").replaceAll("__", " → ")}`);

function drawChat(m) {
  if (m.id !== chat || !$("claude").open) return;
  const box = $("said"), first = shownChat !== m.id, atEnd = first || box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  shownChat = m.id;
  const known = [...m.items.filter(i => i.who === "me"), ...m.sent].map(i => i.text.trim());
  waiting = waiting.filter(w => !known.includes(w));
  // One tick: arrived on the PC. Two blue ones: Claude has read it.
  const mine = (text, ticks, title) => el("div", { class: "bubble me" }, document.createTextNode(text), el("i", { class: "ticks" + (ticks > 1 ? " read" : ""), role: "img", "aria-label": title }, ["…", "✓", "✓✓"][ticks]));
  box.replaceChildren(...m.items.map(i => i.who === "me" ? mine(i.text, 2, "Gelesen")
      : i.who === "claude" ? el("div", { class: "bubble" }, document.createTextNode(i.text))
      : el("div", { class: "tool-line " + i.state }, el("b", {}, doing(i.tool)), " ", document.createTextNode(i.text), i.state === "failed" && el("em", {}, " (hat nicht geklappt)"))),
    ...m.sent.map(s => mine(s.text, 1, "Angekommen")), ...waiting.map(w => mine(w, 0, "Wird gesendet")));
  const now = m.items.findLast(i => i.who === "tool" && i.state === "running");
  $("doing").textContent = m.busy ? tr(now ? `Claude ${doing(now.tool)} …` : "Claude denkt nach …") : "";
  if (atEnd) box.scrollTop = 1e9;
}

function say(text, copy) {
  if (!chat || !send({ t: "say", id: chat, text, copy })) return false;
  waiting.push(text.trim());
  $("said").append(el("div", { class: "bubble me" }, document.createTextNode(text), el("i", { class: "ticks" }, "…")));
  $("said").scrollTop = 1e9;
  return true;
}
$("say").onsubmit = e => { e.preventDefault(); const box = $("say").firstChild; if (box.value.trim() && say(box.value)) box.value = ""; };
$("say").firstChild.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(pointer: fine)").matches) { e.preventDefault(); $("say").requestSubmit(); } };

let shown = "";
function showAsk() {
  const ask = !local && state.asks[0], box = $("ask");
  if (!ask) { shown = ""; if (box.open) box.close(); return; }
  $("askcount").textContent = state.asks.length > 1 ? tr(`1 von ${state.asks.length} Anfragen`) : "";
  if (ask.id === shown) return;
  shown = ask.id;
  const i = ask.input ?? {}, main = i.command ?? i.file_path ?? i.url ?? i.query;
  $("asktitle").textContent = tr(`Claude möchte ${ask.tool} benutzen`);
  $("asktext").textContent = i.description ?? "";
  const rest = Object.entries(i).filter(([k, v]) => v !== main && k !== "description");
  $("askinput").textContent = [main, ...rest.map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v, null, 2)}`)].filter(Boolean).join("\n\n");
  $("askinput").scrollTop = 0;
  $("askfolder").textContent = ask.folder ? tr(`Ordner: ${ask.folder}`) : "";
  // The question can pop up under a finger that is about to press something else.
  for (const b of [$("allow"), $("deny")]) { b.disabled = true; setTimeout(() => b.disabled = false, 700); }
  if (!box.open) box.showModal();
  navigator.vibrate?.([120, 80, 120]);
}
const answer = allow => send({ t: "claude", id: shown, allow });
$("allow").onclick = () => answer(true);
$("deny").onclick = () => answer(false);
$("later").onclick = () => answer(null);
$("ask").addEventListener("cancel", e => e.preventDefault());

// ---------- start ----------

setLanguage();

// Edge ignores the wanted size while another of its windows is open. Afterwards it remembers where the user puts this one.
if (only) try { if (!localStorage["placed " + only]) { localStorage["placed " + only] = 1; resizeTo(520, 820); } } catch { }

$("undo").onclick = undo;
addEventListener("keydown", e => { if (editing && e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === "z" && !e.target.matches?.("input, textarea")) { e.preventDefault(); undo(); } });
$("edit").onclick = () => { editing = !editing; selected = null; closePanel(); draw(); };
$("settings").onclick = () => { if (panel === "settings") { closePanel(); draw(); } else openPanel("settings"); };
addEventListener("keydown", e => { if (e.key === "Escape" && panel === "settings" && !only && !document.querySelector("dialog[open]")) { closePanel(); draw(); } });
$("pair").onsubmit = async e => {
  e.preventDefault();
  $("pairerror").textContent = "";
  const r = await fetch("/pair", { method: "POST", body: JSON.stringify({ code: e.target.code.value }) }).catch(() => null);
  if (r?.ok) return location.replace("/?t=" + (await r.json()).token);
  $("pairerror").textContent = tr(r ? "Der Code stimmt nicht oder ist abgelaufen. Zeig am PC einen neuen an." : "PC nicht erreichbar.");
};
if (token) connect();
else {
  $("pair").hidden = false;
  const scanned = new URLSearchParams(location.search).get("c"); // from the QR code
  if (scanned) { $("pair").code.value = scanned; $("pair").requestSubmit(); } else $("pair").code.focus();
}
setInterval(() => { update(); checkAlive(); measure(); }, 1000); // clock and live time
// iPhones report their final size late after start, turning and closing the keyboard, so measure at every occasion.
measure();
for (const e of ["resize", "orientationchange", "pageshow", "focusout"]) addEventListener(e, () => { measure(); setTimeout(measure, 350); });
visualViewport?.addEventListener("resize", measure);
visualViewport?.addEventListener("scroll", measure);
new ResizeObserver(layout).observe($("main"));
