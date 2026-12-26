// What Wine cannot do: volume of Windows and of one program, microphones, start menu, temperature driver, memory.
// Usage: node test/windows.js <s1xdeck.exe>. Needs a real Windows with an output and a microphone, admin rights, and no running s1xdeck.
// It installs the driver PawnIO and changes the volume, so it is meant for the test machine of GitHub.
const assert = require("assert"), path = require("path"), { spawn, execSync } = require("child_process");
const { wait, ok, until, alive, run, key } = require("./env.js");

(async () => {
  spawn(path.resolve(process.argv[2]), ["--admin", "--driver", "--tray"]);
  await until(() => fetch("http://127.0.0.1:7619/").then(() => true, () => false), "s1xdeck startet", 90000); // the driver comes first
  await run(async me => {
    const s = () => me.state;
    console.log(JSON.stringify({ levels: s().levels, mic: s().mic, stats: s().stats, app: { ...s().app, links: undefined } }));
    assert.equal(s().app.driverProblem, "");
    assert.equal(s().app.driverMissing, false);
    ok("Treiber installiert. CPU-Temperatur hier:", s().stats.cpuTemp ?? "keine (virtueller PC)");

    // A program that plays, like Spotify.
    const wav = "C:\\Windows\\Media\\Ring01.wav", player = spawn("powershell", ["-NoProfile", "-Command", `(New-Object Media.SoundPlayer '${wav}').PlayLooping(); Start-Sleep 120`]);
    process.on("exit", () => player.kill());
    const app = "app:powershell", vol = (id, name, mode) => key(id, { type: "volume", name, mode });
    me.send({ t: "save", pages: [...me.hello.pages, { id: "T", name: "T", cols: 4, game: "", tiles: [vol("all", "master", "toggle"), vol("alldown", "master", "down"), vol("one", app, "toggle"),
      vol("up", app, "up"), vol("down", app, "down"), vol("none", "app:Nichts", "up"), key("mic", { type: "mic", mode: "toggle" })] }] });
    await until(() => app in s().levels && "master" in s().levels, "Windows-Mixer");
    // What Windows itself reports a moment later, not what the button hoped for.
    const press = async id => { me.send({ t: "press", id }); await wait(4300); return s().levels; };
    const { master, [app]: one } = s().levels;
    let now = await press("down");
    assert.deepEqual([now[app], now.master], [one - 5, master], "nur das Programm wird leiser");
    now = await press("up");
    assert.equal(now[app], one);
    now = await press("one");
    assert.deepEqual([now[app], now.master], [0, master], "Programm ganz aus");
    now = await press("one");
    assert.equal(now[app], one, "wieder da");
    now = await press("all");
    assert.deepEqual([now.master, now[app]], [0, one], "PC ganz aus");
    now = await press("all");
    assert(Math.abs(now.master - master) <= 1, "PC wieder da");
    me.toasts = [];
    await press("none");
    assert.match(me.toasts.join(), /macht gerade keinen Ton/);
    ok(`Ein Programm einzeln lauter, leiser, ganz aus und zurück (${one} %), der PC ebenso (${master} %)`);

    assert.equal(s().mic, true);
    await press("mic");
    assert.equal(s().mic, false);
    await press("mic");
    assert.equal(s().mic, true);
    ok("Mikro überall stumm und wieder an");

    me.send({ t: "apps" });
    await until(() => me.apps, "Startmenü");
    assert(me.apps.list.length > 5);
    const pick = me.apps.list.filter(a => a.path.endsWith(".lnk"));
    let icons = 0;
    for (const a of pick.slice(0, 8)) {
      delete me.icon;
      me.send({ t: "icon", path: a.path });
      await until(() => me.icon, "Symbol " + a.name);
      if (me.icon.file) icons++;
    }
    assert(icons > 3, icons + " Symbole");
    ok(`${me.apps.list.length} Programme im Startmenü gefunden, ${icons} von ${Math.min(8, pick.length)} Symbolen gelesen`);

    await wait(25000); // it gives memory back after a while
    console.log("Speicher (Arbeitsspeicher / privat, MB):", execSync(`powershell -NoProfile -Command "Get-Process s1xdeck | % { [int]($_.WorkingSet64/1MB); [int]($_.PrivateMemorySize64/1MB) }"`).toString().trim().replace(/\s+/g, " / "));
    me.send({ t: "quit" });
    await until(() => !alive(), "beendet sich");
    ok("Beendet");
  });
})();
