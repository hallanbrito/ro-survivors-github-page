// Only the phase and its remaining game time belong in a checkpoint. Stats
// are always rebuilt from the difficulty-adjusted boss before applying Fury.
export const BOSS_FURY_MULTIPLIER = 2;
export const FURY_SECONDS = .6;

function eligible(game, enemy) {
  return (enemy.def.boss === "mini" || enemy.def.boss === "mvp") &&
    !game.endless && !game.isStory && !game.script.arena && game.itemTier() >= 4;
}

const halfHealth = enemy => Math.max(1, Math.floor(enemy.maxHp / 2));
export const inFuryBurst = (game, enemy) => enemy?.furyUntil > game.time + 1e-9;

// Clamp before kill checks, floating numbers, damage statistics and lifesteal.
// Multiple poisons share a single tick, so include the damage already pending.
export function limitFuryDamage(game, enemy, damage, pending = 0) {
  if (!enemy.def.boss) return damage;
  if (enemy.tierFury) return inFuryBurst(game, enemy) ? 0 : damage;
  const available = enemy.hp - pending - halfHealth(enemy);
  if (damage < available || !eligible(game, enemy)) return damage;
  return Math.max(0, available);
}

function doubleStats(enemy) {
  enemy.tierFury = true;
  enemy.damage *= BOSS_FURY_MULTIPLIER;
  enemy.speedMult *= BOSS_FURY_MULTIPLIER;
  // Vengeance and totems restore damage from this baseline when they expire.
  if (enemy.t3Dmg) enemy.t3Dmg *= BOSS_FURY_MULTIPLIER;
}

export function activateBossFury(game, enemy) {
  if (enemy.tierFury || enemy.dead || enemy.removed || !(enemy.maxHp > 0) ||
      enemy.hp > halfHealth(enemy) || !eligible(game, enemy)) return false;
  enemy.hp = halfHealth(enemy);
  doubleStats(enemy);
  enemy.furyUntil = game.time + FURY_SECONDS;
  return true;
}

export function captureBossFury(game, enemy) {
  if (!enemy.tierFury) return {};
  return {tierFury:true, furyLeft:inFuryBurst(game, enemy) ? enemy.furyUntil - game.time : 0};
}

export function restoreBossFury(game, enemy, saved) {
  // Do not heal a pre-T4 save already below half, replay the sound, or grant
  // another full invulnerability window when reloading during the animation.
  if (enemy.tierFury || !eligible(game, enemy) ||
      (saved.tierFury !== true && enemy.hp > halfHealth(enemy))) return 0;
  doubleStats(enemy);
  const left = saved.tierFury === true && Number.isFinite(saved.furyLeft)
    ? Math.max(0, Math.min(FURY_SECONDS, saved.furyLeft)) : 0;
  enemy.furyUntil = game.time + left;
  return left;
}
