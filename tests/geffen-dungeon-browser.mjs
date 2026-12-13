import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

await mkdir("test-results", {recursive:true});
const server = spawn("python3", ["serve_local.py", "--no-browser", "--port", "0"], {
  cwd: fileURLToPath(new URL("../", import.meta.url)),
});
let browser;
try {
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Local server did not start")), 10000);
    server.stdout.on("data", chunk => {
      const url = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
      if (url) { clearTimeout(timer); resolve(url); }
    });
    server.once("error", error => { clearTimeout(timer); reject(error); });
  });
  const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  browser = await chromium.launch({
    ...(existsSync(chrome) ? { executablePath: chrome } : {}),
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 }, locale: "zh-TW", serviceWorkers: "block",
  });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const source = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
  await page.route("**/build/main-B5fPZH1M.js", route => route.fulfill({
    contentType: "text/javascript", body: source + `
      window.geffenTest = { We, EG, Ff, PARTY_STAGES, d, OI, II, io, st, Zi, An, cl, hide:()=>Gt.hide(),
        world:()=>W, Ym, qi, Ae, YG };
    `,
  }));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.geffenTest && document.querySelector("#sp-play")?.disabled === false, null, { timeout: 120000 });
  const setup = await page.evaluate(async () => {
    const t = window.geffenTest;
    t.hide();
    const char = { ...t.OI("knight"), id:"geffen-test", slot:0, name:"測試角色", job:"knight", level:55, jobLevel:50,
      promotion:"knight", look:{gender:"m",hair:1,hairColor:0,cloth:0}, record:t.II(), createdAt:Date.now(), mvpsDefeated:["baphomet"] };
    t.io(char);
    const index = t.We.findIndex(stage => stage.id === "geffen_dungeon");
    const stage = t.We[index];
    const gates = [[[],460], [["dark_lord"],460], [["baphomet"],459], [["baphomet"],460]]
      .map(([mvpsDefeated, gs]) => t.Ff({ ...char, mvpsDefeated }, gs).includes(index));
    t.EG(t.st(char.id), () => {});
    const card = document.querySelector('#stg-list [data-i="' + index + '"]');
    const previous = t.We[card.previousElementSibling.dataset.i];
    card.click();
    document.querySelector("#stg-list .sel").scrollIntoView({block:"center"});
    const detail = document.querySelector("#stg-detail").textContent;
    const banner = new Image();
    banner.src = "assets/stages/geffen_dungeon.jpg";
    await banner.decode();
    const actors = [...stage.monsters,...stage.minis.map(m=>m.id),stage.mvp.id];
    for (const id of actors) {
      if (!t.qi[id]?.length || t.qi[id].some(entry => !t.Ae[entry.id])) throw Error("Missing gear for " + id);
    }
    return {gates, previous:previous.id, prereq:t.Ym(char,index,460).needMvp.id,
      solo:!t.PARTY_STAGES.includes(stage.id), name:stage.name, detail, blocked:document.querySelector("#stg-go").disabled,
      record:t.We[t.YG({mvpsDefeated:["baphomet","doppelganger"]})-1]?.id};
  });
  assert.deepEqual(setup.gates, [false, false, false, true]);
  assert.equal(setup.previous, "labyrinth");
  assert.equal(setup.prereq, "labyrinth");
  assert.equal(setup.record, "geffen_dungeon");
  assert.equal(setup.name, "吉芬地下密穴 2 樓");
  assert.ok(setup.solo && setup.blocked);
  for (const name of ["夢魘領主", "雄壯小惡魔", "死靈"]) assert.ok(setup.detail.includes(name), name);
  await page.screenshot({path:"test-results/geffen-picker.png"});
  const start = await page.evaluate(async () => {
    const t = window.geffenTest;
    document.querySelector("#stg-close").click();
    t.enter = async save => {
      await t.Zi(t.st("geffen-test"), save, { ...t.An, bank:1, bossUp:1 }, "geffen_dungeon");
      const w = t.world();
      await w.world3d.whenReady();
      w.god = true;
      w.events.onDrop = () => { w.state = "playing"; };
      w.walk.updateFlow(w.player.x, w.player.y);
      return w;
    };
    const w = await t.enter();
    const {x,y} = w.player;
    return {map:w.map.name, bgm:w.script.bgm, position:[x,y], spawnable:w.spawnable(x,y),
      closed:[[29,94],[100,91],[60,25],[90,44]].every(([i,j])=>!w.spawnable((i+.5)*32,(j+.5)*32))};
  });
  assert.deepEqual(start,{map:"gef_dun01",bgm:"geffen_dungeon",position:[2096,3088],spawnable:true,closed:true});
  await page.waitForFunction(() => window.geffenTest.world().time > .15);
  await page.screenshot({path:"test-results/geffen-courtyard.png"});
  const combat = await page.evaluate(async () => {
    const t = window.geffenTest, w = t.world();
    const monsters = new Set(), bosses = [];
    const advance = until => {
      while (w.time < until) {
        if (w.state !== "playing") throw Error("Battle stopped at " + w.time + " " + w.state);
        w.tick(.05);
        if (Math.floor(w.time * 20) % 50 === 0) {
          for (const mob of w.enemies) {
            if (mob.dead || mob.removed) continue;
            if (!w.spawnable(mob.x,mob.y)) throw Error(mob.def.id + " escaped the courtyard");
            if (!mob.def.boss) monsters.add(mob.def.sprite ?? mob.def.id);
          }
        }
      }
    };
    for (const time of [180,360,540]) {
      advance(time - .15);
      if (w.bosses.length) throw Error("Early boss at " + w.time);
      advance(time + .2);
      const boss = w.bosses[0];
      if (!boss || !w.spawnable(boss.x, boss.y)) throw Error("Unreachable boss at " + time);
      bosses.push(boss.def.id);
      if (time === 360) {
        const summon = w.bossBrains.get(boss).skills.find(skill => skill.name === "Llamada infernal");
        const count = w.enemies.length;
        summon.run(w,boss);
        const adds = w.enemies.slice(count);
        if (adds.length !== 4 || adds.some(e=>e.def.id !== "deviruchi" || !w.spawnable(e.x,e.y))) {
          throw Error("Expected four reachable Deviruchis");
        }
      }
      if (time !== 540) {
        advance(time + 12);
        w.forceKill(boss);
      }
    }
    const boss = w.bosses[0], skills = w.bossBrains.get(boss).skills;
    const cross = skills.find(skill => skill.name === "Cruz espectral");
    const hurt = w.hurtPlayer, home = {x:w.player.x, y:w.player.y};
    const hits = [];
    w.hurtPlayer = (damage, source) => { if (source === boss) hits.push(damage); };
    const cast = () => cross.run(w,boss,{aim:()=>w.player});
    const resolve = () => { for (let i=0;i<40;i++) w.updateFxList(50); };
    cast();
    const angle = Math.atan2(home.y-boss.y,home.x-boss.x) + Math.PI/4;
    w.player.x += Math.cos(angle)*145;
    w.player.y += Math.sin(angle)*145;
    resolve();
    if (hits.length) throw Error("The cross followed the player after casting");
    Object.assign(w.player,home);
    cast();
    resolve();
    if (hits.length !== 1) throw Error("The centre of the cross should hit once");
    w.hurtPlayer = hurt;
    const snapshot = JSON.parse(JSON.stringify(w.snapshot()));
    t.cl();
    const resumed = await t.enter(snapshot);
    const restored = resumed.bosses[0];
    if (restored?.def.id !== "doppelganger" || !resumed.spawnable(restored.x,restored.y)) throw Error("MVP did not resume");
    resumed.state="paused";
    return {monsters:[...monsters].sort(),bosses,skills:skills.map(skill=>t.d(skill.name)),deadline:resumed.mvpUntil};
  });
  assert.deepEqual(combat.monsters, ["deviruchi","ghoul","hunter_fly","marionette","nightmare","whisper"]);
  assert.deepEqual(combat.bosses, ["nightmare_lord","mighty_deviruchi","doppelganger"]);
  assert.ok(combat.skills.includes("死靈十字斬"));
  assert.ok(Math.abs(combat.deadline - 720) < .1);
  const ending = await page.evaluate(() => {
    const w = window.geffenTest.world();
    w.state="playing";
    const advance = until => {
      while (w.time < until) {
        if (w.state !== "playing") throw Error("Resumed battle stopped at " + w.time);
        w.tick(.05);
      }
    };
    advance(719.8);
    const before = w.meteorsOn;
    advance(720.2);
    const after = w.meteorsOn;
    w.forceKill(w.bosses[0]);
    w.tick(.05);
    return {before,after,killed:w.snapshot().mvpsKilled,closing:w.snapshot().closeAt > 720};
  });
  assert.deepEqual(ending, {before:false,after:true,killed:["doppelganger"],closing:true});
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({setup,start,combat,ending}, null, 2));
} finally {
  await browser?.close();
  server.kill();
}
