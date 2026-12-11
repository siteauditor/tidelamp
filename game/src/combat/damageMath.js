// The one attack-damage function, used for resolving hits and for every number the interface previews
// (intent flags, card text, the lethal marker), so a preview can never disagree with the result.

/** Damage multiplier from tide traits: the target's Submerged or Stranded, the attacker's Swell. */
export function tideTraitFactor(attacker, target, tide) {
  let factor = 1;
  const targetTraits = target?.traits ?? [];
  const attackerTraits = attacker?.traits ?? [];
  if (tide === 'high' && targetTraits.includes('submerged')) factor *= 0.75;
  if (tide === 'low' && targetTraits.includes('stranded')) factor *= 1.5;
  if (tide === 'high' && attackerTraits.includes('swell')) factor *= 1.25;
  return factor;
}

/**
 * One attack hit: floor((base + attacker Kindle) x Rusted 0.75 x Soaked 1.5 x tide trait factor), never below 0.
 * All factors are exact binary fractions, so the floor never suffers rounding drift.
 */
export function attackHit(base, attacker, target, tide) {
  const kindle = attacker?.statuses?.kindle ?? 0;
  const rusted = (attacker?.statuses?.rusted ?? 0) > 0 ? 0.75 : 1;
  const soaked = (target?.statuses?.soaked ?? 0) > 0 ? 1.5 : 1;
  const raw = (base + kindle) * rusted * soaked * tideTraitFactor(attacker, target, tide);
  return Math.max(0, Math.floor(raw));
}

/** Apply `amount` attack damage to a fighter: Guard absorbs first, the rest is lost from HP. Mutates it. */
export function absorbWithGuard(fighter, amount) {
  const blocked = Math.min(fighter.guard, amount);
  fighter.guard -= blocked;
  const lost = Math.min(fighter.hp, amount - blocked);
  fighter.hp -= lost;
  return { blocked, lost };
}

/** Lose HP directly (Brine, costs): ignores Guard and every modifier. Mutates the fighter. */
export function loseHp(fighter, amount) {
  const lost = Math.min(fighter.hp, Math.max(0, amount));
  fighter.hp -= lost;
  return lost;
}

/** The HP a fighter would lose from `hits` hits of `perHit` damage, stopping once it is dead (`pierce` skips Guard). */
export function previewHpLoss(fighter, perHit, hits, pierce = false) {
  let guard = pierce ? 0 : fighter.guard;
  let hp = fighter.hp;
  for (let index = 0; index < hits && hp > 0; index += 1) {
    const blocked = Math.min(guard, perHit);
    guard -= blocked;
    hp -= Math.min(hp, perHit - blocked);
  }
  return fighter.hp - hp;
}
