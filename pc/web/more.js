"use strict";
// The big symbol library, undo, folders, buttons with two states, double tap and long press, watches, knobs and ready-made pages.

// ---------- symbols ----------

let iconsLoading;
const loadIcons = () => iconsLoading ??= new Promise((done, fail) => document.head.append(Object.assign(document.createElement("script"), { src: "/iconset.js", onload: done, onerror: () => { iconsLoading = null; fail(); } })));
/** The drawing of a symbol. One from the big library comes a moment later, when that has been loaded. */
function drawing(name) {
  if (ICONS[name]) return ICONS[name][1];
  if (typeof ICONSET !== "undefined") return ICONSET.get(name)?.[1] ?? "";
  if (/^[a-z0-9-]{1,40}$/.test(name)) loadIcons().then(() => { for (const e of document.querySelectorAll(`[data-late="${name}"] svg`)) e.innerHTML = drawing(name); }, () => { });
  return "";
}
// The library speaks English. Whoever looks for "herz" finds "heart".
const WORDS = Object.fromEntries(`herz:heart|stern:star|mikro:mic|mikrofon:mic|kamera:camera,video,webcam|musik:music|lied:music|ton:volume,audio|laut:volume|leise:volume|kopfhörer:headphone|lautsprecher:speaker|spiel:game,gamepad,play|spielen:game,gamepad,play|controller:gamepad|würfel:dice|pokal:trophy|krone:crown|feuer:flame|flamme:flame|blitz:zap,lightning|sonne:sun|mond:moon|wolke:cloud|regen:rain|schnee:snow|baum:tree|blume:flower|tier:paw,cat,dog|katze:cat|hund:dog|vogel:bird|fisch:fish|haus:house,home|auto:car|fahrrad:bike|flugzeug:plane|rakete:rocket|zug:train|schiff:ship|uhr:clock,watch|zeit:clock,timer|wecker:alarm|kalender:calendar|ordner:folder|datei:file|bild:image,picture|foto:camera,image|film:film,movie|drucker:printer|computer:computer,monitor,laptop|bildschirm:monitor,screen|handy:phone,smartphone|telefon:phone|tastatur:keyboard|maus:mouse|internet:globe,wifi|wlan:wifi|netz:network,wifi|strom:plug,power|akku:battery|batterie:battery|lampe:lamp,lightbulb|licht:light,sun|schloss:lock|schlüssel:key|schild:shield|schwert:sword|waffe:sword|ziel:target,goal|karte:map,card|pfeil:arrow|hoch:up|runter:down|links:left|rechts:right|oben:up,top|unten:down,bottom|zurück:back,undo|weiter:next,forward,skip|vor:forward|stopp:stop,square|pause:pause|aufnahme:record|senden:send|teilen:share|laden:download,upload|speichern:save|löschen:trash,delete|papierkorb:trash|bearbeiten:pencil,edit|stift:pencil,pen|farbe:palette,paint|pinsel:brush|schere:scissors|suche:search|lupe:search,zoom|einstellung:settings|einstellungen:settings,sliders|zahnrad:cog,settings|werkzeug:wrench,tool|hammer:hammer|liste:list|tabelle:table|diagramm:chart|geld:money,banknote,coins|münze:coin|einkauf:shopping|warenkorb:cart|geschenk:gift|party:party|kuchen:cake|kaffee:coffee|essen:food,utensils|pizza:pizza|bier:beer|wasser:water,droplet|flasche:bottle|gesicht:face,smile|lachen:laugh,smile|traurig:frown,sad|wütend:angry|daumen:thumbs|hand:hand|finger:hand,pointer|auge:eye|ohr:ear|gehirn:brain|mensch:user,person|person:user,person|leute:users,people|gruppe:users,group|freund:users,friend|nachricht:message,mail|chat:message|brief:mail|glocke:bell|megafon:megaphone|fahne:flag|flagge:flag|notiz:note,notebook|buch:book|schule:school,graduation|arbeit:briefcase,work|gebäude:building|fabrik:factory|laden:store|kran:construction|warnung:warning,alert|gefahr:danger,alert,skull|totenkopf:skull|tod:skull|tot:skull|geist:ghost|roboter:bot,robot|käfer:bug|fehler:bug,error|haken:check|kreuz:cross,x|plus:plus|minus:minus|frage:question|info:info|link:link|anker:anchor|diamant:gem,diamond|edelstein:gem|magie:wand,sparkles|zauber:wand,sparkles|glitzer:sparkles|sport:dumbbell,ball|ball:ball,volleyball|fußball:ball|laufen:run,footprints|zelt:tent|berg:mountain|insel:palm,island|strand:palm,umbrella|regenschirm:umbrella|temperatur:thermometer|eis:ice,snow|weihnachten:christmas,tree,gift,snow|kerze:candle|brille:glasses|hut:hat|kleidung:shirt|schuh:shoe,footprints|bett:bed|tür:door|fenster:window|küche:kitchen,cooking|müll:trash|recycling:recycle|medizin:medical,pill|arzt:stethoscope,medical|baby:baby|drehen:rotate,refresh|neu:refresh,plus|vollbild:maximize,fullscreen|klein:minimize,small|groß:maximize,large|sperren:lock|aus:power,off|an:power,on|live:radio,live|umfrage:vote,poll|geschwindigkeit:gauge,speed|prozessor:cpu|speicher:memory,save,database|kabel:cable,usb|kreis:circle|viereck:square|dreieck:triangle`.split("|").map(p => { const [de, en] = p.split(":"); return [de, en.split(",")]; }));
/** Names of the symbols that fit all the words, the best first. */
function findIcons(text) {
  const words = text.toLowerCase().split(/[\s,-]+/).filter(Boolean).map(w => [w, ...Object.entries(WORDS).filter(([de]) => de === w || w.length > 2 && (de.startsWith(w) || w.startsWith(de) && de.length > 3)).flatMap(([, en]) => en)]), found = new Map();
  if (!words.length) return [];
  for (const [name, [title]] of [...Object.entries(ICONS), ...(typeof ICONSET === "undefined" ? [] : ICONSET)]) {
    const all = `${name.replaceAll("-", " ")},${title},${tr(title)}`.toLowerCase().split(/[ ,]+/);
    // A whole word counts more than its beginning, the name more than the words around it.
    const points = words.map(terms => Math.max(...terms.map(t => { const i = all.indexOf(t); return i >= 0 ? 60 - Math.min(i, 30) : all.some(w => w.startsWith(t)) ? 10 : 0; })));
    if (points.every(Boolean)) found.set(name, Math.max(found.get(name) ?? 0, points.reduce((a, b) => a + b)));
  }
  return [...found].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}
let iconSearch = "";
/** o: the button, or its second state. */
function glyphPicker(o, again) {
  const grid = el("div", { class: "glyphs" }), note = el("p", { class: "hint", hidden: true }), one = k => el("button", { "aria-label": ICONS[k]?.[0] ?? k, title: ICONS[k]?.[0] ?? k, "aria-pressed": String(o.icon === "i:" + k), onclick: again(() => { o.icon = o.icon === "i:" + k ? "" : "i:" + k; delete o.image; }) }, picture("i:" + k));
  const fill = async () => {
    if (!iconSearch.trim()) { note.hidden = true; return grid.replaceChildren(...Object.keys(ICONS).map(one)); }
    try { await loadIcons(); } catch { return toast("Die Symbole laden gerade nicht."); }
    const all = findIcons(iconSearch); grid.replaceChildren(...all.slice(0, 120).map(one));
    note.hidden = all.length > 0; note.textContent = tr("Dazu gibt es kein Symbol. Versuch ein anderes Wort oder nimm ein eigenes Bild.");
  };
  let timer; fill();
  return el("details", { open: !!iconSearch }, el("summary", {}, "Symbol wählen (über 2000, mit Suche)"), input(iconSearch, v => { iconSearch = v; clearTimeout(timer); timer = setTimeout(fill, 200); }, { type: "search", placeholder: "Suchen: Herz, Pokal, Rakete …", autocomplete: "off", spellcheck: "false", "aria-label": "Symbol suchen" }), note, grid);
}

// ---------- undo ----------

const past = []; let kept0 = ""; // kept0: how the pages were at the last save
/** now: what goes to the PC. What was there before can be brought back while one edits. */
function remember(now) {
  if (kept0 && kept0 !== now && editing) { past.push(kept0); if (past.length > 30) past.shift(); }
  kept0 = now; showUndo();
}
function forget() { past.length = 0; kept0 = JSON.stringify(pages); showUndo(); }
const showUndo = () => { $("undo").hidden = !editing || !past.length; };
function undo() {
  if (unsent) savePages(); // the last change may still wait to be sent
  const before = past.pop();
  if (!before) return;
  const here = page().id;
  kept0 = before; pages = JSON.parse(before); selected = null;
  current = Math.max(0, pages.findIndex(p => p.id === here)); closePanel(); savePages(); draw(); toast("Rückgängig gemacht.");
}

// ---------- folders ----------

/** The page a folder lies in, or nothing. */
const parentOf = p => p?.in ? pages.find(q => q.id === p.in && q !== p && mine(q)) : undefined;
function rootOf(p) { for (let n = 0, up; n < 20 && (up = parentOf(p)); n++) p = up; return p; }
const folderOf = t => pages.find(p => p.in && t.actions.some(a => a.type === "page" && a.page === p.id));
function addFolder(at) {
  const p = page(), id = newId(), name = tr("Neuer Ordner"); pages.push({ id, name, board, cols: p.cols, game: "", in: p.id, tiles: [] });
  const t = newTile({ ...at, w: fits(p, { ...at, w: 2, h: 1 }) ? 2 : 1, label: name, icon: "i:folder", actions: [{ type: "page", page: id }] }); p.tiles.push(t); save(); select(t);
}
/** This folder and all that lie in it. */
const within = p => [p, ...pages.filter(q => q.in === p.id && q !== p).flatMap(q => q.in === q.id ? [] : within(q))];
/** Asks before a button that is the only way into a folder goes. False: leave it. */
function dropFolder(t) {
  const f = folderOf(t);
  if (!f || pages.some(p => p.tiles.some(o => o !== t && o.actions.some(a => a.type === "page" && a.page === f.id)))) return confirm(tr("Diesen Knopf löschen?"));
  const all = within(f), n = all.reduce((sum, p) => sum + p.tiles.length, 0);
  if (!confirm(tr(`Den Ordner „${f.name}“ mit ${n} Knöpfen löschen?`))) return false;
  const here = page(); pages = pages.filter(p => !all.includes(p)); current = pages.indexOf(here); return true;
}
function moveTile(t, id) {
  const to = pages.find(p => p.id === id), from = page(); if (!to) return;
  from.tiles = from.tiles.filter(o => o !== t); const f = folderOf(t); if (f && f.in === from.id && !within(f).includes(to)) f.in = to.id;
  place(to, t); selected = null; save(); closePanel(); draw(); toast("Verschoben.");
}

// ---------- two states, double tap, long press ----------

/** Whether a button with two states is on: what its action says, or else what the last press made of it. */
function isOn(t) { const a = t.actions.find(a => LAMPS[a.type]), on = a && state && look(a, t)[1]; return typeof on === "boolean" ? on : !!state?.switched?.includes(t.id); }
/** How it looks now. */
const faceOf = t => t.two && !(t.id === selected && editing && panel === "tile") && isOn(t) ? { ...t, ...Object.fromEntries(["label", "icon", "image", "color"].filter(k => t.two[k]).map(k => [k, t.two[k]])), ...(t.two.icon && !t.two.image ? { image: undefined } : {}) } : t;

const special = t => !t.hold && !risky(t) && (t.twice?.length || t.long?.length || t.actions.some(a => ["watch", "panic"].includes(a.type)));
/** What the page itself has to do: open another page or the window for Claude. */
function lead2(list) { if (list.some(a => a.type === "claude")) openClaude(); const to = pages.findIndex(p => list.some(a => a.type === "page" && a.page === p.id)); if (to >= 0) if (only) send({ t: "window", page: pages[to].id }); else goTo(to); }
function gestures(b, t) {
  let timer, wait, done = false;
  const go = way => { navigator.vibrate?.(way === "long" ? 30 : 15); const list = t[way] ?? []; if (way === "twice" && risky({ actions: list }) && !confirm(tr("Wirklich auslösen?"))) return; send({ t: "press", id: t.id, way }); lead2(list); };
  b.addEventListener("pointerdown", e => { done = false; if (!e.button && (t.long?.length || t.actions.some(a => ["watch", "panic"].includes(a.type)))) timer = setTimeout(() => { done = true; go(t.long?.length ? "long" : "reset"); }, 550); });
  for (const n of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(n, () => clearTimeout(timer));
  b.addEventListener("click", e => {
    if (done) { done = false; return e.stopImmediatePropagation(); }
    if (!t.twice?.length) return; // the usual tap
    e.stopImmediatePropagation();
    if (wait) { clearTimeout(wait); wait = 0; go("twice"); } else wait = setTimeout(() => { wait = 0; fire(t, e); }, 280);
  }, true);
}

/** The list of actions in the settings of a button: for a tap, a double tap, a long press or the second state. */
const actionList = (list, t, change, again) => [list.map((a, i) => el("div", { class: "action" },
  field("Aktion", choose(a.type, Object.entries(ACTIONS).map(([k, v]) => [k, v.name]), again(v => list[i] = { type: v, ...ACTIONS[v].make }))), actionFields(a, t, change, again),
  button("Aktion entfernen", again(() => list.splice(i, 1)), "btn danger"))), button("+ Aktion", again(() => list.push({ type: "key", ...ACTIONS.key.make })))];
function moreWays(t, change, again) {
  const way = (key, name, hint) => el("details", { open: !!t[key]?.length }, el("summary", {}, name), el("p", {}, hint), t[key]?.length ? actionList(t[key], t, change, f => again(v => { const list = t[key]; f(v); if (!list.length) delete t[key]; })) : button("+ Aktion", again(() => { t[key] = [{ type: "key", ...ACTIONS.key.make }]; })));
  const block = t.hold || risky(t);
  return [block ? el("p", { class: "hint" }, "Doppelt tippen und lange drücken gehen nur bei Knöpfen, die nicht erst beim Halten auslösen.") : [way("twice", "Doppelt tippen", "Macht dann etwas anderes. Einmal tippen reagiert dafür einen kurzen Moment später."), way("long", "Lange drücken", "Halten macht etwas anderes als tippen.")],
    el("details", { open: !!t.two }, el("summary", {}, "Zwei Zustände (an und aus)"), check("Eigenes Aussehen und eigene Aktion, wenn er an ist", t.two, again(on => { if (on) t.two = { label: "", icon: "", color: "", actions: [] }; else delete t.two; })),
      t.two && [el("p", {}, "Oben steht, wie er aussieht und was er macht, wenn er aus ist. Hier, wenn er an ist. Leer heißt: genauso."), field("Beschriftung", input(t.two.label, change(v => t.two.label = v), { maxlength: 60 })),
        el("div", { class: "row" }, field("Emoji", input(t.two.icon?.startsWith("i:") ? "" : t.two.icon, change(v => t.two.icon = v), { maxlength: 24 })), upload("Bild wählen", "image/*", ([f]) => again(() => t.two.image = f)()), t.two.image && el("img", { class: "stagepic", src: `/media/${encodeURIComponent(t.two.image)}?t=${token}`, alt: "" }), t.two.image && button("Bild weg", again(() => delete t.two.image))),
        glyphPicker(t.two, again), el("div", { class: "swatches", role: "group", "aria-label": "Farbe" }, COLORS.map(c => el("button", { style: `--c:${c || "#1b1b1f"}`, "aria-label": c || "Standardfarbe", "aria-pressed": String((t.two.color || "") === c), onclick: again(() => t.two.color = c) })), input(t.two.color || "#1b1b1f", change(v => t.two.color = v), { type: "color", "aria-label": "Eigene Farbe" })),
        el("h2", {}, "Beim Tippen, wenn er an ist"), el("p", {}, t.two.actions.length ? "" : "Leer: dieselben Aktionen wie oben."), actionList(t.two.actions, t, change, again)]),
    field("Auf eine andere Seite legen", choose("", [["", "Hier lassen"], ...pages.filter(p => mine(p) && p !== page() && !(folderOf(t) && within(folderOf(t)).includes(p))).map(p => [p.id, own(p.in ? "↳ " + p.name : p.name)])], id => moveTile(t, id)))];
}

// ---------- watches ----------

const watchText = t => { const w = state.watches?.[t.id]; if (!w) { const a = t.actions.find(a => a.type === "watch"); return a.mode === "down" ? short(Math.round(a.minutes * 60)) : "0:00"; } const gone = w.on ? (performance.now() - stateAt) / 1000 : 0, s = Math.max(0, w.down ? Math.ceil(w.s - gone) : Math.floor(w.s + gone)); return s >= 3600 ? `${s / 3600 | 0}:${String((s / 60 | 0) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}` : short(s); };
function ring(id) {
  const t = tile(id); if (!t) return;
  navigator.vibrate?.([250, 120, 250, 120, 500]); toast(`⏰ ${word(t.label) || tr("Timer")}: ${tr("Die Zeit ist um.")}`);
  const b = tiles.find(([, o]) => o.id === id)?.[0]; b?.classList.add("ringing"); setTimeout(() => b?.classList.remove("ringing"), 6000);
}

// ---------- knob ----------

/** Turned with the finger or the wheel of the mouse. A tap mutes it and brings it back. */
function turn(b, t) {
  let last = 0, from, moved = 0, value = 0;
  const angle = e => { const r = b.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI; };
  const set = final => { const v = Math.round(Math.max(0, Math.min(100, value))); state.levels[t.fader] = v; showLevel(b, v); if (final || performance.now() - last > 60) { last = performance.now(); send({ t: "level", key: t.fader, value: v }); } };
  b.addEventListener("pointerdown", e => { if (!(t.fader in state.levels)) return; b.setPointerCapture(e.pointerId); b.dataset.busy = 1; from = angle(e); moved = 0; value = state.levels[t.fader]; });
  b.addEventListener("pointermove", e => { if (from == null) return; const a = angle(e), by = ((a - from + 540) % 360) - 180; from = a; moved += Math.abs(by); if (moved < 6) return; value = Math.max(0, Math.min(100, value + by / 2.7)); set(); });
  const end = e => { if (from == null) return; from = null; if (moved < 6 && e.type === "pointerup") { navigator.vibrate?.(15); send({ t: "mixmute", key: t.fader }); } else set(true); setTimeout(() => delete b.dataset.busy, 400); };
  for (const n of ["pointerup", "pointercancel"]) b.addEventListener(n, end);
  b.addEventListener("wheel", e => { if (!(t.fader in state.levels)) return; e.preventDefault(); value = state.levels[t.fader] + (e.deltaY < 0 ? 4 : -4); set(true); }, { passive: false });
  b.addEventListener("keydown", e => { const by = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key]; if (by && t.fader in state.levels) { e.preventDefault(); value = state.levels[t.fader] + by; set(true); } else if (["Enter", " "].includes(e.key)) { e.preventDefault(); send({ t: "mixmute", key: t.fader }); } });
}

// ---------- ready-made pages ----------

const TEMPLATES = () => {
  const b = (label, icon, actions, more) => newTile({ label: tr(label), icon, actions: [].concat(actions), ...more }), w = (widget, width, height = 1) => newTile({ widget, w: width, h: height }), a = (type, more) => ({ type, ...ACTIONS[type].make, ...more }), vol = (name, label) => newTile({ fader: name, knob: true, label: tr(label) });
  const live = [b("Live gehen", "i:radio", [{ type: "stream", mode: "on" }, { type: "record", mode: "on" }], { hold: true, w: 2 }), b("Live beenden", "i:square", [{ type: "stream", mode: "off" }, { type: "record", mode: "off" }], { hold: true, w: 2 })], mics = [b("Mikro überall", "i:mic", a("mic")), b("Discord-Mikro", "i:mic", a("dmute"))];
  return {
    "Gaming": ["🎮", [w("game", 2), w("play", 1), w("gpu", 1), b("Clip", "i:scissors", { type: "medal", keys: "F8" }), b("Screenshot", "i:camera", { type: "key", keys: "Win+PrintScreen" }), ...mics, b("Discord-Ton", "i:headphones", a("ddeaf")), b("Play / Pause", "i:play", { type: "key", keys: "MediaPlayPause" }), b("Weiter", "i:skip-forward", { type: "key", keys: "MediaNextTrack" }), b("Songtext", "i:type", a("lyrics")), vol("master", "PC"), vol("app:Discord", "Discord"), vol("app:Spotify", "Spotify"), b("Stoppuhr", "i:timer", a("watch")), w("cpu", 1), w("cpuTemp", 1), w("ram", 1), w("clock", 1)]],
    "Just Chatting": ["💬", [...live, w("live", 1), w("viewers", 1), b("Fullcam", "i:maximize", a("view")), b("Reaction", "i:panel-right", a("view", { mode: "reaction" })), w("scenes", 4, 2), w("chat", 4, 4), ...["poll", "shoutout", "slow", "marker"].map(m => b(TWITCH[m][2], TWITCH[m][1], twitchMake(m))), ...mics, b("Kamera", "i:video", a("cam")), b("Countdown", "i:timer", a("timer"))]],
    "TikTok LIVE": ["🎵", [w("chat", 4, 4), w("scenes", 4, 2), w("live", 2), w("timer", 2), b("Kamera", "i:video", a("cam")), b("Fullcam", "i:maximize", a("view")), b("Mikro überall", "i:mic", a("mic")), b("Countdown", "i:timer", a("timer")), b("Musik pausieren", "i:pause", a("music")), b("Weiter", "i:skip-forward", { type: "key", keys: "MediaNextTrack" }), b("Sounds aus", "i:volume-x", a("stopsounds")), vol("master", "PC")]],
  };
};
const templateItems = () => Object.entries(TEMPLATES()).map(([name, [icon, news]]) => [`${tr("Vorlage")}: ${name}`, () => { const p = { id: newId(), name, icon, board, cols: 4, game: "", tiles: [] }; place(p, ...news); pages.push(p); current = pages.length - 1; save(); draw(); toast("Vorlage angelegt. Tipp auf einen Knopf, um ihn zu ändern."); }]);

// ---------- OBS: filters ----------

const filterChoices = () => Object.entries(state.obs.filters ?? {}).flatMap(([s, all]) => Object.keys(all).map(f => [`${s}\n${f}`, own(`${s}: ${f}`)]));
