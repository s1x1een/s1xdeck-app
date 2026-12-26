// The card with the running song, for the stream and for the preview in the settings. Styles are here, so both look the same.
document.head.append(Object.assign(document.createElement("style"), { textContent: `
  .song { display: inline-flex; align-items: center; gap: .7em; box-sizing: border-box; max-width: 100%; padding: .5em; font: 600 1em/1.25 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; color: #fff; text-align: left; border-radius: .7em; transition: opacity .5s; }
  .song.dark { background: #0b0b0ee0; }
  .song.color { background: var(--songcolor, #c4122b); }
  .song.plain { padding: .2em; text-shadow: 0 0 3px #000, 0 1px 3px #000, 0 2px 8px #000c; }
  .song.below { flex-direction: column; align-items: stretch; width: 11em; }
  .song.off { opacity: 0; }
  .song img { display: block; width: 3.5em; aspect-ratio: 1; object-fit: cover; border-radius: .4em; flex: none; }
  .song.below img { width: 100%; }
  .song .words { min-width: 0; flex: 1; padding-right: .3em; }
  .song:not(.below) .words { width: 11em; }
  .song b, .song .artist { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .song b { font-weight: 750; }
  .song .artist { font-size: .8em; opacity: .85; }
  .song .run { display: flex; align-items: center; gap: .5em; margin-top: .35em; font-size: .62em; font-variant-numeric: tabular-nums; }
  .song .bar { flex: 1; height: .4em; border-radius: 1em; background: #ffffff40; overflow: hidden; }
  .song .bar i { display: block; height: 100%; width: 100%; background: #fff; transform-origin: left; border-radius: inherit; }
  .song.winter { position: relative; margin: .75em 0 1.1em .45em; }
  .song.winter > :not(.deco) { position: relative; z-index: 1; }
  .song .deco { position: absolute; pointer-events: none; }
  .song .flakes { inset: 0; overflow: hidden; border-radius: inherit; }
  .song.plain .flakes { display: none; }
  .song .flakes::before { content: ""; position: absolute; inset: 0 0 auto; z-index: 1; height: .78em; background: url(/cap.svg) 0 0 / auto .84em repeat-x; }
  .song .flakes::after { content: ""; position: absolute; inset: 0 0 auto; height: calc(100% + 9em); background: url(/snow.svg) 0 0 / 9em; opacity: .55; transform: translateY(-9em); }
  .song.snow .flakes::after { animation: songsnow 15s linear infinite; }
  @keyframes songsnow { to { transform: none; } }
  .song .hat { z-index: 2; left: -.62em; top: -.85em; width: 1.75em; height: 1.31em; background: url(/hat.svg) center / contain no-repeat; transform: rotate(-16deg); }
  .song .lights { top: calc(100% - .04em); left: .6em; width: calc(100% - 1.2em); width: round(down, 100% - 1.2em, 1.5em); height: 1.2em; background: url(/lights.svg) 0 0 / 6em repeat-x; }
  .song.snow .lights { animation: songlights 6s steps(4) infinite; }
  @keyframes songlights { to { background-position-x: -6em; } }` }));

/** song: { title, artist, on, at, length, picture }, src: address of the picture, winter: "snow", "still" or "off". Returns the card, card.tick() moves the time on. */
function songCard(song, look, color, src, winter) {
  const make = (tag, cls, text = "") => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  const card = make("div", `song ${look.look} ${look.layout}` + (look.hidePaused && !song.on ? " off" : "")), words = make("div", "words"), started = performance.now();
  if (color) card.style.setProperty("--songcolor", color);
  if (look.cover && src) card.append(Object.assign(new Image(), { src, alt: "" }));
  if (look.title) words.append(make("b", "", song.title));
  if (look.artist && song.artist) words.append(make("span", "artist", song.artist));
  const time = make("span", ""), fill = make("i", ""), bar = make("div", "bar"), run = make("div", "run");
  bar.append(fill);
  if (song.length && look.bar) run.append(bar);
  if (song.length && look.time) run.append(time);
  if (run.children.length) words.append(run);
  if (words.children.length) card.append(words);
  if (winter !== "off") { card.classList.add("winter", winter); card.append(...["flakes", "hat", "lights"].map(c => make("div", "deco " + c))); }
  const clock = s => `${s / 60 | 0}:${String((s | 0) % 60).padStart(2, "0")}`;
  card.tick = () => {
    const at = Math.min(song.length, song.at + (song.on ? (performance.now() - started) / 1000 : 0));
    fill.style.transform = `scaleX(${song.length ? at / song.length : 0})`;
    time.textContent = look.time === "both" ? `${clock(at)} / ${clock(song.length)}` : "-" + clock(Math.ceil(song.length - at));
  };
  card.tick();
  return card;
}
