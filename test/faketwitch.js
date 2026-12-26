// A Twitch that is only made up: signing in with a code, the requests s1xdeck makes, and the events. Shapes as in https://dev.twitch.tv/docs.
const http = require("http"), path = require("path"), { wsServer } = require(path.join(path.dirname(require.resolve("playwright-core/package.json", { paths: [require.resolve("playwright")] })), "lib/utilsBundle.js"));
module.exports = (port = 7703) => {
  // asked: [how, path, body] of everything that came. tokens: how many keys were handed out. refuse: { path: [status, message] }
  const me = { asked: [], orders: [], confirmed: false, valid: "", refresh: "", tokens: 0, refuse: {}, live: null, partner: "affiliate", title: "Alter Titel", game: "1", settings: { slow_mode: false, slow_mode_wait_time: null, follower_mode: false, follower_mode_duration: null, subscriber_mode: false, emote_mode: false }, followers: 41, subs: 3, poll: null, guess: null, sockets: new Set() };
  const users = { tester: { id: "77", login: "tester", display_name: "Tester" }, freund: { id: "88", login: "freund", display_name: "Freund" }, zu: { id: "99", login: "zu", display_name: "Zu" } }, names = { 1: "Just Chatting", 2: "Fortnite", 3: "Fortune & Co" };
  const hand = () => { me.tokens++; me.valid = "zugang-geheim-" + me.tokens; me.refresh = "erneuern-geheim-" + me.tokens; return { access_token: me.valid, refresh_token: me.refresh, expires_in: 14000, scope: [], token_type: "bearer" }; };
  const list = (...data) => [200, { data }], done = [204, null];
  const answers = {
    "POST /device": f => f.client_id === "a".repeat(30) ? [200, { device_code: "geraet", expires_in: 60, interval: 1, user_code: "ABCD-EFGH", verification_uri: "https://www.twitch.tv/activate?device-code=ABCDEFGH" }] : [400, { status: 400, message: "invalid client" }],
    "POST /token": f => f.grant_type === "refresh_token" ? f.refresh_token === me.refresh ? [200, hand()] : [400, { status: 400, message: "Invalid refresh token" }] : me.confirmed ? [200, hand()] : [400, { status: 400, message: "authorization_pending" }],
    "POST /revoke": () => { me.valid = ""; return [200, null]; }, "GET /validate": () => [200, {}],
    "GET /users": (b, q) => list(...(q.get("login") ? [users[q.get("login")]] : [{ ...users.tester, broadcaster_type: me.partner }]).filter(Boolean)),
    "GET /streams": () => me.live ? list({ viewer_count: me.live, title: me.title, game_id: me.game, game_name: names[me.game], started_at: "2026-01-01T00:00:00Z" }) : list(),
    "GET /streams/followed": () => list({ user_login: "freund", user_name: "Freund", game_name: "Fortnite", viewer_count: 12 }),
    "GET /channels": () => list({ title: me.title, game_id: me.game, game_name: names[me.game] }), "PATCH /channels": b => { me.title = b.title ?? me.title; me.game = b.game_id ?? me.game; return done; },
    "GET /channels/followers": () => [200, { total: me.followers, data: [] }], "GET /subscriptions": () => me.partner ? [200, { total: me.subs, data: [] }] : [400, { message: "not a partner" }],
    "GET /search/categories": (b, q) => list(...Object.entries(names).filter(([, n]) => n.toLowerCase().includes(q.get("query").toLowerCase())).map(([id, name]) => ({ id, name }))),
    "GET /chat/settings": () => list(me.settings), "PATCH /chat/settings": b => { Object.assign(me.settings, b); return list(me.settings); },
    "POST /streams/markers": () => me.live ? list({ id: "m", position_seconds: 3723 }) : [404, { message: "not live" }],
    "POST /polls": b => { if (!me.partner) return [403, { message: "not a partner or affiliate" }]; me.poll = { id: "p1", ...b }; return list({ id: "p1", ...b }); }, "PATCH /polls": () => { me.poll = null; return list({ id: "p1" }); },
    "POST /predictions": b => { me.guess = b; return list({ id: "g1", title: b.title, outcomes: b.outcomes.map((o, i) => ({ id: "o" + i, title: o.title })) }); }, "PATCH /predictions": b => { me.guess = b; return list({ id: "g1" }); },
    "POST /raids": (b, q) => q.get("to_broadcaster_id") === "99" ? [400, { message: "does not accept raids" }] : list({ created_at: "" }), "DELETE /raids": () => done, "POST /chat/shoutouts": () => me.live ? done : [400, { message: "not live" }],
    "POST /channels/commercial": b => list({ length: b.length, message: "", retry_after: 480 }), "DELETE /moderation/chat": () => done, "POST /chat/messages": b => list(b.message === "doppelt" ? { message_id: "", is_sent: false, drop_reason: { code: "msg_duplicate", message: "same" } } : { message_id: "1", is_sent: true, drop_reason: null }),
    "POST /eventsub/subscriptions": b => { me.orders.push(b); return b.type === "channel.cheer" && !me.partner ? [403, { message: "no" }] : [202, { data: [] }]; },
  };
  const server = http.createServer((q, r) => {
    let text = ""; q.on("data", d => { text += d; }); q.on("end", () => {
      const url = new URL(q.url, "http://x"), way = `${q.method} ${url.pathname}`, own = /^\/(device|token|revoke|validate)$/.test(url.pathname), body = own ? Object.fromEntries(new URLSearchParams(text)) : text ? JSON.parse(text) : {};
      if (url.pathname !== "/eventsub/subscriptions" && q.method !== "GET" && !own) me.asked.push([q.method, url.pathname + url.search, body]);
      const [status, answer] = !own && (q.headers.authorization !== "Bearer " + me.valid || q.headers["client-id"] !== "a".repeat(30)) ? [401, { message: "Invalid OAuth token" }] : me.refuse[way] ?? answers[way]?.(body, url.searchParams) ?? [404, { message: "gibt es nicht: " + way }];
      r.statusCode = status; r.setHeader("content-type", "application/json"); r.end(answer && JSON.stringify(answer));
    });
  });
  const events = new wsServer({ server, path: "/ws" }), send = (ws, type, payload, id = Math.random() + "", more = {}) => ws.send(JSON.stringify({ metadata: { message_id: id, message_type: type, message_timestamp: "", ...more }, payload }));
  events.on("connection", ws => { me.sockets.add(ws); ws.on("close", () => me.sockets.delete(ws)); send(ws, "session_welcome", { session: { id: "s" + me.sockets.size, status: "connected", keepalive_timeout_seconds: 30, reconnect_url: null } }); });
  me.happen = (type, event, id) => { for (const ws of me.sockets) send(ws, "notification", { subscription: { type }, event }, id, { subscription_type: type, subscription_version: "1" }); };
  me.move = () => { for (const ws of me.sockets) { send(ws, "session_reconnect", { session: { id: "x", status: "reconnecting", reconnect_url: `ws://127.0.0.1:${port}/ws?umzug` } }); } };
  me.close = () => { for (const ws of me.sockets) ws.terminate(); server.close(); server.closeAllConnections(); };
  me.start = () => new Promise(done => server.listen(port, "127.0.0.1", done));
  return me;
};
