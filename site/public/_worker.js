// Cloudflare Pages takes files up to 25 MiB and always sends a whole one. publish.sh cuts the program and the videos into parts, this puts them together again
// while sending. Of a video also only a piece: without that an iPhone does not play it, and nobody could jump forward.
export default {
  async fetch(request, env, ctx) {
    const at = path => env.ASSETS.fetch(new URL(path, request.url)), json = async path => (await at(path)).json(), path = new URL(request.url).pathname;
    if (path === "/s1xdeck-Setup.exe") return send(await json("/version.json"), { "Content-Type": "application/octet-stream", "Content-Disposition": 'attachment; filename="s1xdeck-Setup.exe"', "Cache-Control": "no-cache" });
    const video = (await json("/videos.json"))[path];
    if (!video) return env.ASSETS.fetch(request);
    const tag = `"${video.sha256.slice(0, 16)}"`, wanted = request.headers.get("If-Range") ?? tag, range = wanted === tag && /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") ?? "");
    const headers = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", ETag: tag, "Cache-Control": "public, max-age=3600" };
    if (!range || !range[1] && !range[2]) return send(video, headers);
    const from = range[1] ? +range[1] : Math.max(0, video.size - range[2]), to = range[1] && range[2] ? Math.min(+range[2], video.size - 1) : video.size - 1;
    if (from > to) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${video.size}` } });
    return send(video, { ...headers, "Content-Range": `bytes ${from}-${to}/${video.size}` }, from, to, 206);

    function send({ size, parts, each }, headers, from = 0, to = size - 1, status = 200) {
      const length = to - from + 1;
      headers = { ...headers, "Content-Length": String(length), "X-Content-Type-Options": "nosniff" };
      if (request.method === "HEAD") return new Response(null, { status, headers });
      const { readable, writable } = new FixedLengthStream(length);
      ctx.waitUntil((async () => {
        for (let i = Math.floor(from / each); i <= Math.floor(to / each); i++) {
          const start = Math.max(0, from - i * each), end = Math.min(each, to + 1 - i * each), part = await at(parts[i]);
          if (!start && (end === each || to === size - 1)) await part.body.pipeTo(writable, { preventClose: true });
          else { const w = writable.getWriter(); await w.write(new Uint8Array(await part.arrayBuffer(), start, Math.min(end, size - i * each) - start)); w.releaseLock(); }
        }
        await writable.close();
      })().catch(() => { })); // the visitor cancelled
      return new Response(readable, { status, headers });
    }
  },
};
