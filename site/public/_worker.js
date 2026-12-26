// Cloudflare Pages takes files up to 25 MiB, so publish.sh cuts the program into parts. This puts them back together while sending.
export default {
  async fetch(request, env, ctx) {
    const at = path => env.ASSETS.fetch(new URL(path, request.url));
    if (new URL(request.url).pathname !== "/s1xdeck-Setup.exe") return env.ASSETS.fetch(request);
    const { size, parts } = await (await at("/version.json")).json();
    const headers = { "Content-Type": "application/octet-stream", "Content-Disposition": 'attachment; filename="s1xdeck-Setup.exe"', "Content-Length": String(size), "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" };
    if (request.method === "HEAD") return new Response(null, { headers });
    const { readable, writable } = new FixedLengthStream(size);
    ctx.waitUntil((async () => {
      for (const part of parts) await (await at(part)).body.pipeTo(writable, { preventClose: true });
      await writable.close();
    })().catch(() => { })); // the visitor cancelled
    return new Response(readable, { headers });
  },
};
