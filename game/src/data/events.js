// The unknown islands: eight encounters, each with two or three choices that trade one thing for another.
// A choice lists run effects (hp, maxHp, pearls, addCard, upgradeRandom, keepsake, pick, fight) that
// run/eventRoom.js applies in order, an optional cost it `needs` the keeper to afford, and the line the
// outcome prints. Every word here is the game's own.

const EVENTS = [
  { id: 'drownedChapel', title: 'The Drowned Chapel', art: 'bell',
    text: 'A chapel roof breaks the water. Far below, a bell still swings with the current.',
    choices: [
      { label: 'Dive for the bell', detail: 'Lose 8 HP. Gain a random rare card.', effects: [{ op: 'hp', n: -8 }, { op: 'addCard', rarity: 'rare' }],
        outcome: 'Cold water, then bronze in your hands. You surface coughing, with something worth keeping.' },
      { label: 'Pray on the steps', detail: 'Heal 12 HP.', effects: [{ op: 'hp', n: 12 }],
        outcome: 'You sit on the drowned steps until the bell goes quiet. Your hands stop shaking.' },
      { label: 'Row on', detail: 'Nothing happens.', effects: [], outcome: 'You leave the bell to the fish.' },
    ] },
  { id: 'pearlDiver', title: 'The Pearl Diver\'s Raft', art: 'pearl',
    text: 'An old diver sits on a raft of lashed doors, sorting pearls by feel. She trades in favours.',
    choices: [
      { label: 'Pay her to lighten your load', detail: 'Pay 50 pearls. Remove a card from your deck.', needs: { pearls: 50 },
        effects: [{ op: 'pearls', n: -50 }, { op: 'pick', kind: 'remove' }], outcome: 'She takes the card without a word and drops it over the side.' },
      { label: 'Dive the bed for her', detail: 'Lose 7 HP. Gain 60 pearls.', needs: { hp: 7 }, effects: [{ op: 'hp', n: -7 }, { op: 'pearls', n: 60 }],
        outcome: 'The oyster bed cuts your palms, but she pays fairly.' },
      { label: 'Leave her be', detail: 'Nothing happens.', effects: [], outcome: 'She does not look up as you pass.' },
    ] },
  { id: 'lamplighterCache', title: 'The Lamplighter\'s Cache', art: 'lantern',
    text: 'A keeper before you hid supplies in a hollow buoy: oil, wicks, a note in a hand you almost know.',
    choices: [
      { label: 'Take the oil', detail: 'Add 2 Lamp Oil to your deck.', effects: [{ op: 'addCard', id: 'lampOil', count: 2 }],
        outcome: 'Two flasks, still sealed. They will burn bright when you need them.' },
      { label: 'Trim every wick', detail: 'Upgrade 2 random cards. Lose 6 max HP.', effects: [{ op: 'upgradeRandom', n: 2 }, { op: 'maxHp', n: -6 }],
        outcome: 'You work through the night by the old keeper\'s notes. It costs you sleep you will not get back.' },
      { label: 'Leave it for the next keeper', detail: 'Nothing happens.', effects: [], outcome: 'You seal the buoy again and add your own line to the note.' },
    ] },
  { id: 'kelpForest', title: 'A Kelp Forest', art: 'kelp',
    text: 'The channel ahead is choked with kelp taller than a mast. Something glints in the stems.',
    choices: [
      { label: 'Cut straight through', detail: 'Lose 11 HP. Gain a keepsake.', needs: { hp: 11 }, effects: [{ op: 'hp', n: -11 }, { op: 'keepsake' }],
        outcome: 'The kelp fights back, but the glint was real.' },
      { label: 'Drift round the edge', detail: 'Gain 30 pearls. Add a Wreck Scar to your deck.', effects: [{ op: 'pearls', n: 30 }, { op: 'addCard', id: 'wreckScar' }],
        outcome: 'You pick pearls from the drift, and the hull scrapes a reef you never saw.' },
      { label: 'Turn back', detail: 'Nothing happens.', effects: [], outcome: 'There are other channels.' },
    ] },
  { id: 'tideStone', title: 'The Tide Stone', art: 'stone',
    text: 'A standing stone, notched with ten thousand tides. Lay a hand on it and it answers one question.',
    choices: [
      { label: 'Ask about the flood', detail: 'Upgrade a card of your choice.', effects: [{ op: 'pick', kind: 'upgrade' }],
        outcome: 'The stone shows you a better way to hold the oar.' },
      { label: 'Ask about the ebb', detail: 'Raise your max HP by 7.', effects: [{ op: 'maxHp', n: 7 }],
        outcome: 'You learn when to rest, and you feel it in your bones.' },
      { label: 'Break off a notch', detail: 'Gain 45 pearls. Add a Wreck Scar to your deck.', effects: [{ op: 'pearls', n: 45 }, { op: 'addCard', id: 'wreckScar' }],
        outcome: 'The chip is worth something at market. The sea does not forget.' },
    ] },
  { id: 'merrowWreck', title: 'Wreck of the Merrow', art: 'hull',
    text: 'A schooner lies on her side, hold half-flooded. Something moves in the dark below the hatch.',
    choices: [
      { label: 'Search the hold', detail: 'Fight what lives there. Win spoils and 30 more pearls.', effects: [{ op: 'fight', bonusPearls: 30 }],
        outcome: 'It was guarding the purser\'s chest.' },
      { label: 'Pry off the figurehead', detail: 'Gain a keepsake. Add a Wreck Scar to your deck.', effects: [{ op: 'keepsake' }, { op: 'addCard', id: 'wreckScar' }],
        outcome: 'She comes away with a groan, and the wreck shifts and gashes your hull.' },
      { label: 'Let her sleep', detail: 'Nothing happens.', effects: [], outcome: 'You row past quietly.' },
    ] },
  { id: 'gullRock', title: 'Gull Rock', art: 'gull',
    text: 'A rock white with birds. The gulls watch your boat, and your bag.',
    choices: [
      { label: 'Feed the gulls', detail: 'Pay 30 pearls. Heal 20 HP.', needs: { pearls: 30 }, effects: [{ op: 'pearls', n: -30 }, { op: 'hp', n: 20 }],
        outcome: 'They settle round you like a warm coat. You sleep an hour, safe.' },
      { label: 'Take their eggs', detail: 'Lose 6 HP. Gain 55 pearls.', needs: { hp: 6 }, effects: [{ op: 'hp', n: -6 }, { op: 'pearls', n: 55 }],
        outcome: 'Speckled eggs fetch a good price. The beaks find you anyway.' },
      { label: 'Row wide of the rock', detail: 'Nothing happens.', effects: [], outcome: 'The gulls go back to shouting at the sea.' },
    ] },
  { id: 'ferryman', title: 'The Ferryman', art: 'oar',
    text: 'A hooded rower holds the narrows. "Every keeper pays," it says, "one way or another."',
    choices: [
      { label: 'Pay in blood', detail: 'Lose 12 HP. Remove a card from your deck.', needs: { hp: 12 }, effects: [{ op: 'hp', n: -12 }, { op: 'pick', kind: 'remove' }],
        outcome: 'The ferryman takes what you can spare, and one thing you would not miss.' },
      { label: 'Pay in pearls', detail: 'Pay 70 pearls. Gain a random rare card.', needs: { pearls: 70 }, effects: [{ op: 'pearls', n: -70 }, { op: 'addCard', rarity: 'rare' }],
        outcome: 'It counts the pearls twice, then hands you something wrapped in sailcloth.' },
      { label: 'Refuse', detail: 'Add a Wreck Scar to your deck.', effects: [{ op: 'addCard', id: 'wreckScar' }],
        outcome: 'You force the narrows. The ferryman\'s oar leaves its mark.' },
    ] },
];

const BY_ID = new Map(EVENTS.map((event) => [event.id, event]));

/** An event by id. Throws on an unknown id. */
export function getEventDef(id) {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`events: unknown event ${id}`);
  return def;
}

/** Every event id, in catalogue order. */
export const EVENT_IDS = Object.freeze(EVENTS.map((event) => event.id));
