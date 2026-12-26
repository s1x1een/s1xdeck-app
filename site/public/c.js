"use strict";
// Leads from the QR code to the PC in the own network: https://s1xdeck.pages.dev/c#192.168.178.20:7619/123456
addEventListener("DOMContentLoaded", () => {
  const de = navigator.language.startsWith("de"), $ = id => document.getElementById(id);
  document.documentElement.lang = de ? "de" : "en";
  // Only addresses inside a home network, so this page can never send someone to a stranger.
  const m = /^#((?:10|192\.168|172\.(?:1[6-9]|2\d|3[01]))(?:\.\d{1,3}){1,3}):7619\/(\d{6})$/.exec(location.hash), ok = m && m[1].split(".").length === 4;
  const show = (id, text, href) => { $(id).hidden = false; $(id).textContent = text; if (href) $(id).href = href; };
  if (!ok) {
    $("titel").textContent = de ? "Dieser QR-Code ist nicht vollständig." : "This QR code is not complete.";
    $("text").textContent = de ? "Zeig am PC in s1xdeck den Code noch einmal an und scanne ihn neu." : "Show the code in s1xdeck on the PC again and scan it once more.";
    return;
  }
  const pc = `http://${m[1]}:7619/?c=${m[2]}`;
  if (!/Android/.test(navigator.userAgent)) return location.replace(pc);
  $("titel").textContent = de ? "Mit deinem PC verbinden" : "Connect to your PC";
  $("text").textContent = de ? "Hast du die App schon? Dann öffne sie. Sonst lade sie und scanne den Code danach noch einmal." : "Do you have the app already? Then open it. Otherwise get it and scan the code again afterwards.";
  show("app", de ? "App öffnen" : "Open the app", `intent://connect#${m[1]}:7619/${m[2]}#Intent;scheme=s1xdeck;package=de.s1x.deck;end`);
  show("laden", de ? "App laden" : "Get the app");
  show("browser", de ? "Ohne App im Browser" : "Without the app, in the browser", pc);
});
