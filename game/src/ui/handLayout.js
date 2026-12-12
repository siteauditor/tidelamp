// Where each card in hand sits: a shallow fan low along the bottom edge, its cards printed at 0.78 (150 x 206) so
// the hand stays below 70% of the stage and the scene above it stays clear. Up to five cards sit side by side;
// from six on the fan tightens inside the same span instead of growing. A hovered or selected card rises to a
// little over full size so its whole text reads, and its neighbours part. Pure geometry in stage pixels.
//
// Cards scale about their bottom centre (cards.css), so a placement's x, y is the unscaled 192 x 264 box: the
// printed card spans x + 96 -/+ 96 * scale across and y + 264 * (1 - scale) to y + 264 down.

export const CARD_WIDTH = 192;
export const CARD_HEIGHT = 264;
/** The printed size of a resting card in hand: 150 x 206. */
export const HAND_SCALE = 0.78;
/** A raised card: 204 x 280, its full text. */
const RAISE_SCALE = 1.06;
const HAND_CENTRE_X = 590;
/** The widest the fan grows, from the first card's left edge to the last card's right edge. */
const HAND_SPAN = 840;
/** Parted and raised cards keep clear of the lantern on the left and the End turn button on the right. */
const HAND_LEFT = 156;
const HAND_RIGHT = 1024;
/** Bottom edges: the middle card rests with its top at y 560, a raised card with its top at y 510. */
const REST_BOTTOM = 766;
const RAISE_BOTTOM = 790;
const MAX_STEP = 140;
const SPREAD = 40;
const TILT = 1.6;
const DIP = 1.2;

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

/**
 * Placement of card `index` of `count`: { x, y, rotate, scale, z } where x, y is the unscaled card's top-left.
 * `raised` is the index of the hovered or selected card, or -1.
 */
export function cardPlacement(index, count, raised = -1) {
  const printed = CARD_WIDTH * HAND_SCALE;
  const step = count > 1 ? Math.min(MAX_STEP, (HAND_SPAN - printed) / (count - 1)) : 0;
  const offset = index - (count - 1) / 2;
  let centre = HAND_CENTRE_X + offset * step;
  // A shallow arc, capped so the outer cards of a big hand never dip below the stage's bottom edge.
  const reach = Math.min(Math.abs(offset), 4);
  let bottom = REST_BOTTOM + reach * reach * DIP;
  let rotate = Math.sign(offset) * reach * TILT;
  let scale = HAND_SCALE;
  let z = 10 + index;
  if (raised >= 0 && raised < count) {
    if (index === raised) {
      scale = RAISE_SCALE;
      bottom = RAISE_BOTTOM;
      rotate = 0;
      z = 30;
      const half = (CARD_WIDTH * RAISE_SCALE) / 2;
      centre = clamp(centre, HAND_LEFT + half, HAND_RIGHT - half);
    } else {
      const distance = index - raised;
      centre += Math.sign(distance) * SPREAD / Math.max(1, Math.abs(distance) * 0.75);
      centre = clamp(centre, HAND_LEFT + printed / 2, HAND_RIGHT - printed / 2);
    }
  }
  return { x: Math.round(centre - CARD_WIDTH / 2), y: Math.round(bottom - CARD_HEIGHT), rotate, scale, z };
}

/** CSS transform for a placement. */
export function placementTransform(place) {
  return `translate(${place.x}px, ${place.y}px) rotate(${place.rotate.toFixed(2)}deg) scale(${place.scale})`;
}

/** The middle of a placed card's printed top edge, where the targeting arc leaves it. */
export function cardTopCentre(place) {
  return { x: place.x + CARD_WIDTH / 2, y: place.y + CARD_HEIGHT * (1 - place.scale) };
}
