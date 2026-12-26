// The display with numbers, for the stream and for the preview in the settings. Drawn like the one on the screen of the PC (Taskbar.cs), so all three look the same.
document.head.append(Object.assign(document.createElement("style"), { textContent: `
  .nums { --strong: 1; display: inline-flex; align-items: center; gap: var(--gap); box-sizing: border-box; max-width: 100%; padding: .42em max(.8em, calc(var(--round) * .6)); border-radius: var(--round); font: 600 1em/1.24 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; color: var(--ink, #fff); opacity: var(--strong); font-variant-numeric: tabular-nums; white-space: nowrap; text-align: left; }
  .nums.column { flex-direction: column; align-items: flex-start; gap: calc(var(--gap) * .6 + .1em); }
  .nums.plain { padding: .1em .3em; text-shadow: 0 0 3px #000, 0 1px 3px #000, 0 2px 8px #000c; }
  .nums.plain svg { filter: drop-shadow(0 1px 2px #000); }
  .nums.dark { background: #0c0c0fd0; } .nums.light { background: #fafafcee; color: var(--ink, #1c1c1e); } .nums.color { background: var(--fill); color: var(--ink, var(--on, #fff)); }
  .nums.glass { background: #ffffff2e; box-shadow: inset 0 0 0 1px #ffffff5a; } .nums.outline { box-shadow: inset 0 0 0 .14em var(--fill); text-shadow: 0 0 3px #000, 0 1px 3px #000; }
  .nums .one { display: flex; align-items: center; gap: .32em; min-width: 0; }
  .nums .one svg { flex: none; width: 1.35em; height: 1.35em; fill: none; stroke: var(--signs, currentColor); stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
  .nums .one b { font-weight: inherit; max-width: 16em; overflow: hidden; text-overflow: ellipsis; }
  .nums .hot, .nums .hot svg { color: var(--alert); stroke: var(--alert); } .nums.color .hot, .nums.color .hot svg { color: inherit; stroke: currentColor; }
  .nums.cap { position: relative; margin: .75em 0 0 .45em; } .nums.cap::before { content: ""; position: absolute; left: -.55em; top: -.8em; width: 1.6em; height: 1.2em; background: url(/hat.svg) center / contain no-repeat; transform: rotate(-16deg); }
  .nums .faint { opacity: .65; }
  .nums .is-live svg, .nums .is-rec svg { animation: numslive 1.6s ease-in-out infinite; } @keyframes numslive { 50% { opacity: .35; } }
  .nums .named { flex-direction: column; align-items: stretch; gap: 0; } .nums .named small, .nums .line small { font-size: .78em; font-weight: 500; opacity: .68; }
  .nums .load { height: .14em; margin-top: .14em; min-width: 2.4em; border-radius: 1em; background: #8888; overflow: hidden; } .nums .load i { display: block; height: 100%; background: currentColor; opacity: .8; }` }));

const SIGNS = {
  phones: '<rect x="6.5" y="2" width="11" height="20" rx="2.6"/><path d="M11 18.5h2"/>', rec: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="4" fill="currentColor"/>',
  live: '<circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M15.9 7.4a6 6 0 0 1 0 9.2M8.1 16.6a6 6 0 0 1 0-9.2M18.4 4.3a10 10 0 0 1 0 15.4M5.6 19.7a10 10 0 0 1 0-15.4"/>',
  timer: '<circle cx="12" cy="14" r="8"/><path d="m12 14 3-3M9.5 2h5M12 2v4"/>', clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3.5 2"/>', net: '<path d="M7.5 4v15M3 14.5 7.5 19l4.5-4.5M16.5 20V5M12 9.5 16.5 5 21 9.5"/>',
  lost: '<rect x="2.5" y="4" width="19" height="16" rx="2.4"/><path d="m8.5 9 7 6M15.5 9l-7 6"/>', cpu: '<rect x="5" y="5" width="14" height="14" rx="2.2"/><rect x="9.2" y="9.2" width="5.6" height="5.6" rx=".8"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  gpu: '<rect x="2" y="6" width="20" height="11" rx="2"/><circle cx="14.8" cy="11.5" r="3.3"/><path d="M6 9.5v4M5 17v3.5"/>', ram: '<rect x="2" y="7" width="20" height="9.5" rx="1.6"/><path d="M7 10.4v2.7M12 10.4v2.7M17 10.4v2.7M6 16.5v3M10 16.5v3M14 16.5v3M18 16.5v3"/>',
  volume: '<path d="M11 5 6.5 9H3v6h3.5L11 19Z"/><path d="M15.5 9a4 4 0 0 1 0 6M18.5 6a8 8 0 0 1 0 12"/>', volumeoff: '<path d="M11 5 6.5 9H3v6h3.5L11 19Z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  mic: '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7"/>', micoff: '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7M3.5 3.5l17 17"/>',
  game: '<rect x="2" y="6.5" width="20" height="11.5" rx="5.5"/><path d="M6.2 12.2h4M8.2 10.2v4M15.4 13.8v.01M17.8 10.8v.01"/>', song: '<path d="M9 18V5.5L20 3v12.5"/><circle cx="6.3" cy="18" r="2.7"/><circle cx="17.3" cy="15.5" r="2.7"/>',
  claude: '<rect x="4" y="8" width="16" height="12" rx="2.6"/><path d="M12 8V4H9M9 13v2M15 13v2M1.6 14H4M20 14h2.4"/>',
};
SIGNS.play = SIGNS.game; SIGNS.until = SIGNS.clock;

/** parts: [{ kind, word, value, load, alert, on, seconds }], bar: the design, accent: the color of the deck. Returns the display, tick() lets its times run on. */
function numbersCard(parts, bar, accent, winter) {
  const make = (tag, cls, text = "") => Object.assign(document.createElement(tag), { className: cls, textContent: text }), started = performance.now(), run = [];
  const fill = bar.fill || accent || "#c4122b", [r, g, b] = [1, 3, 5].map(i => parseInt(fill.slice(i, i + 2), 16)), box = make("div", `nums ${bar.look}${bar.column ? " column" : ""}`);
  box.style.cssText = `--gap:${bar.gap / 16}em;--round:${bar.round / 16}em;--strong:${bar.strong / 100};--fill:${fill};--on:${r * .3 + g * .59 + b * .11 > 158 ? "#000" : "#fff"};--alert:color-mix(in srgb, ${accent || "#c4122b"}, ${bar.look === "light" ? "#000 0%" : "#fff 35%"})`;
  if (winter && winter !== "off") box.classList.add("cap");
  if (bar.color) box.style.setProperty("--ink", bar.color);
  if (bar.symbols) box.style.setProperty("--signs", bar.symbols);
  if (bar.font) box.style.fontFamily = `"${bar.font}", "Segoe UI", system-ui, sans-serif`;
  for (const p of parts) {
    const signs = bar.icons || ["phones", "volume", "mic"].includes(p.kind), one = make("div", `one is-${p.kind}${p.alert ? " hot" : ""}${p.on === false ? " faint" : ""}${signs ? "" : bar.oneLine ? " line" : " named"}`), value = make("b", "", bar.icons && !bar.numbers ? "" : p.value);
    if (signs) one.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 24 24" aria-hidden="true">${SIGNS[p.kind + (p.alert && ["volume", "mic"].includes(p.kind) ? "off" : "")] ?? SIGNS.claude}</svg>`);
    else one.append(make("small", "", p.word));
    if (value.textContent) one.append(value);
    if (!signs && !bar.oneLine && p.load != null) { const load = make("div", "load"), full = make("i", ""); full.style.width = Math.min(100, p.load) + "%"; load.append(full); one.append(load); }
    if (p.seconds != null && value.textContent) run.push([value, p]);
    box.append(one);
  }
  box.tick = () => {
    for (const [e, p] of run) {
      const s = Math.max(0, Math.floor(p.seconds + (p.kind === "timer" ? -1 : 1) * (performance.now() - started) / 1000)), two = n => String(n).padStart(2, "0"), text = p.kind === "timer" && s < 3600 ? `${s / 60 | 0}:${two(s % 60)}` : `${s / 3600 | 0}:${two((s / 60 | 0) % 60)}:${two(s % 60)}`;
      if (e.textContent !== text) e.textContent = text;
    }
  };
  box.tick();
  return box;
}
