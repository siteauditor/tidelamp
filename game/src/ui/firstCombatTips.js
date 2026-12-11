// The four first-combat tips: energy, intents, tide and Moor, one at a time on a paper slip, with an amber ring
// on the thing each explains. "Got it" (or G) puts a tip away for good and brings the next; the slips never
// block play, so a keeper who knows the game can ignore them.

import { loadSeenTips, markTipSeen } from '../core/saveRun.js';

/** Show the first unseen tip over a combat view; returns a key handler for G. */
export function attachFirstCombatTips(view) {
  const slip = document.createElement('div');
  slip.className = 'tip-slip paper inked';
  slip.setAttribute('role', 'note');
  view.root.appendChild(slip);
  // The slip's own clicks never reach the hand's pointer handling (a raised card must not be played by them).
  for (const type of ['pointerdown', 'pointerup']) slip.addEventListener(type, (event) => event.stopPropagation());
  slip.addEventListener('click', (event) => { if (event.target.closest('[data-tip-done]')) dismiss(); });

  let current = null;
  const show = () => {
    view.root.querySelector('.is-tip-target')?.classList.remove('is-tip-target');
    const seen = new Set(loadSeenTips());
    current = TIPS.find((tip) => !seen.has(tip.id)) ?? null;
    slip.classList.toggle('is-shown', Boolean(current));
    if (!current) return;
    slip.innerHTML = `<span class="label">${current.title}</span><p>${current.text}</p>`
      + '<button class="tab" data-tip-done>Got it<span class="key">G</span></button>';
    view.root.querySelector(current.target)?.classList.add('is-tip-target');
  };
  const dismiss = () => {
    if (!current) return;
    markTipSeen(current.id);
    show();
  };
  show();
  return {
    onKey(key) {
      if (!current || (key !== 'g' && key !== 'G')) return false;
      dismiss();
      return true;
    },
  };
}

const TIPS = [
  { id: 'energy', title: 'Energy', target: '.energy-lantern', text: 'Each card costs the number in its corner. The lantern refills to 3 at the start of every turn.' },
  { id: 'intents', title: 'Signal flags', target: '.enemy:not(.is-dead) .intent-slot', text: 'Each flag shows what that enemy does next. The number is the damage it will deal; hover a flag for the rest.' },
  { id: 'tide', title: 'The tide', target: '.tide-gauge', text: 'The tide turns at the end of every round. Flow lines on cards work at high tide, Ebb lines at low tide.' },
  { id: 'moor', title: 'Moor', target: '.moor-button', text: 'Once a turn, moor a card to keep it in hand for the next turn: raise it, then press M or the Moor button.' },
];
