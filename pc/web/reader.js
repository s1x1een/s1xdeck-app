// Runs in the chat window of s1xdeck, only on YouTube and TikTok, not on the sign-in page of Google.
// It passes on the messages that stand on the page, nothing else.
(() => {
  "use strict";
  if (!/(^|\.)(youtube|tiktok)\.com$|^127\.0\.0\.1$/.test(location.hostname) || window.top !== window) return;
  const post = m => window.chrome.webview.postMessage(m), site = window.s1xdeckSite;
  const [item, name, text] = {
    youtube: ["yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer", "#author-name", "#message"],
    tiktok: ['[data-e2e="chat-message"]', '[data-e2e="message-owner-name"]', '.live-shared-ui-chat-list-chat-message-comment, [class*="-DivComment"], .break-words.align-middle'],
  }[site];

  /** Text and small pictures (emojis) in the order they stand there. */
  function parts(e) {
    const list = [];
    for (const n of e.childNodes) {
      if (n.nodeType === 3) list.push(n.data);
      else if (n.tagName === "IMG") list.push(/^https:/.test(n.src) ? { src: n.src, alt: n.alt || "" } : n.alt || "");
      else if (n.nodeType === 1) list.push(...parts(n));
    }
    return list.filter(p => typeof p !== "string" || p.trim());
  }

  const known = new Set(), last = new WeakMap(); // pages reuse their elements for other messages while scrolling
  let ready = false;
  function look() {
    for (const v of document.querySelectorAll("video")) v.pause(); // only the chat is needed
    if (!ready && document.querySelector("yt-live-chat-item-list-renderer, " + item)) { ready = true; post({ ready }); }
    for (const e of document.querySelectorAll(item)) {
      const who = e.querySelector(name)?.textContent.trim(), said = e.querySelector(text);
      if (!who || !said) continue;
      const content = parts(said), row = e.id || e.closest("[data-index]")?.dataset.index, key = `${row}|${who}|${JSON.stringify(content)}`;
      if (!content.length || last.get(e) === key || row != null && known.has(key)) continue;
      last.set(e, key);
      known.add(key);
      if (known.size > 500) known.delete(known.values().next().value);
      post({ name: who, parts: content, mark: e.id || "" });
    }
  }
  setInterval(look, 400);

  /** Opens what the page offers for one person, because the user asked for it. What happens there, the user clicks. Without a name: back to the newest message. */
  let scrolled;
  window.s1xdeckShow = (who, mark) => {
    if (!who) { if (scrolled) scrolled.scrollTop = scrolled.scrollHeight; return true; }
    const all = [...document.querySelectorAll(item)].filter(e => e.querySelector(name)?.textContent.trim() === who), e = all.find(e => mark && e.id === mark) ?? all.at(-1);
    if (!e) return false;
    for (scrolled = e.parentElement; scrolled && !(scrolled.scrollHeight > scrolled.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(scrolled).overflowY)); scrolled = scrolled.parentElement);
    e.scrollIntoView({ block: "center" });
    (site === "youtube" ? e.querySelector("#menu button") : e.querySelector(name))?.click();
    return true;
  };

  // The page of a YouTube stream: which video is live?
  if (site === "youtube" && !location.pathname.startsWith("/live_chat")) {
    let tries = 0;
    const search = setInterval(() => {
      const v = window.ytInitialPlayerResponse?.videoDetails;
      if (v?.isLive) post({ video: v.videoId });
      if (v || ++tries > 20) clearInterval(search);
    }, 500);
  }
})();
