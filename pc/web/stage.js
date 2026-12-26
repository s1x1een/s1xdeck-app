// The overlays for the stream, for OBS and for the preview in the settings. Everything that comes from strangers, such as names and chat, only ever becomes text.
document.head.append(Object.assign(document.createElement("style"), { textContent: `
  .stage { --ink: #fff; position: relative; display: flex; flex-direction: column; justify-content: center; box-sizing: border-box; width: 100%; height: 100%; padding: .7em; overflow: hidden; font: 600 1em/1.25 "Segoe UI Variable Display", "Segoe UI", Inter, system-ui, sans-serif; color: var(--ink); font-variant-numeric: tabular-nums; text-align: left; }
  .stage.left { align-items: flex-start; } .stage.center { align-items: center; text-align: center; } .stage.right { align-items: flex-end; text-align: right; }
  .stage * { box-sizing: border-box; } .stage [hidden] { display: none !important; }
  .st-card { position: relative; max-width: 100%; padding: .55em .85em; border-radius: var(--round); overflow-wrap: anywhere; }
  .st-dark .st-card { background: #0c0c0fdb; } .st-light .st-card { background: #fafafcf0; } .st-glass .st-card { background: #ffffff2e; box-shadow: inset 0 0 0 1px #ffffff5c; } .st-color .st-card { background: linear-gradient(160deg, color-mix(in oklab, var(--acc), #fff 12%), var(--acc) 55%, color-mix(in oklab, var(--acc), #000 25%)); }
  .st-none .st-card { padding-inline: .2em; text-shadow: 0 0 3px #000, 0 2px 4px #000, 0 3px 12px #000c; }
  .st-cap .st-card.hat::before { content: ""; position: absolute; left: -.5em; top: -.72em; width: 1.5em; height: 1.12em; background: url(/hat.svg) center / contain no-repeat; transform: rotate(-16deg); }
  .st-name { color: var(--name); font-weight: 800; } .st-soft { opacity: .72; font-weight: 500; }
  .st-in { animation: var(--in) .5s cubic-bezier(.2, .9, .3, 1.15) backwards; } .st-out { animation: var(--in) .38s cubic-bezier(.6, 0, .8, .4) reverse forwards; }
  @keyframes st-pop { from { opacity: 0; transform: scale(.55); } } @keyframes st-slide { from { opacity: 0; transform: translateX(-3.5em); } } @keyframes st-fade { from { opacity: 0; } } @keyframes st-flip { from { opacity: 0; transform: perspective(9em) rotateX(-85deg); } }
  @keyframes st-bounce { 0% { opacity: 0; transform: translateY(-4em); } 55% { opacity: 1; transform: translateY(.5em); } 78% { transform: translateY(-.22em); } }
  @keyframes st-bump { 35% { transform: scale(1.35); color: var(--name); } }
  .st-bump { animation: st-bump .45s; }
  .st-alert { display: flex; flex-direction: column; align-items: center; gap: .3em; text-align: center; } .left .st-alert, .right .st-alert { flex-direction: row; gap: .7em; text-align: left; }
  .st-alert > :is(img, svg) { display: block; max-width: 7em; height: 3.4em; object-fit: contain; flex: none; } .st-alert small { display: block; margin-top: .25em; font-size: .62em; font-weight: 500; opacity: .85; max-height: 3.8em; overflow: hidden; }
  .st-icon { fill: color-mix(in oklab, var(--acc) 55%, transparent); stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; width: 3.4em; }
  .st-goal { width: 100%; } .st-goal .top { display: flex; justify-content: space-between; gap: 1em; margin-bottom: .32em; } .st-bar { height: .72em; border-radius: 1em; background: #8885; overflow: hidden; } .st-bar i { display: block; height: 100%; width: 100%; border-radius: inherit; background: linear-gradient(90deg, color-mix(in oklab, var(--acc), #000 12%), color-mix(in oklab, var(--acc), #fff 28%)); transform-origin: left; transition: transform .9s cubic-bezier(.2, .8, .3, 1); }
  .st-color .st-bar i { background: #fff; } .st-full .st-bar { box-shadow: 0 0 1em var(--acc); }
  .st-ring { position: relative; flex: none; display: grid; place-items: center; width: min(100%, 100cqh); aspect-ratio: 1; font-size: min(1em, 15cqh); padding: 0 !important; border-radius: 50% !important; } .st-ring svg { position: absolute; inset: 0; transform: rotate(-90deg); } .st-ring circle { fill: none; stroke-width: 9; } .st-ring .run { stroke: var(--name); stroke-linecap: round; transition: stroke-dashoffset .9s cubic-bezier(.2, .8, .3, 1); } .st-ring div { text-align: center; line-height: 1.1; max-width: 4.2em; } .st-ring small { display: block; font-size: .5em; opacity: .8; }
  .st-time b { display: block; font-size: 2.3em; font-weight: 800; line-height: 1.05; } .st-time.over b { font-size: 1.25em; }
  .st-rows { display: grid; grid-template-columns: auto auto; gap: .12em .8em; align-items: baseline; } .st-rows b { font-size: 1.35em; font-weight: 800; text-align: right; min-width: 1.2em; } .st-rows span { opacity: .85; }
  .st-last { display: flex; flex-direction: column; gap: .22em; } .st-last.line { flex-direction: row; gap: 1.3em; } .st-last div { display: flex; align-items: center; gap: .45em; white-space: nowrap; } .st-last svg { width: 1.1em; height: 1.1em; flex: none; } .st-last b { overflow: hidden; text-overflow: ellipsis; max-width: 11em; }
  .st-wheel { position: relative; width: min(100%, 100cqh); aspect-ratio: 1; max-height: 100%; } .stage.wheel, .stage.goal { container-type: size; } .st-wheel svg { display: block; width: 100%; height: 100%; } .st-disc { transform-origin: 50% 50%; } .st-wheel text { font-size: 19px; font-weight: 750; fill: #fff; stroke: #0008; stroke-width: 2.5px; paint-order: stroke; } .st-win { position: absolute; left: 50%; top: 50%; translate: -50% -50%; z-index: 1; font-size: 1.5em; text-align: center; background: #0c0c0ff2 !important; color: #fff; box-shadow: 0 0 0 .12em var(--acc), 0 .4em 2em #000a !important; }
  .st-frame { position: absolute; inset: .35em; bottom: 1em; border-radius: var(--round); } .st-frame span { position: absolute; left: 50%; bottom: 0; translate: -50% 40%; padding: .16em .8em; border-radius: 2em; background: var(--acc); color: var(--on); white-space: nowrap; font-size: .9em; }
  .st-frame.neon { border: var(--wide) solid var(--acc); box-shadow: 0 0 calc(var(--wide) * 2.2) var(--acc), inset 0 0 calc(var(--wide) * 2.2) var(--acc); } .st-frame.glass { border: var(--wide) solid #ffffff4d; box-shadow: 0 0 0 1px #ffffff80, inset 0 0 0 1px #ffffff80; } .st-frame.double { border: calc(var(--wide) * .4) solid var(--acc); outline: calc(var(--wide) * .4) solid #fff; outline-offset: calc(var(--wide) * -1.4); }
  .st-frame.corners { background: linear-gradient(var(--acc) 0 0) 0 0, linear-gradient(var(--acc) 0 0) 0 0, linear-gradient(var(--acc) 0 0) 100% 0, linear-gradient(var(--acc) 0 0) 100% 0, linear-gradient(var(--acc) 0 0) 0 100%, linear-gradient(var(--acc) 0 0) 0 100%, linear-gradient(var(--acc) 0 0) 100% 100%, linear-gradient(var(--acc) 0 0) 100% 100%; background-size: 22% var(--wide), var(--wide) 30%; background-repeat: no-repeat; border-radius: 0; }
  .st-frame.gradient::before { content: ""; position: absolute; inset: 0; border-radius: inherit; padding: var(--wide); background: linear-gradient(120deg, var(--acc), color-mix(in oklab, var(--acc), #fff 55%), color-mix(in oklab, var(--acc), #000 45%), var(--acc)) 0 0 / 300% 300%; -webkit-mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); }
  .st-frame.gradient.move::before { animation: st-flow 9s ease-in-out infinite alternate; } .st-frame.neon.move { animation: st-glow 3s ease-in-out infinite alternate; } @keyframes st-flow { to { background-position: 100% 100%; } } @keyframes st-glow { to { opacity: .6; } }
  .st-frame.winter { border: var(--wide) solid #fff; box-shadow: inset 0 0 0 calc(var(--wide) * .35) var(--acc); } .st-frame.winter::before { content: ""; position: absolute; left: calc(var(--wide) * -1); right: calc(var(--wide) * -1); top: calc(var(--wide) * -1.6); height: 1.5em; background: url(/cap.svg) 0 0 / auto 1.6em repeat-x; border-radius: var(--round) var(--round) 0 0; } .st-frame.winter::after { content: ""; position: absolute; left: .5em; right: .5em; top: 100%; height: 1em; background: url(/lights.svg) 0 0 / 5em repeat-x; }
  .st-social { display: flex; align-items: center; gap: .55em; white-space: nowrap; } .st-social svg { width: 1.5em; height: 1.5em; flex: none; } .st-social b { overflow: hidden; text-overflow: ellipsis; }
  .st-poll { width: 100%; } .st-poll h3 { margin: 0 0 .45em; font-size: 1.1em; line-height: 1.2; } .st-poll .answer { position: relative; display: flex; justify-content: space-between; gap: .8em; margin-top: .3em; padding: .28em .65em; border-radius: calc(var(--round) * .6); background: #8884; overflow: hidden; } .st-poll .answer > :not(i) { position: relative; } .st-poll .answer i { position: absolute; inset: 0; background: linear-gradient(90deg, color-mix(in oklab, var(--acc), #000 12%), color-mix(in oklab, var(--acc), #fff 14%)); transform-origin: left; transition: transform .6s cubic-bezier(.2, .8, .3, 1); } .st-color .st-poll .answer i { background: #0004; } .st-poll .answer.best { box-shadow: 0 0 0 .12em var(--name); } .st-poll footer span:last-child { white-space: nowrap; } .st-poll footer { display: flex; gap: 1em; justify-content: space-between; margin-top: .5em; font-size: .72em; opacity: .8; }` }));

/** Of the source in OBS, as in Stage.cs. */
const stageSize = (kind, look) => look.style === "ring" ? [360, 360] : STAGE_SIZE[kind];
const STAGE_SIZE = { alerts: [1000, 460], goal: [900, 170], countdown: [1400, 420], counter: [520, 320], last: [900, 240], wheel: [900, 900], frame: [640, 360], social: [760, 130], poll: [680, 620] };
// Lucide, as in icons.js.
const STAGE_ICONS = { follow: '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>', sub: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>', subgift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>', bits: '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6M2 9h20"/>', raid: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>' };
STAGE_ICONS.gift = STAGE_ICONS.subgift;
// simpleicons.org (CC0), the brands belong to their owners.
const STAGE_SITES = { ...SITES, instagram: ["Instagram", "#ff4f8b", "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"], discord: ["Discord", "#7f8bff", "M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"], x: ["X", "#ffffff", "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"], kick: ["Kick", "#53fc18", "M1.333 0h8v5.333H12V2.667h2.667V0h8v8H20v2.667h-2.667v2.666H20V16h2.667v8h-8v-2.667H12v-2.666H9.333V24h-8Z"], web: ["Web", "#ffffff", "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm6.9 6h-2.95a15.7 15.7 0 0 0-1.38-3.56A8 8 0 0 1 18.9 8ZM12 4c.83 1.2 1.48 2.53 1.91 4h-3.82A14 14 0 0 1 12 4ZM4.26 14a8 8 0 0 1 0-4h3.38a16.5 16.5 0 0 0 0 4Zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56A8 8 0 0 1 5.08 16Zm2.95-8H5.08a8 8 0 0 1 4.33-3.56A15.7 15.7 0 0 0 8.03 8ZM12 20a14 14 0 0 1-1.91-4h3.82A14 14 0 0 1 12 20Zm2.34-6H9.66a14.7 14.7 0 0 1 0-4h4.68a14.7 14.7 0 0 1 0 4Zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8 8 0 0 1-4.33 3.56ZM16.36 14a16.5 16.5 0 0 0 0-4h3.38a8 8 0 0 1 0 4Z"] };

/** Short sounds made of plain tones, so nothing has to be loaded and nobody owns them. */
const STAGE_SOUNDS = { bell: [[0, 880, 1.2, "sine"], [.12, 1320, 1.1, "sine"]], coins: [[0, 988, .12, "square"], [.09, 1319, .5, "square"]], horn: [[0, 392, .18, "sawtooth"], [.18, 523, .18, "sawtooth"], [.36, 659, .18, "sawtooth"], [.54, 784, .7, "sawtooth"]], magic: [[0, 659, .5, "triangle"], [.1, 784, .5, "triangle"], [.2, 988, .5, "triangle"], [.3, 1319, .9, "triangle"]], drop: [[0, 220, .1, "sine"], [.1, 660, .25, "sine"]] };
let stageAudio;
function stageSound(name, volume, media) {
  if (!name || !volume) return;
  if (!name.startsWith("s:")) { const a = new Audio(media(name)); a.volume = volume; a.play().catch(() => { }); return a; }
  stageAudio ??= new AudioContext();
  stageAudio.resume?.();
  for (const [at, tone, long, shape] of STAGE_SOUNDS[name.slice(2)] ?? []) {
    const o = stageAudio.createOscillator(), g = stageAudio.createGain(), t = stageAudio.currentTime + at;
    o.type = shape; o.frequency.value = tone;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume * (shape === "sine" || shape === "triangle" ? .5 : .16), t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + long);
    o.connect(g).connect(stageAudio.destination); o.start(t); o.stop(t + long + .05);
  }
}

/** look: what was set. data: the numbers right now. env: { accent, winter, media(name) → address, sound: may be heard }. Returns the overlay with data(), event(), spin(), test() and stop(). */
function stageCard(kind, look, data, env = {}) {
  const make = (tag, cls = "", ...inside) => { const e = Object.assign(document.createElement(tag), { className: cls }); e.append(...inside.filter(i => i != null)); return e; };
  const icon = path => { const s = document.createElement("span"); s.innerHTML = `<svg class="st-icon" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`; return s.firstChild; }, brand = site => { const s = document.createElement("span"); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="${STAGE_SITES[site][1]}" d="${STAGE_SITES[site][2]}"/></svg>`; return s.firstChild; };
  const accent = look.accent || env.accent || "#c4122b", bright = c => [1, 3, 5].reduce((n, i, k) => n + parseInt(c.slice(i, i + 2), 16) * [.3, .59, .11][k], 0), timers = new Set();
  const later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); return t; }, box = make("div", `stage ${kind} st-${look.back} ${look.align}${env.winter && env.winter !== "off" ? " st-cap" : ""}`);
  const on = bright(accent) > 158 ? "#111" : "#fff", ink = look.color || (look.back === "light" ? "#17171a" : look.back === "color" ? on : "#fff");
  box.style.cssText = `font-size:${look.size}px;--acc:${accent};--on:${on};--ink:${ink};--round:${look.round / 30}em;--in:${look.anim === "none" ? "none" : "st-" + look.anim};--name:${look.back === "color" ? "inherit" : `color-mix(in oklab, ${accent}, ${look.back === "light" ? "#000 8%" : "#fff 38%"})`}`;
  if (look.font) box.style.fontFamily = `"${look.font}", "Segoe UI", system-ui, sans-serif`;
  // Words that would stand out of the picture become smaller, however big they were set.
  const fit = new ResizeObserver(() => {
    const cards = box.querySelectorAll(":scope > .st-card"), out = c => c.offsetHeight > box.clientHeight - 2 || c.scrollWidth > c.clientWidth + 1 || c.offsetWidth > box.clientWidth;
    let size = look.size; box.style.fontSize = size + "px";
    while (size > 9 && box.clientWidth && [...cards].some(out)) box.style.fontSize = (size *= .93) + "px";
  });
  const come = e => { e.classList.add("st-in"); if (e.matches(".st-card") && !["wheel", "frame"].includes(kind)) fit.observe(e); return e; }, go = (e, then) => { if (look.anim === "none") { e.remove(); then?.(); return; } e.classList.remove("st-in"); void e.offsetWidth; e.classList.add("st-out"); later(() => { e.remove(); then?.(); }, 380); };
  const bump = (e, text) => { if (e.textContent === text) return; e.textContent = text; e.classList.remove("st-bump"); void e.offsetWidth; e.classList.add("st-bump"); }, number = n => Math.round(n).toLocaleString(document.documentElement.lang === "en" ? "en" : "de"), clock = s => { s = Math.max(0, s); const two = n => String(n).padStart(2, "0"); return s >= 3600 ? `${s / 3600 | 0}:${two((s / 60 | 0) % 60)}:${two(s % 60)}` : `${s / 60 | 0}:${two(s % 60)}`; };
  const api = { data() { }, event() { }, spin() { }, test() { const c = box.querySelector(".st-card, .st-frame"); if (c) { c.classList.remove("st-in"); void c.offsetWidth; c.classList.add("st-in"); } }, stop() { fit.disconnect(); for (const t of timers) clearTimeout(t); timers.clear(); } };

  ({
    alerts() {
      const waiting = []; let busy = false;
      const next = () => {
        const e = waiting.shift();
        if (!e) { busy = false; return; }
        busy = true;
        const a = look.types.find(a => a.type === e.type), text = make("div");
        // "{name} folgt jetzt!": the words of the user, the name of a stranger. Both become text and nothing else.
        for (const part of a.text.split(/(\{(?:name|amount|item)\})/)) if (part) text.append(part === "{name}" ? make("span", "st-name", e.name) : part === "{amount}" ? make("span", "st-name", number(e.amount)) : part === "{item}" ? e.item : part);
        if (e.text) text.append(make("small", "", e.text));
        const picture = a.image ? Object.assign(make("img"), { src: env.media(a.image), alt: "" }) : icon(STAGE_ICONS[e.type]), card = come(make("div", "st-card st-alert hat", picture, text));
        box.append(card);
        const heard = env.sound && stageSound(a.sound, look.volume / 100, env.media);
        later(() => go(card, () => { heard?.pause?.(); later(next, 250); }), look.seconds * 1000);
      };
      api.event = e => { const a = look.types.find(a => a.type === e.type); if (!a?.on || e.amount && e.amount < a.least) return; waiting.push(e); if (waiting.length > 100) waiting.shift(); if (!busy) next(); };
      api.test = () => api.event({ type: "follow", name: "Lena", amount: 0, item: "", text: "" });
    },
    goal() {
      const title = make("b"), count = make("b"), fill = make("i"), ring = look.style === "ring", card = make("div", `st-card hat ${ring ? "st-ring" : "st-goal"}`);
      title.textContent = look.title;
      if (ring) { card.innerHTML = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" stroke="#8885"/><circle class="run" cx="50" cy="50" r="44" pathLength="100" stroke-dasharray="100 200"/></svg>'; card.append(make("div", "", count, make("small", "", look.title))); }
      else card.append(make("div", "top", title, count), make("div", "st-bar", fill));
      box.append(card);
      api.data = d => {
        const part = Math.min(1, (d.now ?? 0) / look.goal);
        bump(count, d.now == null ? "–" : look.count ? `${number(d.now)} / ${number(look.goal)}` : Math.floor(part * 100) + " %");
        if (ring) card.querySelector(".run").style.strokeDashoffset = 100 - part * 100; else fill.style.transform = `scaleX(${part})`;
        card.classList.toggle("st-full", part >= 1);
      };
    },
    countdown() {
      const text = make("span"), time = make("b"), card = make("div", "st-card st-time", text, time); let began = 0, from = null;
      const tick = () => {
        const left = from == null ? null : Math.max(0, Math.ceil(from - (performance.now() - began) / 1000)), over = left === 0;
        card.hidden = left == null && look.idle; card.classList.toggle("over", over); text.hidden = over;
        text.textContent = look.text; const now = over ? look.end : clock(left ?? Math.round(look.minutes * 60)); if (time.textContent !== now) time.textContent = now;
        later(tick, left == null ? 1000 : 200);
      };
      api.data = d => { if (d.left != null && from == null) come(card); began = performance.now(); from = d.left; };
      box.append(card); api.data(data); tick();
    },
    counter() {
      const values = look.rows.map(() => make("b")), card = make("div", "st-card st-rows hat"); look.rows.forEach((r, i) => card.append(make("span", "", r.label), values[i])); box.append(card);
      api.data = d => values.forEach((v, i) => bump(v, number(d.values?.[i] ?? 0)));
    },
    last() {
      const rows = [["follower", "follow"], ["sub", "sub"], ["gift", "gift"]].filter(([k]) => look[k]).map(([k, sign]) => { const name = make("b", "st-name"), more = make("span", "st-soft"); return { k, name, more, row: make("div", "", icon(STAGE_ICONS[sign]), name, more) }; });
      const card = make("div", `st-card st-last hat ${look.style}`, ...rows.map(r => r.row)); box.append(card); let at = 0;
      api.data = d => { for (const { k, name, more } of rows) { const p = d[k]; if (name.textContent !== (p?.name ?? "–")) bump(name, p?.name ?? "–"); more.textContent = k === "gift" && p ? `${number(p.amount)}${p.item ? "× " + p.item : ""}` : ""; } };
      if (look.style === "turn" && rows.length > 1) { const turn = () => { rows.forEach((r, i) => { r.row.hidden = i !== at % rows.length; }); come(rows[at++ % rows.length].row); later(turn, look.seconds * 1000); }; turn(); }
    },
    wheel() {
      const n = look.rows.length, svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), S = (tag, at, parent = svg) => { const e = document.createElementNS(svg.namespaceURI, tag); for (const k in at) e.setAttribute(k, at[k]); parent.append(e); return e; }; let turned = 0;
      svg.setAttribute("viewBox", "0 0 400 400"); S("circle", { cx: 200, cy: 200, r: 190, fill: "#0c0c0f" }); const disc = S("g", { class: "st-disc" }), at = (a, r) => [200 + r * Math.sin(a), 200 - r * Math.cos(a)];
      look.rows.forEach((f, i) => {
        const [a, b] = [i, i + 1].map(k => 2 * Math.PI * k / n), color = f.color || `color-mix(in oklab, ${accent}, ${["#000 0%", "#000 42%", "#fff 22%"][n % 3 === 1 && i === n - 1 ? 2 : i % 3]})`;
        const p = S("path", { d: n === 1 ? "M200 18a182 182 0 1 1-.1 0Z" : `M200 200L${at(a, 182)}A182 182 0 ${b - a > Math.PI ? 1 : 0} 1 ${at(b, 182)}Z`, stroke: "#ffffff30", "stroke-width": 1.5 }, disc); p.style.fill = color;
        const t = S("text", { x: 372, y: 200, "text-anchor": "end", "dominant-baseline": "central", transform: `rotate(${(i + .5) * 360 / n - 90} 200 200)` }, disc); t.textContent = f.text; if (f.text.length > 12) t.setAttribute("textLength", 118), t.setAttribute("lengthAdjust", "spacingAndGlyphs");
      });
      S("circle", { cx: 200, cy: 200, r: 24, fill: "#fff" }); const hub = S("circle", { cx: 200, cy: 200, r: 15 }); hub.style.fill = accent; S("path", { d: "M182 4h36l-18 36Z", fill: "#fff", stroke: "#0008", "stroke-width": 2 });
      const wheel = make("div", "st-wheel"); wheel.append(svg); wheel.hidden = look.hide && !env.preview; box.append(wheel); let win;
      api.spin = to => {
        win?.remove(); win = null; for (const t of timers) clearTimeout(t); timers.clear(); if (wheel.hidden) { wheel.hidden = false; come(wheel); }
        // Lands somewhere inside the field, never on a line.
        const goal = 360 * 6 - (to + .5 + (Math.random() - .5) * .7) * 360 / n; turned += goal - ((turned % 360) + 360) % 360 + (goal < 0 ? 360 : 0);
        disc.style.transition = `transform ${look.seconds}s cubic-bezier(.12, .75, .12, 1)`; void svg.getBoundingClientRect(); disc.style.transform = `rotate(${turned}deg)`;
        later(() => { win = come(make("div", "st-card st-win", look.rows[to].text)); wheel.append(win); if (env.sound) stageSound("s:magic", .5); later(() => { win?.remove(); win = null; if (look.hide && !env.preview) { wheel.classList.remove("st-in"); wheel.classList.add("st-out"); later(() => { wheel.hidden = true; wheel.classList.remove("st-out"); }, 380); } }, 8000); }, look.seconds * 1000 + 150);
      };
      api.test = () => api.spin(Math.floor(Math.random() * n));
    },
    frame() { const f = make("div", `st-frame ${look.style}${look.move ? " move" : ""}`); f.style.setProperty("--wide", look.width + "px"); if (look.text) f.append(make("span", "", look.text)); box.append(f); },
    social() {
      let i = 0, card; const all = look.rows.filter(r => r.text);
      const turn = () => { if (!all.length) return; const r = all[i++ % all.length], next = () => { card = come(make("div", "st-card st-social hat", brand(r.site), make("b", "", r.text))); box.append(card); }; card ? go(card, next) : next(); if (all.length > 1) later(turn, look.seconds * 1000); };
      api.test = turn; turn();
    },
    poll() {
      const card = make("div", "st-card st-poll hat"), question = make("h3"), list = make("div"), total = make("span"), left = make("span"); card.append(question, list, make("footer", "", total, left)); box.append(card); let until = 0, rows = [], shown = "";
      api.data = d => {
        const open = d.on || d.done; if (open && card.hidden) come(card); card.hidden = !open && look.idle && !env.preview;
        const q = open ? d.question : look.question, answers = open ? d.answers : look.rows.map(r => r.text), votes = open ? d.votes : answers.map(() => 0), sum = votes.reduce((a, b) => a + b, 0), most = Math.max(...votes);
        if (shown !== JSON.stringify(answers)) { shown = JSON.stringify(answers); rows = answers.map((a, i) => { const bar = make("i"), n = make("span"); return { bar, n, row: make("div", "answer", bar, make("span", "", look.source === "chat" ? `${i + 1}  ${a}` : a), n) }; }); list.replaceChildren(...rows.map(r => r.row)); }
        question.textContent = q; rows.forEach((r, i) => { const part = sum ? votes[i] / sum : 0; r.bar.style.transform = `scaleX(${part})`; r.n.textContent = Math.round(part * 100) + " %"; r.row.classList.toggle("best", !!d.done && sum > 0 && votes[i] === most); });
        const en = document.documentElement.lang === "en"; total.textContent = `${number(sum)} ${en ? sum === 1 ? "vote" : "votes" : sum === 1 ? "Stimme" : "Stimmen"}${d.on && look.source === "chat" ? en ? " · write the number in the chat" : " · Schreib die Zahl in den Chat" : ""}`; until = d.on ? performance.now() + d.left * 1000 : 0; left.textContent = d.on ? clock(d.left) : "";
      };
      const tick = () => { if (until) left.textContent = clock(Math.ceil((until - performance.now()) / 1000)); later(tick, 500); }; tick();
    },
  })[kind]?.();
  if (kind !== "countdown") api.data(data ?? {});
  for (const c of box.querySelectorAll(".st-card, .st-frame")) come(c);
  return Object.assign(box, api);
}
