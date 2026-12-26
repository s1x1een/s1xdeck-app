"use strict";
// The settings of the overlays for the stream, and the buttons that move them. The overlays themselves are in stage.js.
let stage = { list: [], kinds: {} }, stageOpen = "", stageShown = null, stageDrawn = "";
const STAGE_KINDS = {
  alerts: ["i:bell", "Follow, Sub, Bits, Raid und Geschenke mit Bild, Sound und Text, einer nach dem anderen"], goal: ["i:trophy", "Balken oder Ring für Follower, Subs, Likes oder dein eigenes Ziel"], countdown: ["i:timer", "„Stream startet gleich“ oder „Bin gleich wieder da“, wechselt danach auf Wunsch die Szene"],
  counter: ["i:layers", "Tode, Siege, Niederlagen, Winstreak: per Knopf plus, minus, auf null"], last: ["i:users", "Letzter Follower, letzter Sub und das größte Geschenk"], wheel: ["i:rotate-cw", "Mit deinen eigenen Feldern, dreht sich per Knopf"],
  frame: ["i:webcam", "Rahmen um deine Kamera, in sechs Stilen"], social: ["i:smartphone", "Zeigt deine Kanäle abwechselnd"], poll: ["i:sliders-horizontal", "Zuschauer stimmen im Chat ab, das Ergebnis läuft live mit"],
};
const STAGE_EVENTS = { follow: "Follow", sub: "Sub", subgift: "Verschenkte Subs", bits: "Bits", raid: "Raid", gift: "TikTok-Geschenk" };
const stageOf = id => stage.list.find(o => o.id === id), stageNamed = kind => stage.list.filter(o => !kind || o.look.kind === kind);

/** The addresses of an overlay for programs other than OBS. path: "/song" and so on, w and h: how big its page should be.
    TikTok LIVE Studio wants a dot in the address. What stands behind the # never leaves the program, it only makes that check happy. */
function addresses(path, w, h) {
  const tell = `In LIVE Studio: Quelle hinzufügen → Link, einfügen, eigene Auflösung ${w} × ${h}. Dort nichts zu sehen? Nimm die Ersatz-Adresse.`;
  return el("details", { class: "addresses" }, el("summary", {}, "TikTok LIVE Studio und andere Programme"),
    el("p", {}, `${tr("Größe der Quelle")}: ${w} × ${h}`), el("div", { class: "row" }, button("Adresse für TikTok LIVE Studio", () => copy(`http://127.0.0.1:7619${path}#tiktok.studio`, tell), "main"), button("Adresse für OBS und andere", () => copy(`http://127.0.0.1:7619${path}`, "Adresse kopiert. In OBS: Quellen → + → Browser → bei URL einfügen."))),
    el("p", {}, "Beide Adressen gehen nur auf diesem PC. Starte s1xdeck vor LIVE Studio."),
    el("p", {}, "Nimmt dein LIVE Studio sie nicht, weil es https verlangt: Diese führt über s1xdeck.pages.dev zu deinem PC zurück. Die Webseite sieht dabei nichts von deinem Overlay."), button("Ersatz-Adresse mit https", () => copy(`https://s1xdeck.pages.dev/live?o=${encodeURIComponent(path)}`, tell)));
}

/** News from the PC. Numbers move in the preview, only new settings draw it again. */
function stageNews(m) {
  stage = m;
  const o = stageOf(stageOpen), looks = JSON.stringify(stage.list.map(o => o.look));
  if (panel === "settings" && section === "stage") if (looks !== stageDrawn) { if (!document.activeElement?.closest("#panel select, #panel input")) drawSettings(true); } else if (o && stageShown?.id === o.id) stageShown.card.data(o.data);
  stageDrawn = looks;
  update();
}

function stageSettings() {
  stageShown?.card.stop(); stageShown = null;
  const o = stageOf(stageOpen), tell = (what, more) => send({ t: "stage", do: what, ...more });
  if (o) return stageDetail(o, tell);
  return [el("p", {}, "Jedes Overlay hat eine eigene Adresse für OBS. Sie geht nur auf diesem PC und enthält keine Zugangsdaten."),
    stage.list.length > 0 && el("div", { class: "stagelist" }, stage.list.map(o => el("button", { class: "btn", onclick: () => { stageOpen = o.id; drawSettings(true); $("scroll").scrollTop = 0; } }, picture(STAGE_KINDS[o.look.kind][0]), el("b", {}, own(o.look.name)), el("span", {}, stage.kinds[o.look.kind])))),
    el("h2", {}, "Neues Overlay"), el("div", { class: "stagelist new" }, Object.entries(STAGE_KINDS).map(([kind, [icon, text]]) => el("button", { class: "btn", onclick: () => tell("add", { kind }) }, picture(icon), el("b", {}, document.createTextNode(stage.kinds[kind] ?? kind)), el("span", {}, text)))),
    el("h2", {}, "Woher die Ereignisse kommen"), el("p", {}, "Follower, Subs, Bits und Raids kommen von Twitch, sobald du es unter Einstellungen → Twitch verbindest. TikTok gibt Geschenke, Likes und Follower an kein fremdes Programm heraus, YouTube seine Likes nur mit eigenem Schlüssel. Solche Ziele zählst du deshalb per Knopf.")];
}

function stagePreview(o) {
  const [w, h] = stageSize(o.look.kind, o.look), card = stageCard(o.look.kind, o.look, o.data ?? {}, { accent: state.look.accent, winter: state.look.winter, preview: true, media: name => `/media/${encodeURIComponent(name)}?t=${token}` });
  const inner = el("div", { class: "stageinner", style: `width:${w}px;height:${h}px` }, card), box = el("div", { class: "preview stagebox", style: `aspect-ratio:${w}/${h}` }, inner);
  new ResizeObserver(() => { inner.style.transform = `scale(${box.clientWidth / w})`; }).observe(box);
  stageShown = { id: o.id, card };
  if (o.look.kind === "alerts") card.event({ type: stageShown.type = stageEvent, name: "Lena", amount: 25, item: tr("Rose"), text: tr("Das ist nur ein Test.") });
  return box;
}
let stageEvent = "follow"; // whose words are being changed

function stageDetail(o, tell) {
  const l = o.look, set = change => { document.activeElement.blur(); Object.assign(l, change); stageDrawn = JSON.stringify(stage.list.map(o => o.look)); tell("set", { id: o.id, look: change }); drawSettings(true); };
  const text = (name, key, most = 80) => field(name, input(l[key], null, { maxlength: most, onchange: e => set({ [key]: e.target.value }) })), slide = (name, key, min, max) => field(name, input(l[key], null, { type: "range", min, max, onchange: e => set({ [key]: +e.target.value }) }));
  const number = (name, key, min, max, step = 1) => field(name, input(l[key], null, { type: "number", inputmode: "decimal", min, max, step, onchange: e => e.target.value && set({ [key]: Math.min(max, Math.max(min, +e.target.value)) }) })), pick = (name, key, list) => field(name, choose(l[key], list, v => set({ [key]: v }))), yes = (name, key) => check(name, l[key], on => set({ [key]: on }));
  /** A list the user fills: columns make the inputs of one row. */
  const rows = (name, empty, most, ...columns) => el("section", {}, el("h2", {}, name), el("div", { class: "stagerows" }, l.rows.map((r, i) => el("div", { class: "row" }, columns.map(c => c(r, change => set({ rows: l.rows.map((o, k) => k === i ? { ...o, ...change } : o) }))),
    el("button", { class: "btn", "aria-label": "Nach oben", disabled: !i, onclick: () => set({ rows: l.rows.map((o, k) => k === i - 1 ? r : k === i ? l.rows[i - 1] : o) }) }, "↑"), el("button", { class: "btn danger", "aria-label": "Zeile löschen", onclick: () => set({ rows: l.rows.filter(o => o !== r) }) }, "✕")))),
    l.rows.length < most && button("+ Zeile", () => set({ rows: [...l.rows, { ...empty }] })));
  const word = (key, hint, most) => (r, put) => input(r[key], null, { maxlength: most, "aria-label": hint, placeholder: hint, onchange: e => put({ [key]: e.target.value }) }), act = (mode, row) => tell("do", { id: o.id, mode, row });
  const scenes = [["", "Nichts wechseln"], ...(state.obs.scenes ?? []).map(s => [s, own(s)]), ...(l.scene && !(state.obs.scenes ?? []).includes(l.scene) ? [[l.scene, own(l.scene)]] : [])];
  const special = {
    alerts() {
      const a = l.types.find(a => a.type === stageEvent), put = change => set({ types: l.types.map(o => o === a ? { ...o, ...change } : o) }), builtin = [["", "Kein Sound"], ["s:bell", "Glocke"], ["s:coins", "Münzen"], ["s:horn", "Fanfare"], ["s:magic", "Zauber"], ["s:drop", "Tropfen"]];
      return [el("div", { class: "seg wrap" }, Object.entries(STAGE_EVENTS).map(([type, name]) => el("button", { "aria-pressed": String(type === stageEvent), onclick: () => { stageEvent = type; drawSettings(true); } }, name))),
        stageEvent === "gift" && el("p", { class: "hint" }, "TikTok bietet dafür nichts Offizielles an. Dieser Alert kommt deshalb nur mit „Testen“ oder per Knopf, nicht von selbst."),
        check("Diesen Alert zeigen", a.on, on => put({ on })), field("Text. {name}, {amount} und {item} werden ersetzt", input(a.text, null, { maxlength: 120, onchange: e => put({ text: e.target.value }) })),
        ["bits", "subgift", "raid", "gift"].includes(a.type) && field("Erst ab so vielen", input(a.least, null, { type: "number", min: 1, max: 1e6, onchange: e => put({ least: +e.target.value || 1 }) })),
        el("div", { class: "row" }, a.image && el("img", { class: "stagepic", src: `/media/${encodeURIComponent(a.image)}?t=${token}`, alt: "" }), upload(a.image ? "Anderes Bild oder GIF" : "Eigenes Bild oder GIF", "image/*", ([image]) => put({ image })), a.image && button("Bild weg", () => put({ image: "" }))),
        el("div", { class: "row" }, field("Sound", choose(a.sound, [...builtin, ...(a.sound && !a.sound.startsWith("s:") ? [[a.sound, "Eigener Sound"]] : [])], sound => put({ sound }))), button("Anhören", () => stageSound(a.sound, l.volume / 100, name => `/media/${encodeURIComponent(name)}?t=${token}`)), upload("Eigener Sound", "audio/*", ([sound]) => put({ sound }))),
        slide("Lautstärke", "volume", 0, 100), number("Wie viele Sekunden", "seconds", 2, 30)];
    },
    goal: () => [text("Überschrift", "title", 60), pick("Zählt", "what", [["follower", "Follower auf Twitch"], ["subs", "Subs auf Twitch"], ["likes", "Likes, per Knopf"], ["own", "Eigenes Ziel, per Knopf"]]), number("Ziel", "goal", 1, 1e9),
      ["own", "likes"].includes(l.what) ? field("Jetzt", input(o.data.now, null, { type: "number", min: 0, max: 1e9, onchange: e => tell("value", { id: o.id, value: +e.target.value || 0 }) })) : o.data.now == null && el("p", { class: "hint" }, "Zählt, sobald Twitch verbunden ist."),
      pick("Form", "style", [["bar", "Balken"], ["ring", "Ring"]]), yes("Zahlen statt Prozent", "count")],
    countdown: () => [el("div", { class: "row" }, button("Starten", () => act("on"), "main"), button("Stoppen", () => act("off"))), text("Text", "text"), text("Text bei null", "end"), number("Minuten", "minutes", .1, 1440, .5), pick("Danach in OBS zu dieser Szene", "scene", scenes), yes("Unsichtbar, solange er nicht läuft", "idle")],
    counter: () => [rows("Zeilen", { label: tr("Zähler"), rule: "plain" }, 6, word("label", "Name", 30), (r, put) => choose(r.rule, [["plain", "Einfach zählen"], ["win", "Sieg"], ["loss", "Niederlage"], ["streak", "Winstreak, von selbst"]], rule => put({ rule }))),
      el("div", { class: "stagerows" }, l.rows.map((r, i) => el("div", { class: "row" }, el("span", {}, own(`${r.label}: ${o.data.values?.[i] ?? 0}`)), button("−", () => act("minus", i)), button("+", () => act("plus", i)), button("Auf null", () => act("reset", i)))))],
    last: () => [yes("Letzter Follower", "follower"), yes("Letzter Sub", "sub"), yes("Größtes Geschenk (Bits)", "gift"), pick("Anordnung", "style", [["rows", "Untereinander"], ["line", "Nebeneinander"], ["turn", "Abwechselnd"]]), l.style === "turn" && number("Sekunden je Zeile", "seconds", 3, 60), button("Alles leeren", () => tell("forget"))],
    wheel: () => [button("Drehen", () => act("spin"), "main"), rows("Felder", { text: "?", color: "" }, 24, word("text", "Text", 30), (r, put) => input(r.color || state.look.accent || "#c4122b", null, { type: "color", "aria-label": "Farbe vom Feld", onchange: e => put({ color: e.target.value }) })), number("Sekunden", "seconds", 2, 20), yes("Nur zeigen, wenn es sich dreht", "hide")],
    frame: () => [pick("Stil", "style", [["neon", "Neon"], ["glass", "Glas"], ["double", "Doppelt"], ["corners", "Nur Ecken"], ["gradient", "Farbverlauf"], ["winter", "Winter"]]), slide("Breite", "width", 2, 40), text("Name auf dem Rahmen", "text", 40), ["neon", "gradient"].includes(l.style) && yes("Leichte Bewegung", "move"), el("p", {}, "Leg ihn in OBS über deine Kamera und zieh ihn auf ihre Größe. Halte dabei Umschalt gedrückt, dann passt er sich jeder Form an.")],
    social: () => [rows("Kanäle", { site: "tiktok", text: "" }, 8, (r, put) => choose(r.site, Object.entries(STAGE_SITES).map(([k, [name]]) => [k, document.createTextNode(name)]), site => put({ site })), word("text", "@name", 60)), number("Sekunden je Kanal", "seconds", 3, 60)],
    poll: () => [pick("Woher", "source", [["chat", "Zuschauer schreiben die Zahl in den Chat"], ["twitch", "Zeigt die Umfrage, die auf Twitch läuft"]]), l.source === "chat" && [!state.chat.on && el("p", { class: "hint" }, "Dafür muss der Live-Chat an sein: Einstellungen → Live-Chat."), el("div", { class: "row" }, button(o.data.on ? "Beenden" : "Starten", () => act("toggle"), "main")), text("Frage", "question", 100), rows("Antworten", { text: "" }, 6, word("text", "Antwort", 40)), number("Sekunden", "seconds", 15, 1800)], yes("Unsichtbar, solange keine läuft", "idle")],
  }[l.kind]();
  return [el("button", { class: "btn", onclick: () => { stageOpen = ""; drawSettings(true); $("scroll").scrollTop = 0; } }, "← Alle Stream-Overlays"), stagePreview(o),
    el("div", { class: "row" }, state.obs.connected ? button("In OBS einfügen", () => { if (tell("obs", { id: o.id })) toast("Liegt jetzt in deiner aktuellen OBS-Szene. Dort kannst du es verschieben und größer ziehen."); }, "main") : el("p", { class: "hint" }, "Starte OBS, dann kannst du es hier einfügen."),
      button("Testen", () => { tell("test", { id: o.id, type: stageEvent }); if (l.kind !== "wheel" && l.kind !== "countdown" && l.kind !== "poll") l.kind === "alerts" ? stageShown.card.event({ type: stageEvent, name: "Lena", amount: 25, item: tr("Rose"), text: tr("Das ist nur ein Test.") }) : stageShown.card.test(); }), button("Adresse kopieren", () => copy(o.url, "Adresse kopiert. In OBS: Quellen → + → Browser → bei URL einfügen."))),
    addresses(new URL(o.url).pathname, ...stageSize(l.kind, l)),
    el("section", {}, special),
    el("section", {}, el("h2", {}, "Aussehen"), text("Name (nur für dich)", "name", 40), field("Schrift", choose(l.font, FONTS, v => set({ font: v }))), slide("Größe", "size", 10, 160),
      !["frame", "wheel"].includes(l.kind) && [pick("Hintergrund", "back", [["none", "Durchsichtig"], ["dark", "Dunkles Feld"], ["light", "Helles Feld"], ["glass", "Glas"], ["color", "Farbiges Feld"]]), pick("Ausrichtung", "align", [["left", "Links"], ["center", "Mitte"], ["right", "Rechts"]])],
      slide("Runde Ecken", "round", 0, 60), pick("Animation", "anim", [["pop", "Aufpoppen"], ["slide", "Hereinschieben"], ["fade", "Einblenden"], ["bounce", "Hüpfen"], ["flip", "Umklappen"], ["none", "Keine"]]),
      swatches("Farbe", ACCENTS, l.accent, state.look.accent || "#c4122b", accent => set({ accent })), swatches("Textfarbe", INKS, l.color, EITHER, color => set({ color }))),
    button("Overlay löschen", () => { if (!confirm(tr(`Stream-Overlay „${l.name}“ löschen?`))) return; tell("delete", { id: o.id }); stageOpen = ""; drawSettings(true); }, "btn danger")];
}

// ---------- buttons ----------

/** What a button can do with this overlay, as [mode, words]. */
const stageModes = kind => ({ countdown: [["toggle", "Starten, noch einmal drücken stoppt"], ["on", "Immer neu starten"], ["more", "Zeit dazugeben"], ["off", "Stoppen"]], counter: [["plus", "Plus 1"], ["minus", "Minus 1"], ["reset", "Auf null"], ["resetall", "Alle auf null"]], goal: [["plus", "Plus"], ["minus", "Minus"], ["reset", "Auf null"]],
  wheel: [["spin", "Drehen"]], alerts: Object.entries(STAGE_EVENTS), poll: [["toggle", "Starten, noch einmal drücken beendet"], ["on", "Immer neu starten"], ["off", "Beenden"]] })[kind] ?? [["test", "Einmal zeigen"]];

function stageFields(a, change, again) {
  const o = stageOf(a.name), kind = o?.look.kind;
  if (!stage.list.length) return el("p", { class: "hint" }, "Es gibt noch kein Stream-Overlay. Leg zuerst eins an: Einstellungen → Stream-Overlays.");
  return [field("Overlay", choose(a.name, [["", "Bitte wählen"], ...stage.list.map(o => [o.id, own(o.look.name)])], again(v => { a.name = v; a.mode = stageModes(stageOf(v)?.look.kind)[0][0]; a.row = stageOf(v)?.look.kind === "goal" ? 1 : 0; }))),
    o && field("Was passiert", choose(a.mode, stageModes(kind), again(v => a.mode = v))),
    kind === "counter" && a.mode !== "resetall" && field("Zeile", choose(String(a.row ?? 0), o.look.rows.map((r, i) => [String(i), own(r.label)]), change(v => a.row = +v))),
    kind === "goal" && a.mode !== "reset" && field("Wie viel", input(a.row ?? 1, change(v => a.row = +v || 1), { type: "number", min: 1, max: 1e6 }))];
}

/** Whether it runs, and what stands on the button. */
function stageLamp(a) {
  const o = stageOf(a.name), kind = o?.look.kind;
  return [!!o, kind === "countdown" ? o.data.left > 0 : kind === "poll" ? !!o.data.on : undefined, kind === "counter" ? String(o.data.values?.[a.row ?? 0] ?? 0) : kind === "goal" ? String(o.data.now ?? "–") : kind === "wheel" ? o.data.result ?? "" : null];
}

/** One button for everything the overlays can do, ready to choose. */
const stageReady = () => stage.list.flatMap(({ id, look: l }) => {
  const make = (label, icon, mode, row = 0) => [label, icon, [{ type: "stage", name: id, mode, row }]];
  return { countdown: [make(l.name, "i:timer", "toggle")], counter: l.rows?.flatMap((r, i) => r.rule === "streak" ? [make(`${r.label} 0`, "i:rotate-cw", "reset", i)] : [make(`${r.label} +1`, "", "plus", i), make(`${r.label} −1`, "", "minus", i)]), goal: ["own", "likes"].includes(l.what) ? [make(`${l.title} +1`, "i:trophy", "plus", 1), make(`${l.title} −1`, "i:trophy", "minus", 1)] : [], wheel: [make(l.name, "i:rotate-cw", "spin")], poll: l.source === "chat" ? [make(l.name, "i:sliders-horizontal", "toggle")] : [] }[l.kind] ?? [];
});
