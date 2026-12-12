// Frame animation for the rendered actors: game/assets/sprites/anim/<kind>_<action>.webp, each with a half-size
// <kind>_<action>_n.webp normal sheet sampled with the same frame coordinates. Frames run in rows of `cols`,
// frame 0 top-left, and every sheet of a kind shares one cell so switching action never jumps.
//   cell: [w, h] pixels of one frame
//   base: [left, top, right, bottom] of the still <kind>.webp inside a cell, as fractions of the cell; the
//     still's waterline, head and lantern stay in still-picture space and the plane grows to cover the cell
//   actions: idle loops; attack lands its blow on frame `impact`; hit plays from a blow; death holds its end
const ACTIONS = {
  idle: { frames: 16, cols: 4, fps: 8, loop: true },
  attack: { frames: 10, cols: 4, fps: 15, impact: 4 },
  hit: { frames: 6, cols: 4, fps: 15 },
  death: { frames: 10, cols: 4, fps: 10 },
};

const kind = (cell, base) => ({ cell, base, ...ACTIONS });

export const ANIM = {
  keeper: kind([480, 252], [-0.0099, 0.0147, 0.9954, 1.0076]),
  wreckCrab: kind([480, 352], [-0.0142, 0.037, 1.0115, 1.0177]),
  gullWraith: kind([326, 480], [0.0468, 0.2585, 0.958, 0.9778]),
  kelpStrangler: kind([480, 364], [0.072, 0.047, 0.978, 0.9967]),
  brineLeech: kind([324, 480], [0.3039, 0.0289, 0.9898, 1.0125]),
  siltSpitter: kind([480, 276], [0.0758, 0.006, 1.0108, 1.0176]),
  lampMoth: kind([320, 480], [0.2047, 0.0822, 0.9565, 0.8956]),
  drownedBosun: kind([452, 480], [0.0863, 0.0246, 1.0077, 0.9166]),
  bellDiver: kind([482, 600], [0.0117, 0.0069, 0.9835, 0.8123]),
  rustEel: kind([364, 480], [0.1761, 0.0265, 0.9511, 1.013]),
  barnacleBrute: kind([436, 480], [0.1297, 0.1509, 0.9287, 0.9466]),
  harpoonWight: kind([480, 420], [0.1569, 0.057, 0.9799, 0.9994]),
  broodHulk: kind([458, 480], [0.0195, 0.052, 0.9719, 0.8684]),
  motherOfHulls: kind([600, 508], [0.0205, 0.0016, 1.0036, 1.013]),
  hullCrab: kind([480, 358], [0.0163, 0.0335, 1.0034, 1.0171]),
  lanternAngler: kind([470, 480], [0.0679, 0.0802, 0.9973, 0.872]),
  tideRay: kind([480, 444], [-0.0122, 0.0711, 0.9612, 0.9796]),
  choirWisp: { ...kind([480, 394], [0.1642, 0.016, 0.9067, 0.9779]), blend: 100 },
  moonfish: kind([406, 480], [0.0679, 0.0126, 0.9905, 0.9991]),
  abyssWarden: kind([480, 350], [0.1035, 0.088, 0.9657, 0.9333]),
  undertow: kind([600, 448], [0.0992, 0.0066, 1.0099, 0.9174]),
};
