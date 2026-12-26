"use strict";
const HERE = "http://127.0.0.1:7619", path = new URLSearchParams(location.search).get("o") ?? "";
addEventListener("DOMContentLoaded", () => {
  Object.assign(document.documentElement.style, { height: "100%", background: "transparent" }); Object.assign(document.body.style, { margin: 0, height: "100%", overflow: "hidden", background: "transparent" });
  // Only what s1xdeck has for a stream, nothing else on this PC.
  if (!/^\/(overlay|song|numbers|lyrics|o\/[a-z]+-[0-9a-f]{6})$/.test(path)) return;
  // s1xdeck may start later than the stream program. An error page would stand in the picture until then.
  const look = async () => {
    try { await fetch(HERE + "/icon.png", { mode: "no-cors", cache: "no-store" }); } catch { return setTimeout(look, 3000); }
    const f = document.createElement("iframe"); f.src = HERE + path; f.allow = "autoplay; local-network-access"; Object.assign(f.style, { border: 0, width: "100%", height: "100%", display: "block", colorScheme: "normal" }); document.body.append(f);
  };
  look();
});
