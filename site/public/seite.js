"use strict";
// The address says the language: /de/laden or /download. Without one, German only if the visitor chose it here before.
let saved; try { saved = localStorage.lang; } catch { }
const alt = { oben: "top", laden: "download", bilder: "pictures", kann: "features", versionen: "versions", sicher: "safety", wir: "channels" }; // links people sent before
const wurzel = document.documentElement, anker = location.hash.slice(1);
let ort = alt[anker] ?? (anker in WEGE.en ? anker : wurzel.dataset.ort);
const frage = new URLSearchParams(location.search).get("lang");
function sprache(lang) {
  const vorher = wurzel.lang;
  wurzel.lang = lang;
  if (vorher !== lang) filmWechsel(vorher, lang);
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
  film(document.querySelector(".film")); // first, its flags work like those at the top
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
    ["chat", "Chat aus drei Plattformen", "Chat from three platforms"], ["pc-kameras", "Kamera-Mischpult am PC", "Camera mixer on the PC"], ["kameras", "Kamera-Mischpult am Handy", "Camera mixer on the phone"], ["teilen", "Seite an Freunde schicken", "Send a page to friends"], ["mischpult", "Mischpult", "Mixer"], ["discord", "Discord", "Discord"], ["claude", "Claude Code am Handy", "Claude Code on the phone"]];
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
    return make("article", { className: stand > 0 ? "vorschau" : stand ? "" : "aktuell" }, make("div", {}, make("h3", { textContent: e.version }), ...zwei("p", { className: "klein" }, de, en)), make("div", {}, ...neu, ...e.bilder ? [make("div", { className: "bilder" }, ...e.bilder.flatMap(n => bild(n, ...titel[n] ?? bilder.find(b => b[0] === n).slice(1))))] : []));
  }));
  dispatchEvent(new Event("inhalt"));
});
const make = (tag, props, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };

/** The same moment in both videos, in seconds: [German, English]. The two are spoken at a different pace. */
const SZENEN = [[0, 0], [5.22, 4.53], [6.73, 6.13], [7.51, 7.05], [10.23, 9.75], [13.55, 12.97], [14.79, 13.83], [16.19, 15.41], [17.13, 16.4], [20.53, 19.76], [23.17, 22.17], [23.91, 22.91], [24.57, 23.57], [27.68, 26.57], [29.03, 27.73],
  [29.6, 29.02], [30.68, 30.12], [32.42, 32.04], [33.34, 32.78], [34.9, 34.17], [37.73, 37.43], [40.64, 40.49], [43.08, 42.83], [45.4, 44.93], [46.9, 46.75], [47.54, 47.29], [48.12, 47.89], [50.44, 50.25], [51.62, 50.97], [53.56, 52.55],
  [56.8, 56.07], [59.43, 59.3], [61.96, 61.79], [64.74, 64.51], [67.62, 66.97], [68.4, 68.23], [71.63, 71.99], [73.6, 72.97], [76.65, 75.97], [77.81, 77.03], [79.53, 78.35], [80.71, 79.39], [82.23, 82.73], [84.57, 83.33], [86.52, 85.44],
  [89.58, 88.51], [93.26, 91.83], [95.06, 93.75], [95.73, 94.47], [98.18, 96.66], [99.32, 97.66], [100.7, 98.98], [102.3, 100.6], [104.79, 103.05], [111.03, 109.37], [111.77, 110.33], [113.3, 111.53], [117.57, 115.48], [121.87, 119.17],
  [123.81, 120.98], [126.17, 123.53], [128.17, 125.32], [130.69, 128.15], [132.31, 129.81], [134.29, 131.95], [135.61, 132.83], [138.49, 136], [140.55, 138.33], [141.53, 139.13], [143.93, 141.53], [147.25, 144.57], [149.35, 146.78],
  [151.93, 149.3], [156.07, 153.96], [156.9, 154.33], [159.87, 157.5], [162.47, 159.87]];
function szene(zeit, von) {
  const a = von === "de" ? 0 : 1, i = Math.max(1, SZENEN.findIndex(s => s[a] >= zeit)), [links, rechts] = zeit >= SZENEN.at(-1)[a] ? [SZENEN.at(-1), SZENEN.at(-1)] : [SZENEN[i - 1], SZENEN[i]];
  return links[1 - a] + (rechts[1 - a] - links[1 - a]) * ((zeit - links[a]) / (rechts[a] - links[a] || 1));
}
/** On in the other language, at the same scene. The old picture stays until the new one is there. */
function filmWechsel(von, nach) {
  const [alt, neu] = [von, nach].map(l => document.querySelector(`video[lang=${l}]`));
  if (!alt || !alt.currentTime) return; // not begun
  const weiter = !alt.paused && !alt.ended;
  alt.pause();
  [neu.volume, neu.muted, neu.currentTime] = [alt.volume, alt.muted, szene(alt.currentTime, von)];
  neu.classList.remove("bleibt");
  alt.classList.add("bleibt");
  neu.addEventListener("seeked", () => alt.classList.remove("bleibt"), { once: true });
  if (weiter) neu.play().catch(() => { }); else if (!neu.readyState) neu.load();
}

/** The player: big and red instead of the plain one of the browser, which stays if this script does not run. */
function film(kasten) {
  const videos = [...kasten.querySelectorAll("video")], jetzt = () => videos.find(v => v.lang === wurzel.lang), dauer = () => SZENEN.at(-1)[wurzel.lang === "de" ? 0 : 1];
  const bild = weg => `<svg viewBox="0 0 24 24" aria-hidden="true">${weg}</svg>`, uhr = s => `${s / 60 | 0}:${String(s % 60 | 0).padStart(2, 0)}`;
  const spielen = bild('<path class="an" d="M8 5.200v13.600a1 1 0 0 0 1.500.850l11-6.800a1 1 0 0 0 0-1.700l-11-6.800A1 1 0 0 0 8 5.200z"/><path class="aus" d="M6 4h4.500v16H6zm7.500 0H18v16h-4.500z"/>');
  const knopf = (name, label, svg, tun) => { const b = make("button", { type: "button", className: name, innerHTML: svg, onclick: tun }); b.setAttribute("aria-label", label); return b; };
  const regler = (name, label, max, tun) => { const r = make("input", { type: "range", className: name, min: 0, max, step: "any", value: 0, oninput: tun }); r.setAttribute("aria-label", label); return r; };
  const los = () => { const v = jetzt(); if (v.paused) v.play().catch(() => { }); else v.pause(); };
  const hin = zeit => { jetzt().currentTime = Math.min(dauer(), Math.max(0, zeit)); zeigen(); };
  const stumm = () => { const v = jetzt(); v.muted = !v.muted; if (!v.volume) v.volume = 1; };
  const voll = () => { if (document.fullscreenElement) document.exitFullscreen(); else if (kasten.requestFullscreen) kasten.requestFullscreen().catch(() => { }); else jetzt().webkitEnterFullscreen?.(); }; // the iPhone only lets the video itself
  const mitte = knopf("los", "Abspielen / Play", spielen, los), klein = knopf("rund", "Abspielen oder Pause / Play or pause", spielen, los), stand = make("span", { className: "uhr" });
  const zeit = regler("zeit", "Stelle im Video / Position", 1, () => hin(+zeit.value)), laut = regler("laut", "Lautstärke / Volume", 1, () => { const v = jetzt(); v.volume = +laut.value; v.muted = false; });
  const ton = knopf("ton", "Ton an oder aus / Sound on or off", bild('<path d="M4 9v6h4l5 4.500v-15L8 9z"/><path class="an" d="M16 8.500a5 5 0 0 1 0 7M18.500 6a8.500 8.500 0 0 1 0 12"/><path class="aus" d="m16 9.500 5 5m0-5-5 5"/>'), stumm);
  const flaggen = document.querySelector("header .sprache").cloneNode(true);
  kasten.append(make("div", { className: "bild" }, ...videos, mitte), make("div", { className: "leiste" }, zeit, klein, stand, ton, laut, flaggen, knopf("voll", "Vollbild / Full screen", bild('<path d="M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5"/>'), voll)));

  function zeigen() {
    const v = jetzt(), ganz = dauer(), geladen = [...Array(v.buffered.length).keys()].filter(i => v.buffered.start(i) <= v.currentTime + 1).map(i => v.buffered.end(i)).at(-1) ?? 0;
    kasten.classList.toggle("laeuft", !v.paused);
    kasten.classList.toggle("stumm", v.muted || !v.volume);
    zeit.max = ganz;
    if (document.activeElement !== zeit || !zeit.matches(":active")) zeit.value = v.currentTime;
    zeit.setAttribute("aria-valuetext", uhr(v.currentTime));
    laut.value = v.muted ? 0 : v.volume;
    stand.textContent = `${uhr(v.currentTime)} / ${uhr(ganz)}`;
    for (const [name, teil] of [["--bis", v.currentTime / ganz], ["--da", geladen / ganz]]) zeit.style.setProperty(name, Math.min(1, teil) * 100 + "%");
    laut.style.setProperty("--bis", laut.value * 100 + "%");
  }
  for (const v of videos) {
    v.controls = false;
    v.addEventListener("click", los);
    for (const e of ["play", "pause", "timeupdate", "seeked", "progress", "volumechange", "ended", "loadedmetadata"]) v.addEventListener(e, () => v === jetzt() && zeigen());
    for (const e of ["waiting", "seeking"]) v.addEventListener(e, () => kasten.classList.add("laedt"));
    for (const e of ["playing", "seeked", "canplay", "error"]) v.addEventListener(e, () => kasten.classList.remove("laedt"));
  }
  new MutationObserver(zeigen).observe(wurzel, { attributeFilter: ["lang"] });
  kasten.addEventListener("keydown", e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const v = jetzt(), tun = { ArrowLeft: () => hin(v.currentTime - 5), ArrowRight: () => hin(v.currentTime + 5), k: los, f: voll, m: stumm }[e.key];
    if (!tun || e.target === laut) return;
    e.preventDefault();
    tun();
  });
  // In full screen the bar lies on the picture and leaves while nobody moves.
  let ruhe;
  for (const e of ["pointermove", "pointerdown", "keydown", "fullscreenchange"]) kasten.addEventListener(e, () => { kasten.classList.remove("ruhig"); clearTimeout(ruhe); ruhe = setTimeout(() => kasten.classList.add("ruhig"), 2500); });
  zeigen();
}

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
