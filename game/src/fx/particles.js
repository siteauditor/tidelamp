// Ink particles: a hit throws a few chips of ink and spot colour that arc and fall. Seeded per burst so a
// replay looks the same; square chips, no glow.

import { createStreams, nextFloat } from '../core/seededRandom.js';

/** Chips for one hit at a stage point. */
export function spawnInkBurst(x, y, ink, spot, seed) {
  const rng = createStreams(`burst-${seed}`);
  const chips = [];
  for (let index = 0; index < 10; index += 1) {
    const angle = -Math.PI / 2 + (nextFloat(rng, 'combat') - 0.5) * 2.4;
    const speed = 2.4 + nextFloat(rng, 'combat') * 3.4;
    chips.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: 3 + Math.floor(nextFloat(rng, 'combat') * 4),
      colour: index % 3 === 0 ? spot : ink, life: 420 + nextFloat(rng, 'combat') * 220, age: 0, spin: nextFloat(rng, 'combat') * 6,
    });
  }
  return chips;
}

/** Advance chips by `ms`; returns the ones still alive. */
export function stepParticles(chips, ms) {
  return chips.filter((chip) => {
    chip.age += ms;
    chip.x += chip.vx * (ms / 16);
    chip.y += chip.vy * (ms / 16);
    chip.vy += 0.32 * (ms / 16);
    chip.spin += 0.2;
    return chip.age < chip.life;
  });
}

/** Draw chips as small rotated squares. */
export function drawParticles(context, chips) {
  for (const chip of chips) {
    context.save();
    context.globalAlpha = Math.max(0, 1 - chip.age / chip.life);
    context.translate(chip.x, chip.y);
    context.rotate(chip.spin);
    context.fillStyle = chip.colour;
    context.fillRect(-chip.size / 2, -chip.size / 2, chip.size, chip.size);
    context.restore();
  }
}
