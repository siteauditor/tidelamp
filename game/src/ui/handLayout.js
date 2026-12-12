// Where each card in hand sits: a shallow fan along the bottom edge that tightens as the hand grows, a hovered
// or selected card lifted and enlarged with its neighbours spread aside. Pure geometry in stage pixels.

/**
 * Placement of card `index` of `count`: { x, y, rotate, scale, z } where x, y is the card's top-left corner.
 * `raised` is the index of the hovered or selected card, or -1.
 */
export function cardPlacement(index, count, raised = -1) {
  const step = count > 1 ? Math.min(MAX_STEP, (HAND_SPAN - CARD_WIDTH) / (count - 1)) : 0;
  const first = HAND_CENTRE_X - ((count - 1) * step) / 2 - CARD_WIDTH / 2;
  const offset = index - (count - 1) / 2;
  let x = first + index * step;
  // A shallow arc, capped so the outer cards of a big hand never dip below the stage's bottom edge.
  const reach = Math.min(Math.abs(offset), 4);
  let y = REST_TOP + reach * reach * 1.5;
  let rotate = Math.sign(offset) * reach * TILT;
  let scale = 1;
  let z = 10 + index;
  if (raised >= 0 && raised < count) {
    if (index === raised) {
      y = LIFT_TOP;
      rotate = 0;
      scale = LIFT_SCALE;
      z = 30;
      x = Math.min(Math.max(x, 160), 1040 - CARD_WIDTH);
    } else {
      const distance = index - raised;
      x += Math.sign(distance) * SPREAD / Math.max(1, Math.abs(distance) * 0.75);
      // Parted neighbours stay clear of the lantern on the left and the turn tabs on the right.
      x = Math.min(Math.max(x, HAND_LEFT), HAND_RIGHT - CARD_WIDTH);
    }
  }
  return { x: Math.round(x), y: Math.round(y), rotate, scale, z };
}

/** CSS transform for a placement. */
export function placementTransform(place) {
  return `translate(${place.x}px, ${place.y}px) rotate(${place.rotate.toFixed(2)}deg) scale(${place.scale})`;
}

/** The hand index under a stage point, preferring the raised card, or -1. */
export function cardIndexAt(x, y, count, raised = -1) {
  if (raised >= 0) {
    const place = cardPlacement(raised, count, raised);
    if (x >= place.x && x <= place.x + CARD_WIDTH * place.scale && y >= place.y) return raised;
  }
  for (let index = count - 1; index >= 0; index -= 1) {
    const place = cardPlacement(index, count, raised);
    if (x >= place.x && x <= place.x + CARD_WIDTH && y >= place.y) return index;
  }
  return -1;
}

export const CARD_WIDTH = 192;
export const CARD_HEIGHT = 264;
const HAND_CENTRE_X = 592;
const HAND_SPAN = 816;
const HAND_LEFT = 164;
const HAND_RIGHT = 1036;
const REST_TOP = 492;
const LIFT_TOP = 452;
const LIFT_SCALE = 1.15;
const MAX_STEP = 152;
const SPREAD = 44;
const TILT = 1.6;
