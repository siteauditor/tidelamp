// Every card in Tidelamp: its cost, type, rarity, archetype, the ordered effects it resolves and the rules
// text the card face prints. Effects are plain data read by combat/cardEffects.js. `tide: 'high'` marks a
// Flow bonus and `tide: 'low'` an Ebb bonus; `when` names another condition; an upgrade (`up`) overrides any
// field of the base card. Text tokens: {n0} is effect 0's amount after live modifiers, {h0} its hit count,
// {p0} a power's amount, {t0} the amount of a burn's follow-up, {e0} an in-hand effect's amount.

/** Card types and the colour role each maps to in the design system. */
export const CARD_TYPES = Object.freeze({ attack: 'Attack', skill: 'Skill', power: 'Power', junk: 'Flotsam' });
export const RARITIES = Object.freeze(['basic', 'common', 'uncommon', 'rare']);
/** The four archetypes plus neutral cards and glue cards that pay off two at once. */
export const ARCHETYPES = Object.freeze({
  surge: 'Surge',
  salvage: 'Salvage',
  brine: 'Brine',
  lamp: 'Lamp',
  glue: 'Crossing',
  neutral: 'Keeper',
});

const kindle = (n) => ({ op: 'status', status: 'kindle', n, to: 'self' });

const CARDS = [
  // ---- basics: the keeper's starting kit and the cards made during play ----
  { id: 'oarStrike', name: 'Oar Strike', type: 'attack', rarity: 'basic', arche: 'neutral', cost: 1, target: 'enemy',
    art: 'oar', fx: [{ op: 'attack', n: 6 }], text: 'Deal {n0} damage.', up: { fx: [{ op: 'attack', n: 9 }] } },
  { id: 'shellGuard', name: 'Shell Guard', type: 'skill', rarity: 'basic', arche: 'neutral', cost: 1,
    art: 'shell', fx: [{ op: 'guard', n: 5 }], text: 'Gain {n0} Guard.', up: { fx: [{ op: 'guard', n: 8 }] } },
  { id: 'tideBell', name: 'Tide Bell', type: 'skill', rarity: 'basic', arche: 'surge', cost: 1,
    art: 'bell', fx: [{ op: 'guard', n: 3 }, { op: 'turnTide' }, { op: 'draw', n: 1 }],
    text: 'Gain {n0} Guard. Turn the tide. Draw {n2} card.', up: { cost: 0 } },
  { id: 'spark', name: 'Spark', type: 'attack', rarity: 'basic', arche: 'lamp', cost: 0, target: 'enemy', burn: true, token: true,
    art: 'flame', fx: [{ op: 'attack', n: 4 }], text: 'Deal {n0} damage. Burn.', up: { fx: [{ op: 'attack', n: 6 }] } },
  { id: 'driftwood', name: 'Driftwood', type: 'skill', rarity: 'basic', arche: 'salvage', cost: 0, burn: true, token: true,
    art: 'plank', fx: [{ op: 'guard', n: 4 }], text: 'Gain {n0} Guard. Burn.', up: { fx: [{ op: 'guard', n: 6 }] } },
  { id: 'seafoam', name: 'Seafoam', type: 'skill', rarity: 'basic', arche: 'surge', cost: 0, burn: true, token: true,
    art: 'wave', fx: [{ op: 'turnTide' }], text: 'Turn the tide. Burn.',
    up: { fx: [{ op: 'turnTide' }, { op: 'draw', n: 1 }], text: 'Turn the tide. Draw {n1} card. Burn.' } },
  { id: 'lampOil', name: 'Lamp Oil', type: 'skill', rarity: 'basic', arche: 'lamp', cost: 0, burn: true, token: true,
    art: 'oil', fx: [{ op: 'energy', n: 1 }], text: 'Gain {n0} energy. Burn.', up: { fx: [{ op: 'energy', n: 2 }] } },
  { id: 'barnacleCrust', name: 'Barnacle Crust', type: 'junk', rarity: 'basic', arche: 'neutral', cost: 'none', token: true,
    art: 'barnacle', unplayable: true, inHandAtTurnEnd: [{ op: 'loseHp', n: 2 }],
    text: 'Unplayable. If this is in your hand at the end of your turn, lose {e0} HP.', up: {} },
  { id: 'silt', name: 'Silt', type: 'junk', rarity: 'basic', arche: 'neutral', cost: 'none', token: true,
    art: 'silt', unplayable: true, inHandAtTurnEnd: [{ op: 'burnSelf' }],
    text: 'Unplayable. If this is in your hand at the end of your turn, Burn it.', up: {} },
  { id: 'wreckScar', name: 'Wreck Scar', type: 'junk', rarity: 'basic', arche: 'neutral', cost: 'none',
    art: 'scar', unplayable: true, inHandAtTurnEnd: [{ op: 'loseHp', n: 1 }],
    text: 'Unplayable. If this is in your hand at the end of your turn, lose {e0} HP.', up: {} },

  // ---- Surge: Flow bursts and tide-turning engines ----
  { id: 'crestbreaker', name: 'Crestbreaker', type: 'attack', rarity: 'common', arche: 'surge', cost: 1, target: 'enemy',
    art: 'wave', fx: [{ op: 'attack', n: 8 }, { op: 'attack', n: 5, tide: 'high' }], text: 'Deal {n0} damage.\nFlow: deal {n1} more.',
    up: { fx: [{ op: 'attack', n: 10 }, { op: 'attack', n: 6, tide: 'high' }] } },
  { id: 'ripCurrent', name: 'Rip Current', type: 'attack', rarity: 'common', arche: 'surge', cost: 1, target: 'enemy',
    art: 'spiral', fx: [{ op: 'attack', n: 4, hits: 2 }, { op: 'attack', n: 4, tide: 'high' }], text: 'Deal {n0} damage {h0} times.\nFlow: once more.',
    up: { fx: [{ op: 'attack', n: 5, hits: 2 }, { op: 'attack', n: 5, tide: 'high' }] } },
  { id: 'springTide', name: 'Spring Tide', type: 'skill', rarity: 'common', arche: 'surge', cost: 0,
    art: 'moon', fx: [{ op: 'turnTide' }, { op: 'draw', n: 1 }], text: 'Turn the tide. Draw {n1} card.',
    up: { fx: [{ op: 'turnTide' }, { op: 'draw', n: 2 }], text: 'Turn the tide. Draw {n1} cards.' } },
  { id: 'whitecap', name: 'Whitecap', type: 'attack', rarity: 'common', arche: 'surge', cost: 1,
    art: 'crest', fx: [{ op: 'attack', n: 5, to: 'all' }, { op: 'attack', n: 3, to: 'all', tide: 'high' }],
    text: 'Deal {n0} damage to ALL enemies.\nFlow: deal {n1} to ALL again.',
    up: { fx: [{ op: 'attack', n: 7, to: 'all' }, { op: 'attack', n: 4, to: 'all', tide: 'high' }] } },
  { id: 'backwash', name: 'Backwash', type: 'skill', rarity: 'common', arche: 'surge', cost: 1,
    art: 'eddy', fx: [{ op: 'guard', n: 7 }, { op: 'energy', n: 1, when: 'tideTurnedThisTurn' }],
    text: 'Gain {n0} Guard. If the tide turned this turn, gain {n1} energy.',
    up: { fx: [{ op: 'guard', n: 10 }, { op: 'energy', n: 1, when: 'tideTurnedThisTurn' }] } },
  { id: 'moonpull', name: 'Moonpull', type: 'power', rarity: 'uncommon', arche: 'surge', cost: 1,
    art: 'moon', power: { onTideTurn: [{ op: 'attack', n: 4, to: 'random' }] },
    text: 'Whenever the tide turns, deal {p0} damage to a random enemy.',
    up: { power: { onTideTurn: [{ op: 'attack', n: 6, to: 'random' }] } } },
  { id: 'stormSurge', name: 'Storm Surge', type: 'attack', rarity: 'uncommon', arche: 'surge', cost: 'X', target: 'enemy',
    art: 'storm', fx: [{ op: 'attack', n: 6, hits: 'X' }, { op: 'attack', n: 6, tide: 'high' }], text: 'Deal {n0} damage X times.\nFlow: once more.',
    up: { fx: [{ op: 'attack', n: 8, hits: 'X' }, { op: 'attack', n: 8, tide: 'high' }] } },
  { id: 'riptideDance', name: 'Riptide Dance', type: 'attack', rarity: 'uncommon', arche: 'surge', cost: 1, target: 'enemy',
    art: 'spiral', fx: [{ op: 'attack', n: 5 }, { op: 'turnTide' }, { op: 'attack', n: 7, tide: 'high' }],
    text: 'Deal {n0} damage. Turn the tide.\nFlow: deal {n2} more.',
    up: { fx: [{ op: 'attack', n: 7 }, { op: 'turnTide' }, { op: 'attack', n: 10, tide: 'high' }] } },
  { id: 'tidalBore', name: 'Tidal Bore', type: 'attack', rarity: 'uncommon', arche: 'surge', cost: 2, target: 'enemy',
    art: 'crest', fx: [{ op: 'attack', n: 11, per: 'tideTurnsThisTurn', each: 6 }],
    text: 'Deal {n0} damage, plus 6 for each time the tide turned this turn.',
    up: { fx: [{ op: 'attack', n: 14, per: 'tideTurnsThisTurn', each: 8 }], text: 'Deal {n0} damage, plus 8 for each time the tide turned this turn.' } },
  { id: 'kingTide', name: 'King Tide', type: 'power', rarity: 'rare', arche: 'surge', cost: 2,
    art: 'crown', power: { always: 'bothTides' }, text: 'Your Flow and Ebb bonuses apply at every tide.', up: { cost: 1 } },
  { id: 'springMoon', name: 'Spring Moon', type: 'power', rarity: 'rare', arche: 'surge', cost: 2,
    art: 'moon', power: { onTideTurn: [{ op: 'draw', n: 1 }] }, text: 'Whenever the tide turns, draw {p0} card.', up: { cost: 1 } },

  // ---- Salvage: Ebb guard, draw and recovery from the discard pile ----
  { id: 'lowWater', name: 'Low Water', type: 'skill', rarity: 'common', arche: 'salvage', cost: 1,
    art: 'shell', fx: [{ op: 'guard', n: 8 }, { op: 'draw', n: 1, tide: 'low' }], text: 'Gain {n0} Guard.\nEbb: draw {n1} card.',
    up: { fx: [{ op: 'guard', n: 11 }, { op: 'draw', n: 1, tide: 'low' }] } },
  { id: 'beachcomb', name: 'Beachcomb', type: 'skill', rarity: 'common', arche: 'salvage', cost: 0, burn: true,
    art: 'hook', fx: [{ op: 'recover', from: 'discard' }, { op: 'energy', n: 1, tide: 'low' }],
    text: 'Return the top card of your discard pile to your hand. Burn.\nEbb: gain {n1} energy.',
    up: { fx: [{ op: 'recover', from: 'discard' }, { op: 'energy', n: 1, tide: 'low' }, { op: 'guard', n: 3 }],
      text: 'Return the top card of your discard pile to your hand. Gain {n2} Guard. Burn.\nEbb: gain {n1} energy.' } },
  { id: 'driftnet', name: 'Driftnet', type: 'attack', rarity: 'common', arche: 'salvage', cost: 1, target: 'enemy',
    art: 'net', fx: [{ op: 'attack', n: 7 }, { op: 'guard', n: 5, tide: 'low' }], text: 'Deal {n0} damage.\nEbb: gain {n1} Guard.',
    up: { fx: [{ op: 'attack', n: 9 }, { op: 'guard', n: 7, tide: 'low' }] } },
  { id: 'mudflatWall', name: 'Mudflat Wall', type: 'skill', rarity: 'common', arche: 'salvage', cost: 2,
    art: 'wall', fx: [{ op: 'guard', n: 12 }, { op: 'guard', n: 5, tide: 'low' }], text: 'Gain {n0} Guard.\nEbb: gain {n1} more.',
    up: { fx: [{ op: 'guard', n: 16 }, { op: 'guard', n: 6, tide: 'low' }] } },
  { id: 'scavenge', name: 'Scavenge', type: 'skill', rarity: 'common', arche: 'salvage', cost: 1,
    art: 'hook', fx: [{ op: 'draw', n: 2 }, { op: 'create', card: 'driftwood', to: 'hand', tide: 'low' }],
    text: 'Draw {n0} cards.\nEbb: add a Driftwood to your hand.',
    up: { fx: [{ op: 'draw', n: 2 }, { op: 'create', card: 'driftwood', up: true, to: 'hand', tide: 'low' }, { op: 'guard', n: 3 }],
      text: 'Draw {n0} cards. Gain {n2} Guard.\nEbb: add a Driftwood+ to your hand.' } },
  { id: 'tidepool', name: 'Tidepool', type: 'power', rarity: 'uncommon', arche: 'salvage', cost: 1,
    art: 'pool', power: { onTurnStart: [{ op: 'guard', n: 7, tide: 'low' }] }, text: 'At the start of each LOW tide turn, gain {p0} Guard.',
    up: { power: { onTurnStart: [{ op: 'guard', n: 10, tide: 'low' }] } } },
  { id: 'flotsamWall', name: 'Flotsam Wall', type: 'skill', rarity: 'uncommon', arche: 'salvage', cost: 1,
    art: 'plank', fx: [{ op: 'guard', n: 4, per: 'hand', each: 2 }], text: 'Gain {n0} Guard, plus 2 for each other card in your hand.',
    up: { fx: [{ op: 'guard', n: 6, per: 'hand', each: 3 }], text: 'Gain {n0} Guard, plus 3 for each other card in your hand.' } },
  { id: 'ballast', name: 'Ballast', type: 'power', rarity: 'uncommon', arche: 'salvage', cost: 1,
    art: 'anchor', power: { onTurnEnd: [{ op: 'guard', n: 4 }, { op: 'guard', n: 3, tide: 'low' }] },
    text: 'At the end of your turn, gain {p0} Guard.\nEbb: {p1} more.',
    up: { power: { onTurnEnd: [{ op: 'guard', n: 5 }, { op: 'guard', n: 4, tide: 'low' }] } } },
  { id: 'driftline', name: 'Driftline', type: 'skill', rarity: 'uncommon', arche: 'salvage', cost: 0,
    art: 'net', fx: [{ op: 'draw', n: 1 }, { op: 'draw', n: 2, tide: 'low' }], text: 'Draw {n0} card.\nEbb: draw {n1} more.',
    up: { fx: [{ op: 'draw', n: 2 }, { op: 'draw', n: 2, tide: 'low' }], text: 'Draw {n0} cards.\nEbb: draw {n1} more.' } },
  { id: 'slackWater', name: 'Slack Water', type: 'skill', rarity: 'rare', arche: 'salvage', cost: 1, burn: true,
    art: 'anchor', fx: [{ op: 'lockTide', n: 2 }, { op: 'guard', n: 9 }], text: 'Hold the tide for {n0} rounds. Gain {n1} Guard. Burn.',
    up: { fx: [{ op: 'lockTide', n: 3 }, { op: 'guard', n: 13 }] } },
  { id: 'seaChest', name: 'Sea Chest', type: 'power', rarity: 'rare', arche: 'salvage', cost: 2,
    art: 'chest', power: { onTurnStart: [{ op: 'recover', from: 'discard' }] },
    text: 'At the start of your turn, return the top card of your discard pile to your hand.', up: { cost: 1 } },

  // ---- Brine and Soak: stacking damage over time and amplification ----
  { id: 'saltSpray', name: 'Salt Spray', type: 'attack', rarity: 'common', arche: 'brine', cost: 1, target: 'enemy',
    art: 'drop', fx: [{ op: 'attack', n: 4 }, { op: 'status', status: 'brine', n: 3 }], text: 'Deal {n0} damage. Apply {n1} Brine.',
    up: { fx: [{ op: 'attack', n: 5 }, { op: 'status', status: 'brine', n: 4 }] } },
  { id: 'drench', name: 'Drench', type: 'skill', rarity: 'common', arche: 'brine', cost: 1, target: 'enemy',
    art: 'drop', fx: [{ op: 'status', status: 'soaked', n: 2 }, { op: 'status', status: 'brine', n: 2 }], text: 'Apply {n0} Soaked and {n1} Brine.',
    up: { fx: [{ op: 'status', status: 'soaked', n: 3 }, { op: 'status', status: 'brine', n: 3 }] } },
  { id: 'bilgePump', name: 'Bilge Pump', type: 'skill', rarity: 'common', arche: 'brine', cost: 1,
    art: 'pump', fx: [{ op: 'guard', n: 4 }, { op: 'status', status: 'brine', n: 2, to: 'all' }], text: 'Gain {n0} Guard. Apply {n1} Brine to ALL enemies.',
    up: { fx: [{ op: 'guard', n: 6 }, { op: 'status', status: 'brine', n: 3, to: 'all' }] } },
  { id: 'pickling', name: 'Pickling', type: 'skill', rarity: 'common', arche: 'brine', cost: 1, target: 'enemy',
    art: 'jar', fx: [{ op: 'status', status: 'brine', n: 5 }], text: 'Apply {n0} Brine.', up: { fx: [{ op: 'status', status: 'brine', n: 7 }] } },
  { id: 'waterlog', name: 'Waterlog', type: 'attack', rarity: 'common', arche: 'brine', cost: 1, target: 'enemy',
    art: 'drop', fx: [{ op: 'attack', n: 7 }, { op: 'status', status: 'soaked', n: 1 }], text: 'Deal {n0} damage. Apply {n1} Soaked.',
    up: { fx: [{ op: 'attack', n: 9 }, { op: 'status', status: 'soaked', n: 2 }] } },
  { id: 'brineLash', name: 'Brine Lash', type: 'attack', rarity: 'uncommon', arche: 'brine', cost: 1, target: 'enemy',
    art: 'whip', fx: [{ op: 'attack', n: 3, per: 'targetBrine', each: 2 }], text: 'Deal {n0} damage, plus 2 for each Brine on the target.',
    up: { fx: [{ op: 'attack', n: 5, per: 'targetBrine', each: 3 }], text: 'Deal {n0} damage, plus 3 for each Brine on the target.' } },
  { id: 'saltWound', name: 'Salt Wound', type: 'skill', rarity: 'uncommon', arche: 'brine', cost: 1, target: 'enemy',
    art: 'whip', fx: [{ op: 'multiplyStatus', status: 'brine', factor: 2 }], text: 'Double the target\'s Brine.', up: { cost: 0 } },
  { id: 'saltSquall', name: 'Salt Squall', type: 'skill', rarity: 'uncommon', arche: 'brine', cost: 'X',
    art: 'storm', fx: [{ op: 'status', status: 'brine', n: 0, per: 'X', each: 3, to: 'all' }], text: 'Apply 3 Brine to ALL enemies for each energy spent.',
    up: { fx: [{ op: 'status', status: 'brine', n: 0, per: 'X', each: 4, to: 'all' }], text: 'Apply 4 Brine to ALL enemies for each energy spent.' } },
  { id: 'corrode', name: 'Corrode', type: 'skill', rarity: 'uncommon', arche: 'brine', cost: 1, target: 'enemy',
    art: 'rust', fx: [{ op: 'status', status: 'rusted', n: 2 }, { op: 'status', status: 'soaked', n: 1 }], text: 'Apply {n0} Rusted and {n1} Soaked.',
    up: { fx: [{ op: 'status', status: 'rusted', n: 3 }, { op: 'status', status: 'soaked', n: 2 }] } },
  { id: 'saltmarsh', name: 'Saltmarsh', type: 'power', rarity: 'rare', arche: 'brine', cost: 1,
    art: 'marsh', power: { passive: { brineBonus: 1 } }, text: 'Whenever you apply Brine, apply 1 more.', up: { cost: 0 } },
  { id: 'brinefall', name: 'Brinefall', type: 'skill', rarity: 'rare', arche: 'brine', cost: 1, target: 'enemy',
    art: 'drop', fx: [{ op: 'brineBurst', times: 2 }], text: 'The target loses HP equal to its Brine, twice.',
    up: { fx: [{ op: 'brineBurst', times: 3 }], text: 'The target loses HP equal to its Brine, three times.' } },

  // ---- Lamp: burn cards for Kindle, big lantern payoffs ----
  { id: 'wickTrim', name: 'Wick Trim', type: 'skill', rarity: 'common', arche: 'lamp', cost: 0,
    art: 'flame', fx: [{ op: 'burnMoored', then: [kindle(2)] }], text: 'Burn your moored card. If you do, gain {t0} Kindle.',
    up: { fx: [{ op: 'burnMoored', then: [kindle(3), { op: 'draw', n: 1 }] }], text: 'Burn your moored card. If you do, gain {t0} Kindle and draw 1 card.' } },
  { id: 'flareShot', name: 'Flare Shot', type: 'attack', rarity: 'common', arche: 'lamp', cost: 1, target: 'enemy', burn: true,
    art: 'flare', fx: [{ op: 'attack', n: 11 }], text: 'Deal {n0} damage. Burn.', up: { fx: [{ op: 'attack', n: 15 }] } },
  { id: 'stoke', name: 'Stoke', type: 'skill', rarity: 'common', arche: 'lamp', cost: 1,
    art: 'lantern', fx: [{ op: 'guard', n: 4 }, { op: 'burnPile', from: 'discard', n: 1, then: [kindle(1)] }],
    text: 'Gain {n0} Guard. Burn the top card of your discard pile. If you do, gain {t0} Kindle.',
    up: { fx: [{ op: 'guard', n: 7 }, { op: 'burnPile', from: 'discard', n: 1, then: [kindle(1)] }] } },
  { id: 'wickSnap', name: 'Wick Snap', type: 'attack', rarity: 'common', arche: 'lamp', cost: 0, target: 'enemy', burn: true,
    art: 'flame', fx: [{ op: 'attack', n: 5 }], text: 'Deal {n0} damage. Burn.', up: { fx: [{ op: 'attack', n: 8 }] } },
  { id: 'lamplight', name: 'Lamplight', type: 'skill', rarity: 'common', arche: 'lamp', cost: 1,
    art: 'lantern', fx: [{ op: 'guard', n: 6 }, { op: 'create', card: 'spark', to: 'hand' }], text: 'Gain {n0} Guard. Add a Spark to your hand.',
    up: { fx: [{ op: 'guard', n: 8 }, { op: 'create', card: 'spark', up: true, to: 'hand' }], text: 'Gain {n0} Guard. Add a Spark+ to your hand.' } },
  { id: 'wickmaster', name: 'Wickmaster', type: 'power', rarity: 'uncommon', arche: 'lamp', cost: 1,
    art: 'lamp', power: { onBurn: [kindle(1)] }, text: 'Whenever a card is burnt, gain {p0} Kindle.', up: { cost: 0 } },
  { id: 'lanternSwing', name: 'Lantern Swing', type: 'attack', rarity: 'uncommon', arche: 'lamp', cost: 2, target: 'enemy',
    art: 'lamp', fx: [{ op: 'attack', n: 6, per: 'ash', each: 3 }], text: 'Deal {n0} damage, plus 3 for each card in your Ash.',
    up: { fx: [{ op: 'attack', n: 8, per: 'ash', each: 4 }], text: 'Deal {n0} damage, plus 4 for each card in your Ash.' } },
  { id: 'lightkeepersOath', name: 'Lightkeeper\'s Oath', type: 'power', rarity: 'uncommon', arche: 'lamp', cost: 2,
    art: 'beacon', power: { onTurnStart: [{ op: 'create', card: 'spark', to: 'hand' }] },
    text: 'At the start of your turn, add a Spark to your hand.', up: { cost: 1 } },
  { id: 'farBeacon', name: 'Far Beacon', type: 'attack', rarity: 'rare', arche: 'lamp', cost: 3, target: 'enemy', burn: true,
    art: 'beacon', costLess: { per: 'ash', each: 2 }, fx: [{ op: 'attack', n: 26 }],
    text: 'Costs 1 less for every 2 cards in your Ash. Deal {n0} damage. Burn.', up: { fx: [{ op: 'attack', n: 34 }] } },
  { id: 'lighthouse', name: 'Lighthouse', type: 'power', rarity: 'rare', arche: 'lamp', cost: 3,
    art: 'beacon', power: { onTurnEnd: [{ op: 'attack', n: 5, to: 'all' }] },
    text: 'At the end of your turn, deal {p0} damage to ALL enemies.', up: { cost: 2 } },

  // ---- crossings: glue that pays two archetypes ----
  { id: 'wrackline', name: 'Wrackline', type: 'skill', rarity: 'common', arche: 'glue', cost: 1,
    art: 'net', fx: [{ op: 'guard', n: 5 }, { op: 'status', status: 'brine', n: 3, to: 'all', tide: 'low' }],
    text: 'Gain {n0} Guard.\nEbb: apply {n1} Brine to ALL enemies.',
    up: { fx: [{ op: 'guard', n: 7 }, { op: 'status', status: 'brine', n: 4, to: 'all', tide: 'low' }] } },
  { id: 'saltLantern', name: 'Salt Lantern', type: 'attack', rarity: 'common', arche: 'glue', cost: 1, target: 'enemy',
    art: 'lamp', fx: [{ op: 'attack', n: 4 }, { op: 'status', status: 'brine', n: 2, per: 'kindle', each: 1 }],
    text: 'Deal {n0} damage. Apply {n1} Brine, plus 1 for each Kindle you have.',
    up: { fx: [{ op: 'attack', n: 6 }, { op: 'status', status: 'brine', n: 3, per: 'kindle', each: 1 }] } },
  { id: 'steamVent', name: 'Steam Vent', type: 'attack', rarity: 'uncommon', arche: 'glue', cost: 1, target: 'enemy',
    art: 'steam', fx: [{ op: 'attack', n: 6 }, { op: 'status', status: 'brine', n: 3, tide: 'high' }, { op: 'status', status: 'soaked', n: 2, tide: 'low' }],
    text: 'Deal {n0} damage.\nFlow: apply {n1} Brine.\nEbb: apply {n2} Soaked.',
    up: { fx: [{ op: 'attack', n: 8 }, { op: 'status', status: 'brine', n: 4, tide: 'high' }, { op: 'status', status: 'soaked', n: 3, tide: 'low' }] } },
  { id: 'lamplitTide', name: 'Lamplit Tide', type: 'skill', rarity: 'uncommon', arche: 'glue', cost: 1,
    art: 'lamp', fx: [{ op: 'turnTide' }, kindle(1)], text: 'Turn the tide. Gain {n1} Kindle.',
    up: { fx: [{ op: 'turnTide' }, kindle(1), { op: 'guard', n: 5 }], text: 'Turn the tide. Gain {n1} Kindle and {n2} Guard.' } },
  { id: 'turnabout', name: 'Turnabout', type: 'skill', rarity: 'uncommon', arche: 'glue', cost: 1, burn: true,
    art: 'eddy', fx: [{ op: 'turnTide' }, { op: 'recover', from: 'discard' }, { op: 'guard', n: 4 }],
    text: 'Turn the tide. Return the top card of your discard pile to your hand. Gain {n2} Guard. Burn.',
    up: { cost: 0, fx: [{ op: 'turnTide' }, { op: 'recover', from: 'discard' }, { op: 'guard', n: 6 }] } },
  { id: 'stormLantern', name: 'Storm Lantern', type: 'attack', rarity: 'rare', arche: 'glue', cost: 2,
    art: 'storm', fx: [{ op: 'attack', n: 4, per: 'ash', each: 2, to: 'all' }, { op: 'attack', n: 4, per: 'ash', each: 2, to: 'all', tide: 'high' }],
    text: 'Deal {n0} damage to ALL enemies, plus 2 for each card in your Ash.\nFlow: do it again.',
    up: { fx: [{ op: 'attack', n: 7, per: 'ash', each: 2, to: 'all' }, { op: 'attack', n: 7, per: 'ash', each: 2, to: 'all', tide: 'high' }] } },
  { id: 'lastLight', name: 'Last Light', type: 'skill', rarity: 'rare', arche: 'glue', cost: 1,
    art: 'flare', fx: [{ op: 'burnHand', perCard: [kindle(1), { op: 'draw', n: 1 }] }],
    text: 'Burn every other unmoored card in your hand. For each, gain 1 Kindle and draw 1 card.', up: { cost: 0 } },
];

const BY_ID = new Map(CARDS.map((card) => [card.id, card]));

/** Every card id, in library order. */
export const CARD_IDS = Object.freeze(CARDS.map((card) => card.id));

/** The card's definition, upgraded when `up` is true. Throws on an unknown id. */
export function getCardDef(id, up = false) {
  const base = BY_ID.get(id);
  if (!base) throw new Error(`cardLibrary: unknown card ${id}`);
  if (!up) return base;
  return { ...base, ...base.up, name: `${base.name}+`, upgraded: true };
}

/** Whether a card can be upgraded (every card can, unless it is flotsam). */
export function canUpgrade(id) {
  return BY_ID.get(id)?.type !== 'junk';
}

/** Cards a reward or shop may offer: no tokens, no basics. */
export function draftableCards() {
  return CARDS.filter((card) => !card.token && card.rarity !== 'basic');
}

/** The ten-card deck every run starts with. */
export const STARTING_DECK = Object.freeze([
  'oarStrike', 'oarStrike', 'oarStrike', 'oarStrike', 'oarStrike',
  'shellGuard', 'shellGuard', 'shellGuard', 'shellGuard',
  'tideBell',
]);
