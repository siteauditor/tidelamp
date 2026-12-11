// What every status and tide trait means: names, who it helps, when it fades, and the tooltip line the
// interface shows with the live number. The rules that apply them live in combat/; this file is the
// single source of the words, so tooltips and the gallery never drift from the engine.

/** Statuses tracked as counts on the player and on every enemy (Guard is its own field). */
export const STATUS_IDS = Object.freeze(['soaked', 'rusted', 'brine', 'kindle', 'barnacled', 'fogbound']);

export const STATUS_RULES = Object.freeze({
  guard: {
    name: 'Guard',
    kind: 'buff',
    describe: (n) => `Absorbs the next ${n} attack damage. Clears at the start of its owner's turn.`,
  },
  soaked: {
    name: 'Soaked',
    kind: 'debuff',
    decays: true,
    describe: (n) => `Takes 50% more attack damage. Fades by 1 at the end of its turn (${n} left).`,
  },
  rusted: {
    name: 'Rusted',
    kind: 'debuff',
    decays: true,
    describe: (n) => `Deals 25% less attack damage. Fades by 1 at the end of its turn (${n} left).`,
  },
  brine: {
    name: 'Brine',
    kind: 'debuff',
    describe: (n) => `Loses ${n} HP at the start of its turn, ignoring Guard, then Brine drops by 1.`,
  },
  kindle: {
    name: 'Kindle',
    kind: 'buff',
    describe: (n) => `Every attack hit deals ${n} more damage for the rest of the combat.`,
  },
  barnacled: {
    name: 'Barnacled',
    kind: 'buff',
    describe: (n) => `Deals ${n} damage back to the attacker for every hit it takes.`,
  },
  fogbound: {
    name: 'Fogbound',
    kind: 'debuff',
    describe: () => 'Draws 1 fewer card next turn.',
  },
});

/** Tide traits an enemy can carry: each changes attack damage by the current tide. */
export const TRAIT_RULES = Object.freeze({
  submerged: {
    name: 'Submerged',
    describe: () => 'Takes 25% less attack damage at high tide.',
  },
  stranded: {
    name: 'Stranded',
    describe: () => 'Takes 50% more attack damage at low tide.',
  },
  swell: {
    name: 'Swell',
    describe: () => 'Its attacks hit 25% harder at high tide.',
  },
});

/** Keywords bolded in card text, with the tooltip each one opens. */
export const KEYWORDS = Object.freeze({
  Flow: 'Bonus that applies only while the tide is HIGH.',
  Ebb: 'Bonus that applies only while the tide is LOW.',
  'Turn the tide': 'Flip the tide now. The end-of-round flip still happens.',
  Moor: 'Once per turn, moor a card in hand: it stays through the discard for next turn.',
  Burn: 'Put a card in the Ash pile. Burnt cards are gone until the combat ends.',
  Guard: STATUS_RULES.guard.describe('N').replace('N ', ''),
  Brine: 'Loses that much HP at the start of its turn, ignoring Guard, then drops by 1.',
  Soaked: 'Takes 50% more attack damage.',
  Rusted: 'Deals 25% less attack damage.',
  Kindle: 'Flat bonus damage on every attack hit for the rest of the combat.',
  Barnacled: 'Deals damage back for every hit taken.',
  Fogbound: 'Draw 1 fewer card next turn.',
  Ash: 'Pile of burnt cards. They return when the combat ends.',
  'Hold the tide': 'The tide does not flip at the end of the next rounds. Cards can still turn it.',
  Unplayable: 'Cannot be played. It can still be moored or burnt.',
});

/** A fresh, all-zero status record. */
export function emptyStatuses() {
  const record = {};
  for (const id of STATUS_IDS) record[id] = 0;
  return record;
}
