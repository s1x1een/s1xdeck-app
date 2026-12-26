// The real Claude Code asks for permission, the phone answers once with yes and once with no.
// Usage: node test/claude.js <lan-ip>. Needs a signed-in "claude" command and uses a little of your Claude quota. "Claude verbinden" must be off.
const { chromium, devices } = require("playwright"), assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), { spawn } = require("child_process");
const { data, config, wait, ok, run } = require("./env.js"), settings = path.join(data, "../../../.claude/settings.json");
const read = () => fs.existsSync(settings) ? JSON.parse(fs.readFileSync(settings, "utf8")) : {}, hooks = s => s.hooks?.PermissionRequest ?? [];

run(async pc => {
  assert(!pc.state.app.claude, "Erst in s1xdeck unter Einstellungen Claude trennen.");
  const before = read(), b = await chromium.launch({ args: ["--no-proxy-server"] }), phone = await (await b.newContext({ ...devices["Pixel 7"], locale: "de-DE" })).newPage();
  phone.setDefaultTimeout(40000);
  await phone.goto(`http://${process.argv[2]}:7619/?t=${config().Token}`);
  await phone.click("#settings");
  await phone.click("#panel nav >> text=Claude Code");
  await phone.click("text=Claude verbinden");
  try {
    await phone.waitForSelector("text=Trennen");
    const hook = hooks(read()).at(-1);
    await phone.click("text=Schließen");
    for (const allow of [true, false]) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "s1xdeck-"));
      fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ hooks: { PermissionRequest: [hook] } }));
      const claude = spawn("claude", ["-p", "Create an empty file with exactly this one Bash command: touch erlaubt.txt . If it is denied, stop.",
        "--model", "haiku", "--settings", path.join(dir, "settings.json"), "--permission-mode", "default", "--strict-mcp-config"], { cwd: dir, stdio: ["ignore", "pipe", "inherit"] });
      let said = "";
      claude.stdout.on("data", d => said += d);
      const done = new Promise(r => claude.on("close", r));
      await Promise.race([phone.waitForSelector("#ask[open]"), done.then(() => { throw new Error("Claude hat nicht gefragt: " + said); })]);
      assert.match(await phone.textContent("#askinput"), /touch erlaubt\.txt/);
      assert(await phone.locator("#allow").isDisabled(), "nicht aus Versehen antippbar");
      await wait(800);
      await phone.click(allow ? "#allow" : "#deny");
      await phone.waitForSelector("#ask", { state: "hidden" });
      await done;
      assert.equal(fs.existsSync(path.join(dir, "erlaubt.txt")), allow, said);
      fs.rmSync(dir, { recursive: true });
      ok(allow ? "Erlaubt: Claude legt die Datei an" : "Abgelehnt: Claude legt keine Datei an");
    }
  } finally { pc.send({ t: "hook", on: false }); await wait(500); }
  assert.deepEqual(hooks(read()), hooks(before));
  assert.deepEqual({ ...read(), hooks: 0 }, { ...before, hooks: 0 });
  await b.close();
  ok("Getrennt, die eigenen Claude-Einstellungen sind unverändert");
});
