"use strict";
// Twitch: signing in, title and category, and the buttons for poll, raid, ads and the chat. The work is done by Twitch.cs on the PC.
const TWITCH = { // mode: [name in the list, icon, label, what it starts with]
  title: ["Titel und Kategorie ändern", "i:type", "Titel", { title: "", game: "", gameName: "" }], marker: ["Stream-Marker setzen", "i:bookmark", "Marker", { text: "" }],
  poll: ["Umfrage starten und beenden", "i:sliders-horizontal", "Umfrage", { title: "", answers: "", seconds: 60 }], prediction: ["Vorhersage starten, schließen, auflösen", "i:sparkles", "Vorhersage", { title: "", answers: "", seconds: 120 }],
  raid: ["Raid starten", "i:rocket", "Raid", { name: "" }], shoutout: ["Shoutout geben", "i:megaphone", "Shoutout", { name: "" }], ad: ["Werbung starten", "i:play", "Werbung", { seconds: 60 }],
  slow: ["Slow-Modus an/aus", "i:timer", "Slow-Modus", { seconds: 30 }], onlyfollowers: ["Nur-Follower-Chat an/aus", "i:heart", "Nur Follower", { minutes: 0 }], onlysubs: ["Nur-Subs-Chat an/aus", "i:star", "Nur Subs", {}], onlyemotes: ["Nur-Emotes-Chat an/aus", "i:smile", "Nur Emotes", {}],
  clear: ["Chat leeren", "i:trash-2", "Chat leeren", {}], say: ["Fertige Chat-Nachricht senden", "i:message-circle", "Nachricht", { text: "" }],
};
const twitchMake = mode => ({ type: "twitch", mode, ...TWITCH[mode][3] }), twitchReady = () => Object.keys(TWITCH).map(mode => [TWITCH[mode][0], TWITCH[mode][1], [twitchMake(mode)], mode === "raid", TWITCH[mode][2]]);
/** Going live, ending it and sending everybody away must not happen by a touch in passing. */
const risky = t => [...t.actions, ...t.two?.actions ?? []].some(a => a.type === "stream" || a.type === "twitch" && a.mode === "raid");

const short = s => `${s / 60 | 0}:${String(s % 60).padStart(2, "0")}`;
/** [can it work, is it on, what stands on the button] */
function twitchLamp(a) {
  const t = state.twitch, gone = (performance.now() - stateAt) / 1000, left = n => n == null ? null : Math.max(0, Math.ceil(n - gone));
  const [on, text] = { poll: () => [left(t.poll) > 0, t.poll != null ? short(left(t.poll)) : ""], prediction: () => [!!t.prediction, t.prediction ? tr(t.prediction.locked ? "Geschlossen" : "Läuft") : ""], raid: () => [left(t.raid) > 0, t.raid != null ? short(left(t.raid)) : ""],
    // While it runs: how long still. After that: when the next one is allowed.
    ad: () => [left(t.ad) > 0, left(t.ad) > 0 ? short(left(t.ad)) : left(t.adAgain) > 0 ? `${tr("wieder in")} ${short(left(t.adAgain))}` : ""],
    title: () => [!!(a.title || a.game) && (!a.title || a.title === t.title) && (!a.game || a.game === t.gameId), ""],
    slow: () => [t.slow], onlyfollowers: () => [t.onlyfollowers], onlysubs: () => [t.onlysubs], onlyemotes: () => [t.onlyemotes] }[a.mode]?.() ?? [undefined, ""];
  return [t.name !== "", on ?? undefined, text ?? (on == null ? "" : tr(on ? "An" : "Aus"))];
}

/** Buttons that have to ask something first. True: it is being asked. */
function twitchAsk(t, e) {
  if (state.flows?.[t.id]) return false; // the press stops the run
  const a = t.actions.find(a => a.type === "twitch" && ["raid", "prediction"].includes(a.mode)), s = state.twitch, press = pick => send({ t: "press", id: t.id, pick });
  if (a?.mode === "prediction" && s.prediction) {
    menu(e, s.prediction.title, ...s.prediction.answers.map((name, i) => [document.createTextNode(`🏆 ${name}`), () => press("win:" + i)]), ...s.prediction.locked ? [] : [["Jetzt schließen, keiner kann mehr setzen", () => press("lock")]], ["Abbrechen, alle bekommen ihre Punkte zurück", () => press("cancel")]);
    return true;
  }
  if (a?.mode === "raid" && !a.name && !(s.raid > 0) && (s.name || t.actions.length === 1)) { raidFrom = { t, e }; send({ t: "twitch", do: "friends" }); return true; }
}
let raidFrom, games = { text: "", list: [] }, titleDraft = null;
function twitchFriends(list) {
  if (!raidFrom) return;
  const { t, e } = raidFrom; raidFrom = null;
  const go = pick => pick != null && send({ t: "press", id: t.id, pick: "raid:" + pick });
  menu(e, "Wen willst du raiden?", ...list.slice(0, 12).map(f => [document.createTextNode(`${f.name} · ${f.game} · ${f.viewers}`), () => go(f.id)]), ["Namen eintippen …", () => go(prompt(tr("Name des Twitch-Kanals")) || null)], t.actions.length > 1 && ["Ohne Raid", () => go("")]);
}
/** A field that looks for categories on Twitch while one types. */
function gameField(now, set) {
  let timer;
  const box = el("div", { class: "found" }), i = input(now, null, { placeholder: "Zum Beispiel Just Chatting", autocomplete: "off", "aria-label": "Kategorie", oninput: e => { clearTimeout(timer); const text = e.target.value.trim(); if (!text) { box.replaceChildren(); return set("", ""); } timer = setTimeout(() => { gameField.show = show; send({ t: "twitch", do: "search", text }); }, 350); } });
  const show = list => box.replaceChildren(...list.map(g => el("button", { class: "btn", onclick: () => { i.value = g.name; box.replaceChildren(); set(g.id, g.name); } }, document.createTextNode(g.name))));
  return el("div", { class: "field" }, el("span", {}, "Kategorie"), i, box);
}

function twitchFields(a, t, change, again) {
  const area = (name, key, hint) => field(name, el("textarea", { rows: 3, maxlength: 400, placeholder: hint, onchange: change((v, e) => a[key] = v) }, a[key] ?? "")), text = (name, key, most, hint) => field(name, input(a[key] ?? "", change(v => a[key] = v), { maxlength: most, placeholder: hint })), number = (name, key, min, max) => field(name, input(a[key], change(v => a[key] = Math.min(max, Math.max(min, +v || min))), { type: "number", inputmode: "numeric", min, max }));
  return [field("Was", choose(a.mode, Object.entries(TWITCH).map(([k, [name]]) => [k, name]), again(mode => { for (const k in a) delete a[k]; Object.assign(a, twitchMake(mode)); }))),
    !state.twitch.name && el("p", { class: "hint" }, "Dafür musst du Twitch einmal verbinden: Einstellungen → Twitch."),
    { title: () => [text("Titel (leer: bleibt)", "title", 140), gameField(a.gameName, change((id, name) => { a.game = id; a.gameName = name; }))], marker: () => text("Notiz (muss nicht)", "text", 140),
      poll: () => [text("Frage", "title", 60), area("Antworten, eine pro Zeile (2 bis 5)", "answers", tr("Ja\nNein")), number("Sekunden", "seconds", 15, 1800)], prediction: () => [text("Frage", "title", 45), area("Antworten, eine pro Zeile (2 bis 10)", "answers", tr("Ja\nNein")), number("Sekunden zum Setzen", "seconds", 1, 1800), el("p", {}, "Läuft sie, fragt der Knopf beim nächsten Drücken, wer gewonnen hat.")],
      raid: () => [text("Kanal (leer: fragt beim Drücken)", "name", 25), el("p", {}, "Startet nach 90 Sekunden von selbst. Noch einmal halten bricht ab.")], shoutout: () => text("Kanal (leer: wer zuletzt geraidet hat)", "name", 25), ad: () => field("Länge", choose(String(a.seconds), [30, 60, 90, 120, 150, 180].map(s => [String(s), `${s} ${tr("Sekunden")}`]), change(v => a.seconds = +v))),
      slow: () => number("Sekunden zwischen zwei Nachrichten", "seconds", 3, 120), onlyfollowers: () => number("Folgt seit mindestens so vielen Minuten", "minutes", 0, 129600), say: () => text("Nachricht", "text", 500) }[a.mode]?.()];
}

function twitchSettings(s) {
  const tell = (what, more) => send({ t: "twitch", do: what, ...more });
  if (!s.signedIn) return [el("p", {}, "Für Follower, Subs, Bits und Raids in deinen Stream-Overlays und für die Twitch-Knöpfe. Dein Passwort sieht s1xdeck nie, du bestätigst auf twitch.tv."),
    s.problem && el("p", { class: "hint" }, s.problem),
    s.code ? [el("p", {}, "Öffne die Seite, prüfe den Code und bestätige:"), el("div", { class: "code" }, document.createTextNode(s.code)), link(s.link, "Auf twitch.tv bestätigen", "btn main"), el("p", {}, "Danach geht es hier von selbst weiter.")]
      : [el("h2", {}, "Einmal einrichten, 2 Minuten"), el("ol", {}, el("li", {}, link("https://dev.twitch.tv/console/apps/create", "Twitch-Konsole öffnen"), " und mit deinem Twitch-Konto anmelden. Twitch verlangt dafür die Zwei-Faktor-Anmeldung (2FA)."),
          el("li", {}, "Name: irgendetwas Eigenes, das es noch nicht gibt, zum Beispiel „Mein Deck 4711“."), el("li", {}, "OAuth Redirect URLs: ", el("b", {}, document.createTextNode("http://localhost")), " eintragen und auf „Add“."), el("li", {}, "Category: „Broadcaster Suite“. Client Type: „Public“."), el("li", {}, "Auf „Create“ und danach bei deiner App auf „Manage“. Kopier dort die Client ID. Ein Secret brauchst du nicht.")),
        (() => { const i = input("", null, { maxlength: 40, placeholder: s.known ? "Schon gespeichert, leer lassen" : "", autocapitalize: "off", autocomplete: "off", spellcheck: "false" }); return [field("Client-ID", i), button("Bei Twitch anmelden", () => tell("login", { app: i.value.trim() }), "main")]; })()]];
  titleDraft ??= { title: s.title, game: s.gameId, gameName: s.game };
  const d = titleDraft, list = s.titles ?? [], same = (a, b) => a.title === b.title && a.game === b.game;
  return [el("p", {}, document.createTextNode(s.name), s.partner ? "" : " · noch kein Affiliate"), s.problem ? el("p", { class: "hint" }, s.problem) : el("p", {}, s.live ? `${tr("Live mit")} ${s.viewers ?? 0} ${tr("Zuschauern")}` : "Gerade nicht live."),
    !s.partner && el("p", { class: "hint" }, "Umfragen, Vorhersagen und Werbung erlaubt Twitch erst ab Affiliate. Alles andere geht schon."),
    el("h2", {}, "Titel und Kategorie"), field("Titel", input(d.title, v => d.title = v, { maxlength: 140 })), gameField(d.gameName, (id, name) => { d.game = id; d.gameName = name; }),
    el("div", { class: "row" }, button("Jetzt ändern", () => tell("run", { action: { type: "twitch", mode: "title", ...d } }), "main"), button("Als Vorlage speichern", () => { if (d.title || d.game) tell("titles", { list: [...list.filter(o => !same(o, d)), { ...d }] }); })),
    list.length > 0 && [el("h2", {}, "Vorlagen"), el("div", { class: "stagerows" }, list.map(o => el("div", { class: "row" }, el("span", {}, document.createTextNode([o.title, o.gameName].filter(Boolean).join(" · "))), button("Nehmen", () => tell("run", { action: { type: "twitch", mode: "title", ...o } })), el("button", { class: "btn danger", "aria-label": "Vorlage löschen", onclick: () => tell("titles", { list: list.filter(x => x !== o) }) }, "✕")))), el("p", {}, "Als Knopf: „Bearbeiten“, freies Feld, „Deine Titel-Vorlagen“.")],
    el("h2", {}, "Abmelden"), el("p", {}, "s1xdeck darf danach nichts mehr auf deinem Kanal."), button("Von Twitch abmelden", () => { if (confirm(tr("Von Twitch abmelden?"))) { titleDraft = null; tell("logout"); } }, "btn danger")];
}
const titleReady = () => (state?.twitch.titles ?? []).map(o => [[o.title, o.gameName].filter(Boolean).join(" · "), "i:type", [{ type: "twitch", mode: "title", ...o }]]);
