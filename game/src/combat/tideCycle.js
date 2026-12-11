// The tide: HIGH or LOW for a whole round (the player's turn and the enemy phase), flipping at the end of
// every round unless a lock holds it. "Turn the tide" flips it at once; the end-of-round flip still follows.
// Pure helpers only: the effect that turns the tide (and fires flip triggers) lives in cardEffects.js.

export const TIDES = Object.freeze(['high', 'low']);

/** The other tide. */
export function oppositeTide(tide) {
  return tide === 'high' ? 'low' : 'high';
}

/** Flip the tide now, counting the turn for tide-scaling cards. Mutates the combat state. */
export function flipTide(state) {
  state.tide = oppositeTide(state.tide);
  state.tideTurns += 1;
  state.tideTurnsThisTurn += 1;
  return state.tide;
}

/** The tide the next round will start with: a flip, unless the tide is locked through it. */
export function forecastTide(state) {
  return state.tideLock > 0 ? state.tide : oppositeTide(state.tide);
}

/** End-of-round flip: a lock spends one round instead of flipping. Returns true when the tide turned. */
export function endOfRoundTide(state) {
  if (state.tideLock > 0) {
    state.tideLock -= 1;
    return false;
  }
  flipTide(state);
  return true;
}

/** Whether a Flow (`'high'`) or Ebb (`'low'`) bonus applies to the player right now. */
export function tideBonusApplies(state, wanted, forPlayer) {
  if (!wanted) return true;
  if (forPlayer && state.bothTides) return true;
  return state.tide === wanted;
}

/** Short words for banners and the gauge. */
export function tideWord(tide) {
  return tide === 'high' ? 'High tide' : 'Low tide';
}
