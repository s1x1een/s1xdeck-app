"use strict";
// The address says the language: /de/laden or /download. Without one, German only if the visitor chose it here before.
let saved; try { saved = localStorage.lang; } catch { }
const alt = { oben: "top", laden: "download", bilder: "pictures", kann: "features", versionen: "versions", sicher: "safety", wir: "channels" }; // links people sent before
const wurzel = document.documentElement, anker = location.hash.slice(1);
let ort = alt[anker] ?? (anker in WEGE.en ? anker : wurzel.dataset.ort);
const frage = new URLSearchParams(location.search).get("lang");
function sprache(lang) {
  wurzel.lang = lang;
  for (const v of document.querySelectorAll("video")) v.pause(); // the other one is hidden now
  document.title = WEGE.titel[lang][ort];
  for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", b.dataset.lang === lang);
  for (const a of document.querySelectorAll("a[data-zu]")) a.href = WEGE[lang][a.dataset.zu];
  history.replaceState(null, "", WEGE[lang][ort]);
}
/** To a section. The address goes along, so it can be sent to someone as it stands there. */
function hin(id, neu = true) {
  ort = id;
  if (neu) history.pushState(null, "", WEGE[wurzel.lang][id]);
  document.title = WEGE.titel[wurzel.lang][id];
  id === "top" ? scrollTo(0, 0) : document.getElementById(id).scrollIntoView();
}
sprache(frage ? /^de/i.test(frage) ? "de" : "en" : wurzel.lang === "de" || saved === "de" ? "de" : "en");

// From December to February it snows, until the visitor switches it off.
let winter; try { winter = localStorage.winter; } catch { }
function schnee(an) {
  document.documentElement.classList.toggle("winter", an);
  document.querySelector(".flocke")?.setAttribute("aria-pressed", an);
  document.querySelector("[data-tut=winter]")?.setAttribute("aria-pressed", an);
}
schnee(winter ? winter === "an" : [11, 0, 1].includes(new Date().getMonth()));
const winterSetzen = an => { schnee(an); try { localStorage.winter = an ? "an" : "aus"; } catch { } };

addEventListener("popstate", () => { const id = Object.keys(WEGE.en).find(k => [WEGE.en[k], WEGE.de[k]].includes(location.pathname)); if (id) hin(id, false); });
addEventListener("DOMContentLoaded", async () => {
  for (const a of document.querySelectorAll('a[href^="#"]')) a.dataset.zu = a.getAttribute("href").slice(1);
  sprache(wurzel.lang);
  addEventListener("click", e => { const a = e.target.closest?.("a[data-zu]"); if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); hin(a.dataset.zu); } });
  // Once everything that comes in later has its place, or the section would slip away.
  if (ort !== "top") { wurzel.style.scrollBehavior = "auto"; hin(ort, false); addEventListener("inhalt", () => { hin(ort, false); wurzel.style.scrollBehavior = ""; }, { once: true }); }
  for (const b of document.querySelectorAll("[data-lang]")) b.onclick = () => { sprache(b.dataset.lang); try { localStorage.lang = b.dataset.lang; } catch { } };

  const istWinter = () => wurzel.classList.contains("winter");
  schnee(istWinter());
  document.querySelector(".flocke").onclick = () => winterSetzen(!istWinter());
  spass(wurzel, istWinter);

  const geraet = /iPhone|iPad|iPod/.test(navigator.userAgent) ? "ios" : /Android/.test(navigator.userAgent) ? "android" : "pc";
  document.querySelector(`[data-geraet=${geraet}]`).classList.add("deins");
  if (geraet !== "pc") {
    const mein = document.getElementById("mein");
    if (geraet === "android") mein.href = "/s1xdeck.apk"; else { mein.dataset.zu = "download"; mein.href = WEGE[wurzel.lang].download; }
    mein.firstElementChild.textContent = geraet === "android" ? "Für Android laden" : "So geht es am iPhone";
    mein.lastElementChild.textContent = geraet === "android" ? "Download for Android" : "How to use it on the iPhone";
  }

  const bilder = [["pc", "Am PC: Start", "On the PC: start page"], ["start", "Am Handy: Start", "On the phone: start page"], ["pc-live", "Am PC: live gehen", "On the PC: going live"], ["live", "Am Handy: live gehen", "On the phone: going live"],
    ["chat", "Chat aus drei Plattformen", "Chat from three platforms"], ["mischpult", "Mischpult", "Mixer"], ["discord", "Discord", "Discord"], ["claude", "Claude Code am Handy", "Claude Code on the phone"]];
  const bild = (name, ...titel) => ["de", "en"].map((lang, i) => {
    const breit = name.startsWith("pc"), f = make("figure", {}, make("img", { loading: "lazy", width: breit ? 1180 : 400, height: breit ? 760 : 800, alt: titel[i], src: `/bilder/${lang}-${name}.webp`, className: breit ? "fenster" : "handy" }), make("figcaption", { textContent: titel[i] }));
    f.lang = lang;
    return f;
  });
  document.querySelector(".reihe").append(...bilder.flatMap(b => bild(...b)));

  const v = await (await fetch("/version.json")).json(), mb = Math.round(v.size / 1e6) + " MB";
  for (const e of document.querySelectorAll(".version")) e.textContent = `Version ${v.version} · ${mb} · Windows, Android, iPhone`;
  document.querySelector(".groesse").textContent = mb;
  document.querySelector(".sha").textContent = v.sha256;

  // Newer than what one can download: a preview.
  const zahl = s => s.split(".").reduce((n, p) => n * 1000 + +p, 0), alle = await (await fetch("/versionen.json")).json();
  const titel = { pc: ["Startseite", "Start page"], "pc-overlays": ["Eigene Overlays", "Your own overlays"], "pc-mischpult": ["Mischpult", "Mixer"], "pc-settings": ["Einstellungen", "Settings"], "pc-chat": ["Rechtsklick auf eine Person im Chat", "Right-click a person in the chat"], "pc-song": ["Spotify im Stream einstellen", "Setting up Spotify in the stream"] };
  const zwei = (tag, props, de, en) => [[de, "de"], [en, "en"]].map(([text, lang]) => { const e = make(tag, { ...props, textContent: text }); e.lang = lang; return e; });
  document.querySelector(".liste").append(...alle.map(e => {
    const stand = Math.sign(zahl(e.version) - zahl(v.version)), tag = new Date(e.date + "T12:00:00");
    const [de, en] = stand > 0 ? ["Vorschau, kommt als Nächstes", "Preview, coming next"] : stand ? ["de", "en-GB"].map(l => tag.toLocaleDateString(l, { day: "numeric", month: "long", year: "numeric" })) : ["Aktuell zum Laden", "Current download"];
    const neu = ["de", "en"].map(l => { const u = make("ul", {}, ...e[l].map(t => make("li", { textContent: t }))); u.lang = l; return u; });
    return make("article", { className: stand > 0 ? "vorschau" : stand ? "" : "aktuell" }, make("div", {}, make("h3", { textContent: e.version }), ...zwei("p", { className: "klein" }, de, en)), make("div", {}, ...neu, ...e.bilder ? [make("div", { className: "bilder" }, ...e.bilder.flatMap(n => bild(n, ...titel[n])))] : []));
  }));
  dispatchEvent(new Event("inhalt"));
});
const make = (tag, props, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };

/** The deck that controls this page, and the snowman. */
function spass(wurzel, istWinter) {
  const kurz = (name, ms) => { wurzel.classList.add(name); clearTimeout(kurz[name]); kurz[name] = setTimeout(() => wurzel.classList.remove(name), ms); };
  const farben = ["", "#1d8f4e", "#2468d6", "#7c3fe0", "#d9630f"], tut = {
    sturm() { winterSetzen(true); kurz("sturm", 9000); },
    santa() {
      const flug = make("div", { className: "santa", textContent: "🦌🦌🦌🛷🎅🎁" });
      flug.setAttribute("aria-hidden", "true");
      flug.style.top = 12 + Math.random() * 45 + "vh";
      document.body.append(flug);
      setTimeout(() => flug.remove(), 7500);
    },
    glocken() { klingeln(); },
    party() { kurz("party", 7000); },
    farbe() { const jetzt = farben.indexOf(wurzel.style.getPropertyValue("--rot")); const f = farben[(Math.max(0, jetzt) + 1) % farben.length]; f ? wurzel.style.setProperty("--rot", f) : wurzel.style.removeProperty("--rot"); },
    sprache() { document.querySelector(`[data-lang=${wurzel.lang === "de" ? "en" : "de"}]`).click(); },
    winter() { winterSetzen(!istWinter()); },
    laden() { hin("download"); },
  };
  for (const b of document.querySelectorAll("[data-tut]")) b.onclick = () => { navigator.vibrate?.(15); tut[b.dataset.tut](); };

  const mann = document.querySelector(".schneemann"), blase = mann.querySelector(".blase"), sprueche = {
    de: ["Mir ist nicht kalt. Ich bin nur AFK.", "Drück lieber auf dem Handy.", "Meine Knöpfe sind aus Kohle. Deine sind besser.", "Ich bin seit Dezember live.", "Nicht so fest, ich schmelze!", "Mikro war die ganze Zeit an, oder?"],
    en: ["I’m not cold. I’m just AFK.", "Press your phone instead.", "My buttons are made of coal. Yours are better.", "I’ve been live since December.", "Not so hard, I’m melting!", "The mic was on the whole time, wasn’t it?"],
  };
  let n = 0;
  mann.onclick = () => {
    blase.textContent = sprueche[wurzel.lang][n++ % 6];
    blase.hidden = false;
    mann.classList.remove("wackelt");
    void mann.offsetWidth; // starts the wobble anew
    mann.classList.add("wackelt");
    clearTimeout(mann.zeit);
    mann.zeit = setTimeout(() => blase.hidden = true, 4000);
  };
}

/** Jingle Bells, made of plain tones. */
let klang;
function klingeln() {
  klang?.close();
  const c = klang = new AudioContext(), noten = [[659, 1], [659, 1], [659, 2], [659, 1], [659, 1], [659, 2], [659, 1], [784, 1], [523, 1.5], [587, .5], [659, 3]];
  let t = c.currentTime + .05;
  for (const [hoehe, lang] of noten) {
    for (const [mal, laut] of [[1, .12], [2.76, .05], [5.4, .02]]) { // the overtones make it a bell
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = hoehe * mal;
      g.gain.setValueAtTime(laut, t);
      g.gain.exponentialRampToValueAtTime(.0001, t + .25 * lang + .5);
      o.connect(g).connect(c.destination);
      o.start(t); o.stop(t + .25 * lang + .5);
    }
    t += .25 * lang;
  }
}
