"use strict";
// The address says the language: /de/laden or /download. Without one, German only if the visitor chose it here before.
let saved; try { saved = localStorage.lang; } catch { }
const alt = { oben: "top", laden: "download", bilder: "pictures", kann: "features", versionen: "versions", sicher: "safety", wir: "channels" }; // links people sent before
const wurzel = document.documentElement, anker = location.hash.slice(1);
let ort = alt[anker] ?? (anker in WEGE.en ? anker : wurzel.dataset.ort);
// On a phone the page is five short ones with a bar at the bottom, like an app. On a big screen this changes nothing.
const REITER = { top: "start", video: "start", try: "start", download: "laden", features: "kann", pictures: "kann", overlays: "kann", versions: "neu", channels: "mehr", safety: "mehr" }, ERSTE = ["top", "download", "features", "versions", "channels"];
const handy = matchMedia("(max-width: 760px), (max-height: 500px) and (pointer: coarse)");
const reiter = () => { const neu = REITER[ort], vorher = wurzel.dataset.reiter; wurzel.dataset.reiter = neu; for (const a of document.querySelectorAll(".unten a")) a.dataset.reiter === neu ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); return vorher !== neu && Object.values(REITER).indexOf(neu) - Object.values(REITER).indexOf(vorher); };
reiter();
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
  const weg = reiter();
  if (handy.matches && weg && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.getElementById("top").animate([{ opacity: 0, transform: `translateX(${weg > 0 ? 28 : -28}px)` }, {}], { duration: 280, easing: "cubic-bezier(.2, .8, .3, 1)" });
  if (id === "top" || handy.matches && ERSTE.includes(id)) scrollTo({ top: 0, behavior: weg ? "instant" : "smooth" }); else document.getElementById(id).scrollIntoView();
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
  // One of the two phones at a time, the one in the hand first.
  const waehlen = art => { document.querySelector(".geraete").dataset.handy = art; for (const b of document.querySelectorAll("[data-handy]")) b.setAttribute("aria-pressed", b.dataset.handy === art); };
  for (const b of document.querySelectorAll(".wahl button")) b.onclick = () => waehlen(b.dataset.handy);
  waehlen(geraet === "android" ? "android" : "ios");
  if (handy.matches) for (const d of document.querySelectorAll(".listen details")) d.open = false; // only their names, as there is little room
  document.querySelector(".schicken").onclick = async () => {
    const url = "https://s1xdeck.pages.dev/";
    if (navigator.share) return navigator.share({ title: "s1xdeck", url }).catch(() => { }); // closed without choosing
    try { await navigator.clipboard.writeText(url); } catch { }
    danach("link");
  };
  reiter();

  document.querySelector(`[data-geraet=${geraet === "mac" ? "pc" : geraet}]`).classList.add("deins");
  addEventListener("click", e => { const [, art] = /\.(apk|exe)$/.exec(e.target.closest?.("a")?.pathname) ?? []; if (art) danach(art); });
  if (geraet !== "pc" && geraet !== "mac") {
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
  const titel = { pc: ["Startseite", "Start page"], "pc-stream": ["Stream-Overlays: Beispielbild", "Stream overlays: sample picture"], twitch: ["Twitch-Knöpfe", "Twitch buttons"], knoepfe: ["Timer, Drehregler, zwei Zustände, Ordner", "Timer, knobs, two states, folders"], "pc-overlays": ["Eigene Overlays", "Your own overlays"], "pc-mischpult": ["Mischpult", "Mixer"], "pc-settings": ["Einstellungen", "Settings"], "pc-chat": ["Rechtsklick auf eine Person im Chat", "Right-click a person in the chat"], "pc-song": ["Spotify im Stream einstellen", "Setting up Spotify in the stream"] };
  const zwei = (tag, props, de, en) => [[de, "de"], [en, "en"]].map(([text, lang]) => { const e = make(tag, { ...props, textContent: text }); e.lang = lang; return e; });
  const [neue, alte] = [[], []];
  for (const e of alle) {
    const stand = Math.sign(zahl(e.version) - zahl(v.version)), tag = new Date(e.date + "T12:00:00");
    const [de, en] = stand > 0 ? ["Vorschau, kommt als Nächstes", "Preview, coming next"] : stand ? ["de", "en-GB"].map(l => tag.toLocaleDateString(l, { day: "numeric", month: "long", year: "numeric" })) : ["Aktuell zum Laden", "Current download"];
    const neu = ["de", "en"].map(l => { const u = make("ul", {}, ...e[l].map(t => { const [, was, rest] = /^([^:]{3,44}): (.+)$/.exec(t) ?? []; return was ? make("li", {}, make("b", { textContent: was }), make("span", { textContent: rest[0].toUpperCase() + rest.slice(1) })) : make("li", { textContent: t }); })); u.lang = l; return u; });
    (stand >= 0 ? neue : alte).push(make("article", { className: stand > 0 ? "vorschau" : stand ? "" : "aktuell" }, make("div", {}, make("h3", { textContent: e.version }), ...zwei("p", { className: "klein" }, de, en)), make("div", {}, ...neu, ...e.bilder ? [make("div", { className: "bilder" }, ...e.bilder.flatMap(n => bild(n, ...titel[n] ?? bilder.find(b => b[0] === n).slice(1))))] : [])));
  }
  // The newest one is what people look for. The others open on a click, and close at the end of the list too.
  const mal = (de, en, cls) => zwei("span", { className: cls }, de, en), archiv = make("details", { className: "alles archiv" }, make("summary", { className: "neben" }, ...mal("Alte Versionen anzeigen", "Show old versions", "zu"), ...mal("Alte Versionen ausblenden", "Hide old versions", "auf")),
    ...alte, make("button", { className: "neben", onclick: () => { archiv.firstElementChild.scrollIntoView({ block: "center", behavior: "instant" }); archiv.open = false; } }, ...mal("Alte Versionen ausblenden", "Hide old versions", "")));
  document.querySelector(".liste").append(...neue, archiv);
  auftritte();
  dispatchEvent(new Event("inhalt"));
});
/** Everything comes in when it is scrolled to, each kind in its own way and at its own pace (see "Auftritte" in the style). Without this script, or for people who want no movement, it simply stands there. */
function auftritte() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const seher = new IntersectionObserver(alle => { for (const { isIntersecting, target } of alle) if (isIntersecting) { target.classList.add("da"); seher.unobserve(target); } }, { rootMargin: "0px 0px -7% 0px" });
  const arten = { "main h2, body > section h2": "wischt", ".koennen li": "poppt", ".geraete article": "steigt", ".deck button": "faellt", ".reihe figure": "kippt", ".aktuell li": "gleitet", ".liste .bilder figure": "steigt", ".archiv article:nth-of-type(odd)": "links", ".archiv article:nth-of-type(even)": "rechts", ".fragen > *": "gleitet", ".kanaele a": "poppt" };
  for (const [wer, art] of Object.entries(arten)) for (const e of document.querySelectorAll(wer)) {
    if (e.getBoundingClientRect().top < innerHeight && e.getClientRects().length) continue; // already seen, must not vanish again
    e.style.setProperty("--n", [...e.parentNode.children].indexOf(e) % 8);
    e.classList.add("auftritt", art);
    // Afterwards the way is free for what happens under the mouse.
    e.addEventListener("animationend", a => a.target === e && e.classList.remove("auftritt", art, "da"), { once: true });
    seher.observe(e);
  }
}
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

const PAKET = `<svg viewBox="0 0 70 110" fill="none" stroke-linecap="round"><path d="M5 34C5 14 18 3 35 3s30 11 30 31c-7-6-13-6-20 0-7-6-13-6-20 0-7-6-13-6-20 0Z" fill="#fff"/><path d="M25 34C25 16 29 4 35 3c-17 0-30 11-30 31 7-6 13-6 20 0Zm20 0C45 16 41 4 35 3c17 0 30 11 30 31-7-6-13-6-20 0Z" fill="#e0243b"/><path d="M5 34l24 44M25 34l7 44M45 34l-7 44M65 34L41 78" stroke="#e9e3d6" stroke-width="1.2"/><rect x="19" y="78" width="32" height="28" rx="3" fill="FARBE"/><path d="M35 78v28M19 90h32" stroke="#ffe08a" stroke-width="5"/><path d="M35 78c-9-10-16-2-7 0Zm0 0c9-10 16-2 7 0Z" fill="#ffe08a"/></svg>`;

const geraet = /iPhone|iPad|iPod/.test(navigator.userAgent) ? "ios" : /Android/.test(navigator.userAgent) ? "android" : /Windows/.test(navigator.userAgent) ? "pc" : "mac"; // mac: everything it does not run on
/** The file for this device, at once. Where there is none, it says what to do instead. */
function herunter() {
  const datei = { android: "/s1xdeck.apk", pc: "/s1xdeck-Setup.exe" }[geraet];
  if (datei) make("a", { href: datei, download: "" }).click();
  danach({ android: "apk", pc: "exe" }[geraet] ?? geraet);
}
/** What comes after a download, while it runs. */
function danach(art) {
  const [de, en] = {
    apk: [["s1xdeck.apk wird geladen", "Datei öffnen und das Installieren erlauben.", "Am PC s1xdeck.pages.dev öffnen und dort das Programm laden.", "In der App den QR-Code vom PC scannen. Fertig."], ["Downloading s1xdeck.apk", "Open the file and allow the installation.", "Open s1xdeck.pages.dev on your PC and get the program there.", "Scan the QR code of the PC in the app. Done."]],
    exe: [["s1xdeck-Setup.exe wird geladen", "Datei öffnen. Warnt Windows: „Weitere Informationen“, dann „Trotzdem ausführen“.", "In s1xdeck auf das Zahnrad und „Code anzeigen“ klicken.", "Den QR-Code mit dem Handy scannen. Fertig."], ["Downloading s1xdeck-Setup.exe", "Open the file. If Windows warns: “More info”, then “Run anyway”.", "In s1xdeck click the gear and “Show code”.", "Scan the QR code with your phone. Done."]],
    ios: [["Am iPhone gibt es nichts zu laden", "Zuerst s1xdeck.pages.dev am Windows-PC öffnen und das Programm laden.", "Dort „Code anzeigen“ und den QR-Code mit der Kamera scannen.", "In Safari: Teilen, dann „Zum Home-Bildschirm“. Sieht aus wie eine App."], ["Nothing to download on the iPhone", "First open s1xdeck.pages.dev on the Windows PC and get the program.", "Press “Show code” there and scan the QR code with the camera.", "In Safari: Share, then “Add to Home Screen”. Looks like an app."]],
    link: [["Link kopiert: s1xdeck.pages.dev", "Schick ihn dir selbst, zum Beispiel per Mail oder Discord.", "Am PC öffnen und das Programm laden."], ["Link copied: s1xdeck.pages.dev", "Send it to yourself, for example by mail or Discord.", "Open it on the PC and get the program."]],
    mac: [["s1xdeck braucht einen Windows-PC", "Öffne diese Seite dort und lade das Programm.", "Am Handy läuft es mit Android als App und am iPhone in Safari."], ["s1xdeck needs a Windows PC", "Open this page there and get the program.", "On the phone it runs as an app on Android and in Safari on the iPhone."]],
  }[art];
  document.querySelector(".danach")?.remove();
  const karte = make("aside", { className: "danach" }, ...[[de, "de"], [en, "en"]].map(([[titel, ...schritte], lang]) => { const d = make("div", {}, make("b", { textContent: titel }), make("ol", {}, ...schritte.map(textContent => make("li", { textContent })))); d.lang = lang; return d; }), make("button", { textContent: "×", ariaLabel: "Schließen / Close", onclick: () => karte.remove() }));
  karte.setAttribute("role", "status");
  document.body.append(karte);
}

/** The deck that controls this page, and the snowman. */
function spass(wurzel, istWinter) {
  const kurz = (name, ms) => { wurzel.classList.add(name); clearTimeout(kurz[name]); kurz[name] = setTimeout(() => wurzel.classList.remove(name), ms); };
  const farben = ["", "#1d8f4e", "#2468d6", "#7c3fe0", "#d9630f"], tut = {
    sturm() { winterSetzen(true); kurz("sturm", 9000); },
    santa() {
      const hoch = 10 + Math.random() * 30, flug = make("div", { className: "santa" }, make("div", {}, make("img", { src: "/santa.svg", alt: "" })));
      flug.style.top = hoch + "vh";
      // On its way it drops presents. They sail down on parachutes.
      const pakete = [.3, .52, .74].map((wo, i) => { const p = make("div", { className: "paket", innerHTML: PAKET.replaceAll("FARBE", ["#1f9d5b", "#2f6fe0", "#7c3fe0"][i]) }); p.style.cssText = `left:${wo * 100}vw;top:${hoch + 8}vh;animation-delay:${1.6 + 5.4 * wo}s`; return p; });
      document.body.append(flug, ...pakete);
      for (const e of [flug, ...pakete]) { e.setAttribute("aria-hidden", "true"); setTimeout(() => e.remove(), 14000); }
    },
    glocken() { klingeln(); },
    party() { kurz("party", 7000); },
    farbe() { const jetzt = farben.indexOf(wurzel.style.getPropertyValue("--rot")); const f = farben[(Math.max(0, jetzt) + 1) % farben.length]; f ? wurzel.style.setProperty("--rot", f) : wurzel.style.removeProperty("--rot"); },
    sprache() { document.querySelector(`[data-lang=${wurzel.lang === "de" ? "en" : "de"}]`).click(); },
    winter() { winterSetzen(!istWinter()); },
    laden: herunter,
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
