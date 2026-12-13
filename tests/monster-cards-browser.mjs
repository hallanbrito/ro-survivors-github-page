import assert from "node:assert/strict";

// Use the game's shared monster registry for existing drops, too. That catches
// accidental overwrites when registering new cards for a stage.
const stages = {
  labyrinth: {
    mobs: { stem_worm: 4224, side_winder: 4117, hunter_fly: 4115, mantis: 4079, killer_mantis: 4301, baphomet_jr: 4129 },
    bosses: { vagabond_wolf: 4183, ghostring: 4047, baphomet: 4147 },
    slots: { weapon: [4115, 4117], armor: [4301], garment: [4129], acc1: [4079], acc2: [4224] },
    names: { 4079: "螳螂卡片", 4115: "赤蒼蠅卡片", 4117: "黑蛇卡片", 4129: "小巴風特卡片", 4224: "灰森靈卡片", 4301: "狂暴螳螂卡片" },
  },
  orc_village: {
    mobs: { orc_warrior: 4066, orc_skeleton: 4085, orc_lady: 4255, orc_archer: 4256, orc_baby: 4375 },
    bosses: { high_orc: 4322, goblin_leader: 4155, orc_hero: 4143 },
    slots: { weapon: [4255], acc1: [4256], garment: [4375], shield: [4322] },
    names: { 4255: "獸人女戰士卡片", 4256: "獸人弓箭手卡片", 4375: "獸人寶寶卡片", 4322: "獸人戰士長卡片" },
  },
  glast_heim: {
    mobs: { skeleton: 4025, skel_soldier: 4086, skel_archer: 4094, zombie: 4038, whisper: 4102,
      ghoul: 4110, wraith: 4190, khalitzburg: 4136 },
    bosses: { abysmal_knight: 4140, skeleton_general: 4221, dark_lord: 4168 },
    slots: { head_top: [4110], acc1: [4190], shield: [4136], weapon: [4140] },
    names: { 4110: "食屍鬼卡片", 4190: "惡靈卡片", 4136: "卡利茲堡卡片", 4140: "深淵騎士卡片" },
  },
};

export async function verifyMonsterCards(page, stage) {
  const fixture = stages[stage];
  const result = await page.evaluate(async ({ stage, slots, names }) => {
    const t = window.__roTest, language = t.settings.lang;
    const hero = t.make("knight", stage + "-card-test");
    if (stage === "glast_heim") Object.assign(hero, { glastRescued: true, advancedJob: "lord_knight" });
    await t.start(hero, undefined, t.An, stage);
    const game = t.getWorld();
    await game.world3d.whenReady();
    const spawn = id => game.spawnEnemy(id, 1, false, { x: game.player.x + 70, y: game.player.y });
    const monsters = [...new Set(game.script.waves.flatMap(wave => wave.pool))];
    const bosses = game.script.bosses.map(b => b.id);
    function kill(id) {
      const start = game.pickups.length;
      game.forceKill(spawn(id));
      return game.pickups.slice(start);
    }
    function dropsAt(ids, easy, roll, collect = false) {
      game.setDifficulty({ ...t.An, easy });
      window.__roCardDropRoll = roll;
      return ids.flatMap(id => kill(id).filter(drop => drop.kind === "card").map(drop => {
        if (collect) {
          game.collect(drop, undefined, true);
          drop.dead = true;
        }
        return [id, drop.ref];
      }));
    }
    try {
      t.settings.lang = "zh-TW";
      const easy = dropsAt(monsters, 1, .00049);
      const misses = [...dropsAt(monsters, 1, .0005), ...dropsAt(bosses, 1, 0),
        ...dropsAt(monsters, 0, .001), ...dropsAt(bosses, 0, .01)];
      const drops = [...dropsAt(monsters, 0, .00099, true), ...dropsAt(bosses, 0, .00999, true)];
      const picked = game.snapshot().runCards;
      const cards = await Promise.all(drops.filter(([, id]) => names[id]).map(async ([monster, id]) => {
        const image = new Image();
        image.src = t.cardImage(id);
        await image.decode();
        const card = t.Zt[id];
        if (card.monster !== monster || card.tier !== 3 || image.naturalWidth !== 300 || image.naturalHeight !== 400)
          throw Error("Invalid monster card " + id);
        return [id, t.cardName(id)];
      }));
      t.Rw(hero, { stage, time: 60, kills: game.kills, level: 1, win: false, mvps: [],
        cards: picked, loot: [], eggs: [], baseExp: 0, jobExp: 0, killsBy: Object.fromEntries(game.killsBy) });
      const c = t.st(hero.id);
      const gear = { weapon: 1105, armor: 2303, garment: 2503, acc1: 2609, acc2: 2608, head_top: 2255, shield: 2104 };
      for (const slot of Object.keys(slots)) {
        const id = gear[slot];
        const item = { ...t.Lh(id, t.ig(id, 4)), quality: 4, tier: 3, refine: 0, affixes: [] };
        c.inventory.push(item);
        c.equipped[slot] = item.uid;
      }
      game.loadout = t.yg(c);
      game.recomputeStats();
      const before = game.stats;
      if (!t.socketCard(c, c.equipped.weapon, 0, slots.acc1[0])) throw Error("Weapon accepted accessory card");
      for (const [slot, ids] of Object.entries(slots)) {
        ids.forEach((id, index) => {
          const error = t.socketCard(c, c.equipped[slot], index, id);
          if (error) throw Error(id + ": " + error);
        });
      }
      t.io(c);
      game.loadout = t.yg(t.st(c.id));
      game.recomputeStats();
      const stats = game.stats;
      const common = { easy, misses, drops, cards, picked };
      function gems(id, roll) {
        window.__roExtraGemRoll = roll;
        return kill(id).filter(p => p.kind.startsWith("gem_")).length;
      }
      if (stage !== "labyrinth") {
        const orcs = stage === "orc_village";
        const gemCounts = orcs ? [gems("orc_archer", .0999), gems("orc_skeleton", 0)] : [gems("wraith", 0)];
        const armor = stats.armor - before.armor, flee = stats.flee - before.flee;
        // Isolate the new card multipliers from equipment and boss scaling.
        game.hitElementMult = () => 1;
        if (!orcs) {
          const enemy = spawn("ghoul");
          enemy.hp = enemy.maxHp = 10000;
          game.damageEnemy(enemy, 300, { src: "atk_sword", final: true, bleed: 1 });
          game.ignite(enemy, 300, "firebolt", false, 3);
          game.applyStatus(enemy, { poison: 100, power: 1, poisonX: 1 });
          common.dot = [enemy.bleedDps, enemy.burnDps, enemy.poisonDps / game.damageMultiplier()];
          common.regen = stats.regen - before.regen;
        }
        function dealt(id, src) {
          const target = spawn(id);
          target.hp = target.maxHp = 10000;
          game.damageEnemy(target, 100, { final: true, bossTaken: true, src });
          return 10000 - target.hp;
        }
        const damage = orcs
          ? [dealt("orc_lady", "atk_sword"), dealt("orc_skeleton", "firebolt"), dealt("high_orc", "atk_sword"),
             dealt("orc_hero", "atk_sword"), dealt("goblin_leader", "atk_sword")]
          : [dealt("ghoul", "atk_sword"), dealt("abysmal_knight", "atk_sword"), dealt("dark_lord", "atk_bow"),
             dealt("dark_lord", "firebolt")];
        Object.assign(stats, { armor: 0, def: 0, flee: 0, damageReduction: 0 });
        game.god = false;
        game.pickShieldUntil = 0;
        function receive(id, distance, pure = false) {
          const enemy = spawn(orcs ? "orc_lady" : "ghoul");
          // Exercise different attacker elements without requiring cross-stage sprites.
          enemy.def = t.Xe[id];
          enemy.x = game.player.x + distance;
          enemy.y = game.player.y;
          game.hp = stats.maxHp;
          const hp = enemy.hp;
          game.hurtPlayer(100, enemy, pure);
          return [stats.maxHp - game.hp, hp - enemy.hp];
        }
        const taken = orcs
          ? [receive("orc_warrior", 5), receive("orc_archer", 200), receive("orc_warrior", 5, true), receive("lunatic", 200)]
          : [receive("cramp", 200), receive("dark_lord", 200), receive("ghoul", 200), receive("dark_lord", 200, true)];
        return { ...common, gemCounts, armor, flee, damage, taken };
      }
      const effects = [stats.str - before.str, stats.agi - before.agi, stats.critChance - before.critChance,
        stats.doubleChance - before.doubleChance, stats.extraGemChance - before.extraGemChance, stats.ext.hunterFlyChance,
        stats.ext.killerMantisChance].map(n => Number(n.toFixed(5)));

      // After checking the actual chances, make each proc deterministic.
      const gemCounts = [gems("side_winder", .0999), gems("mantis", .0999), gems("stem_worm", .1)];
      const target = spawn("mantis");
      target.hp = target.maxHp = 10000;
      stats.ext.hunterFlyChance = 1;
      game.hp = 50;
      const hit = amount => game.damageEnemy(target, amount, { final: true, src: game.basicAttack });
      hit(20);
      const healed = game.hp - 50;
      hit(1000);
      const totalHeal = game.hp - 50, cap = stats.maxHp * .03;

      stats.ext.killerMantisChance = 1;
      stats.flee = 0;
      game.pickShieldUntil = 0;
      game.god = true;
      game.hurtPlayer(10, target);
      const immune = !target.bleedDps;
      game.god = false;
      const hp = game.hp;
      game.hurtPlayer(10, target);
      const lost = hp - game.hp, duration = target.bleedUntil - game.time;
      const dps = target.bleedDps, enemyHp = target.hp, maxHp = stats.maxHp;
      game.updateEnemies(.5, 500);
      const tick = enemyHp - target.hp;
      // A different hit at lower HP must still scale from the player's full HP.
      stats.dotDmg = .25;
      game.hurtPlayer(18, target);
      const boostedDps = target.bleedDps;
      return { ...common, effects, gemCounts, healed, totalHeal, cap, immune, lost, maxHp, dps, duration, tick, boostedDps };
    } finally {
      t.settings.lang = language;
      delete window.__roCardDropRoll;
      delete window.__roExtraGemRoll;
      t.close();
    }
  }, { stage, slots: fixture.slots, names: fixture.names });
  assert.deepEqual(Object.fromEntries(result.easy), fixture.mobs);
  assert.deepEqual(result.misses, []);
  assert.deepEqual(Object.fromEntries(result.drops), { ...fixture.mobs, ...fixture.bosses });
  assert.equal(result.drops.length, Object.keys(fixture.mobs).length + Object.keys(fixture.bosses).length);
  assert.deepEqual(result.picked, result.drops.map(([, id]) => id));
  assert.deepEqual(Object.fromEntries(result.cards), fixture.names);
  if (stage === "labyrinth") {
    assert.deepEqual(result.gemCounts, [2, 2, 1]);
    assert.deepEqual(result.effects, [3, 3, .01, .03, .1, .02, .1]);
    assert.equal(result.healed, 2);
    assert.ok(Math.abs(result.totalHeal - result.cap) < 1e-6);
    assert.ok(result.immune && result.lost > 0);
    assert.equal(result.dps, result.maxHp);
    assert.equal(result.boostedDps, result.maxHp * 1.25);
    assert.equal(result.duration, 3);
    assert.equal(result.tick, Math.round(result.dps / 2));
  } else {
    assert.equal(result.armor, 1);
    if (stage === "orc_village") {
      assert.deepEqual(result.gemCounts, [2, 1]);
      assert.ok(Math.abs(result.flee - .02) < .00001);
      assert.deepEqual(result.damage, [130, 130, 130, 100, 100]);
      assert.deepEqual(result.taken, [[100, 5], [100, 0], [100, 0], [90, 0]]);
    } else {
      assert.deepEqual(result.gemCounts, [1]);
      assert.ok(Math.abs(result.regen - 10) < .00001);
      for (const dps of result.dot) assert.ok(Math.abs(dps - 120) < .00001);
      assert.deepEqual(result.damage, [100, 125, 125, 100]);
      assert.deepEqual(result.taken, [[100, 0], [70, 0], [100, 0], [100, 0]]);
    }
  }
  return result;
}
