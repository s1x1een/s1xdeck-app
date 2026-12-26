"use strict";
// Rules ("when a raid comes, play a sound"), reading aloud, warnings, and the ready-made runs for the start and the end of a stream.
let rules = [];
const RULES = { follow: "Neuer Follower (Twitch)", sub: "Neuer Sub (Twitch)", subgift: "Verschenkte Subs (Twitch)", bits: "Bits (Twitch)", raid: "Raid (Twitch)", chat: "Nachricht im Chat", live: "Du gehst live", offline: "Dein Stream endet", scene: "OBS-Szene wechselt", countdown: "Countdown ist bei null", game: "Ein Spiel startet", gift: "TikTok-Geschenk (nur per Test)" };
const FLOWS = () => [
  ["Start-Ablauf (Programme, Szene, Countdown, live)", "i:rocket", [{ type: "open", target: "" }, { type: "wait", mode: "obs", seconds: 0 }, { type: "scene", name: "" }, { type: "timer", mode: "on", minutes: 5 }, { type: "stream", mode: "on" }, { type: "record", mode: "on" }], true, "Start-Ablauf"],
  ["End-Ablauf (Szene, Raid, alles beenden)", "i:flag", [{ type: "scene", name: "" }, { type: "twitch", mode: "raid", name: "" }, { type: "wait", mode: "raid", seconds: 0 }, { type: "stream", mode: "off" }, { type: "record", mode: "off" }], true, "End-Ablauf"],
  ["Panik-Knopf (Mikro stumm, Kamera aus, Pause)", "i:shield-alert", [{ type: "panic", name: "" }], false, "Panik"],
];
const WAITS = [["", "So viele Sekunden"], ["obs", "Bis OBS bereit ist"], ["countdown", "Bis der Countdown bei null ist"], ["raid", "Bis der Raid los ist"]];

const waitFields = (a, change, again) => [field("Worauf warten", choose(a.mode ?? "", WAITS, again(v => a.mode = v))), !a.mode && field("Sekunden", input(a.seconds, change(v => a.seconds = +v), { type: "number", min: 0, max: 600, step: .1 }))];
const panicFields = (a, change) => [field("Szene für die Pause", choose(a.name, [["", "Szene nicht wechseln"], ...[...new Set([a.name, ...state.obs.scenes ?? []])].filter(Boolean).map(n => [n, own(n)])], change(v => a.name = v))), el("p", {}, "Ein Druck: alle Mikros stumm, Kamera im Stream und in Discord aus, Pause-Szene. Lange drücken stellt alles wieder her, wie es war.")];
const speakFields = (a, t, change, again) => [field("Was passiert", choose(a.mode, [["say", "Einen Text vorlesen"], ["stop", "Vorlesen stoppen"], ["chat", "Chat vorlesen an/aus"], ["events", "Follower, Subs und Bits vorlesen an/aus"]], again(v => a.mode = v))), a.mode === "say" && field(t.rule ? "Text. {name}, {amount} und {text} werden ersetzt" : "Text", input(a.text, change(v => a.text = v), { maxlength: 300 }))];

// ---------- warnings ----------

const WARN = { mic: ["i:mic-off", "Dein Mikro ist stumm, und du redest."], frames: ["i:wifi", "OBS verliert gerade Bilder. Dein Internet ist zu langsam für die eingestellte Bitrate."], stream: ["i:wifi", "Die Verbindung zum Stream ist abgebrochen. OBS verbindet sich neu."], obs: ["i:x", "OBS ist mitten im Stream weg. Schau am PC nach."] };
let warned = "", hushed = new Set();
/** What the PC noticed. It stays until it is over or until one taps it away. */
function showWarnings() {
  const all = state.warn ?? []; for (const k of hushed) if (!all.includes(k)) hushed.delete(k);
  const now = all.filter(k => WARN[k] && !hushed.has(k)), key = now.join() + lang, box = $("warn");
  if (key === warned) return;
  if (now.some(k => !warned.includes(k))) navigator.vibrate?.([200, 100, 200, 100, 200]);
  warned = key; box.hidden = !now.length;
  box.replaceChildren(...now.map(k => el("button", { onclick: () => { hushed.add(k); showWarnings(); } }, picture(WARN[k][0]), el("span", {}, WARN[k][1]), el("b", { "aria-label": "Schließen" }, "✕"))));
}

// ---------- settings ----------

function autoSettings() {
  const put = () => { document.activeElement.blur(); send({ t: "rules", list: rules.map(({ rule, ...r }) => r) }); drawSettings(true); }, again = f => v => { f(v); put(); }, change = again;
  const one = r => {
    r.rule = true; // the fields know that there is no button around them
    const amount = ["bits", "subgift", "raid", "gift"].includes(r.type), hint = { chat: "Nachricht fängt an mit", scene: "Name der Szene (leer: jede)", game: "Name vom Spiel (leer: jedes)", countdown: "Name vom Countdown-Overlay (leer: jeder)", gift: "Name vom Geschenk (leer: jedes)" }[r.type];
    return el("details", { class: "rule", open: r.id === openRule, ontoggle: e => { if (e.target.open) openRule = r.id; else if (openRule === r.id) openRule = ""; } }, el("summary", {}, picture(r.on ? "i:zap" : "i:moon"), el("span", {}, tr(RULES[r.type]) + (r.text ? `: ${r.text}` : amount && r.least > 1 ? ` ≥ ${r.least}` : "")), el("em", {}, r.actions.map(a => tr(ACTIONS[a.type]?.label || ACTIONS[a.type]?.name || a.type)).join(", "))),
      check("Eingeschaltet", r.on, again(v => r.on = v)), field("Wenn", choose(r.type, Object.entries(RULES), again(v => { r.type = v; r.text = ""; }))), hint && field(hint, r.type === "scene" ? choose(r.text, [["", "Jede"], ...[...new Set([r.text, ...state.obs.scenes ?? []])].filter(Boolean).map(n => [n, own(n)])], again(v => r.text = v)) : input(r.text, null, { maxlength: 200, placeholder: r.type === "chat" ? "!hupe" : "", onchange: e => again(v => r.text = v)(e.target.value) })),
      amount && field("Erst ab so vielen", input(r.least, null, { type: "number", min: 1, max: 1e6, onchange: e => again(v => r.least = Math.max(1, +v || 1))(e.target.value) })), field("Danach so viele Sekunden Pause", input(r.pause, null, { type: "number", min: 0, max: 3600, onchange: e => again(v => r.pause = Math.max(0, +v || 0))(e.target.value) })),
      r.type === "gift" && el("p", { class: "hint" }, "TikTok gibt Geschenke an kein fremdes Programm heraus. Diese Regel läuft deshalb nur über „Testen“."), r.type === "chat" && el("p", {}, "Das kann jeder Zuschauer auslösen. Live gehen, Live beenden und Raid sind hier gesperrt."),
      el("h2", {}, "Dann"), actionList(r.actions, r, f => v => { f(v); clearTimeout(ruleTimer); ruleTimer = setTimeout(() => send({ t: "rules", list: rules.map(({ rule, ...r }) => r) }), 600); }, again),
      el("div", { class: "row" }, button("Testen", () => send({ t: "rules", test: r.id }), "main"), button("Regel löschen", () => { rules = rules.filter(o => o !== r); put(); }, "btn danger")));
  };
  return [el("p", {}, "Wenn etwas passiert, macht s1xdeck etwas: Sound abspielen, Szene wechseln, Text vorlesen, was jeder Knopf auch kann."), rules.map(one), button("+ Neue Regel", () => { const id = newId(); openRule = id; rules.push({ id, on: true, type: "follow", least: 1, text: "", pause: 3, actions: [{ type: "sound", ...ACTIONS.sound.make }] }); put(); }),
    el("h2", {}, "Warnungen am Handy"), check("Warnen, wenn etwas schiefgeht, während du live bist", state.warnOn, on => send({ t: "warn", on })), el("p", {}, "Du redest mit stummem Mikro, OBS verliert Bilder, die Verbindung bricht ab oder OBS ist weg. Das Deck muss dafür offen sein. s1xdeck misst nur, wie laut es am Mikro ist, und nimmt nichts auf.")];
}
let openRule = "", ruleTimer;

function speakSettings(s) {
  const set = change => { document.activeElement.blur(); send({ t: "speak", ...change }); }, slide = (name, key, min, max, step) => field(name, input(s[key], null, { type: "range", min, max, step, onchange: e => set({ [key]: +e.target.value }) }));
  return [el("p", {}, "Eine Windows-Stimme liest vor, auf dem Gerät für „Eigene Sounds“. Nichts davon verlässt deinen PC."), check("Chat vorlesen", s.chat, chat => set({ chat })), !state.chat.on && s.chat && el("p", { class: "hint" }, "Dafür muss der Live-Chat an sein: Einstellungen → Live-Chat."), check("Follower, Subs, Bits und Raids vorlesen", s.events, events => set({ events })), check("Den Namen dazu sagen", s.names, names => set({ names })),
    field("Stimme", choose(s.voice, [["", "Windows-Standard"], ...s.voices.map(v => [v.id, own(v.name)])], voice => set({ voice }))), slide("Tempo", "rate", .5, 3, .1), slide("Lautstärke", "volume", 0, 1, .05), field("Höchstens so viele Zeichen", input(s.most, null, { type: "number", min: 10, max: 500, onchange: e => set({ most: +e.target.value || 150 }) })),
    field("Wortfilter: Nachrichten mit diesen Wörtern werden nicht vorgelesen, mit Komma getrennt", el("textarea", { rows: 3, maxlength: 4000, spellcheck: "false", onchange: e => set({ words: e.target.value }) }, s.words)), el("p", {}, "Der Filter erkennt auch Schreibweisen wie „W0rt“ oder „W.o.r.t“. Links, Emojis und Befehle mit ! liest er nie vor."),
    el("div", { class: "row" }, button("Probe hören", () => set({ say: tr("Hallo, so klingt deine Stimme.") }), "main"), button("Stopp", () => set({ stop: true }))), el("p", {}, "Knöpfe dafür: „Bearbeiten“, freies Feld, „Abläufe, Panik, Vorlesen“.")];
}
