// The ship's log (L): recent events written as short lines, newest first, so a busy turn can be read back.

import { getCardDef } from '../data/cardLibrary.js';
import { getKeepsakeDef } from '../data/keepsakes.js';

const ROOM_WORDS = {
  fight: 'a skirmish', elite: 'an elite\'s lair', rest: 'a quiet island', shop: 'the floating market', event: 'unknown waters',
  treasure: 'a wreck', boss: 'the beacon rock',
};

function nameOf(run, ref) {
  if (ref === 'player') return 'The keeper';
  return run.combat?.enemies.find((enemy) => enemy.uid === ref)?.name ?? 'An enemy';
}

function cardName(run, uid) {
  const card = run.combat?.cards[uid];
  return card ? getCardDef(card.id, card.up).name : 'a card';
}

/** One log line for an event, or null for events not worth a line. */
export function describeEvent(run, event) {
  switch (event.type) {
    case 'turn': return `<b>Turn ${event.turn}</b>, ${event.tide} tide.`;
    case 'play': return `Played <b>${cardName(run, event.uid)}</b>.`;
    case 'hit': return event.lost > 0
      ? `${nameOf(run, event.source)} hit ${nameOf(run, event.target).replace('The keeper', 'the keeper')} for <b>${event.lost}</b>${event.blocked ? ` (${event.blocked} blocked)` : ''}.`
      : `${nameOf(run, event.target)} blocked ${event.blocked}.`;
    case 'hpLoss': return event.amount > 0 ? `${nameOf(run, event.target)} lost ${event.amount} HP to ${event.cause}.` : null;
    case 'death': return `${nameOf(run, event.uid)} sank.`;
    case 'tide': return `The tide turned <b>${event.tide}</b>${event.cause === 'card' ? ' by your hand' : ''}.`;
    case 'moor': return `Moored <b>${cardName(run, event.uid)}</b>.`;
    case 'burn': return `Burnt ${cardName(run, event.uid)}.`;
    case 'phaseTwo': return `<b>${event.name}</b> rises.`;
    case 'keepsake': return event.hook ? `${getKeepsakeDef(event.id).name} stirred.` : `Took the ${getKeepsakeDef(event.id).name}.`;
    case 'victory': return '<b>Victory.</b> The water stills.';
    case 'defeat': return '<b>The lantern went out.</b>';
    case 'cardAdded': return `Added ${getCardDef(event.id).name} to the deck.`;
    case 'upgrade': return `Upgraded to ${event.name}.`;
    case 'heal': return event.amount > 0 && !event.target ? `Mended ${event.amount} HP.` : null;
    case 'hurt': return `Lost ${event.amount} HP.`;
    case 'maxHp': return `Max HP ${event.amount > 0 ? 'rose' : 'fell'} by ${Math.abs(event.amount)}.`;
    case 'pearls': return event.amount > 0 ? `Gained ${event.amount} pearls.` : `Spent ${-event.amount} pearls.`;
    case 'cardRemoved': return `Cut ${getCardDef(event.id).name} from the deck.`;
    case 'summon': return `${nameOf(run, event.uid)} joined the fight.`;
    case 'actStart': return `<b>Act ${event.act}</b> begins.`;
    case 'enterRoom': return `Rowed to ${ROOM_WORDS[event.room] ?? event.room}.`;
    default: return null;
  }
}
