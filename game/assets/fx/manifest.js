// Effect flipbooks in game/assets/fx/<name>.webp: frames in rows of `cols`, frame 0 top-left, blended like
// the actor sprites. Per effect:
//   cell: [w, h] pixels of one frame
//   origin: [u, v] in the cell (v from the top) of the struck figure's water point, where the effect is pinned
//   centre: [u, v] of the figure's middle, for pinning on a body that hangs above the water
//   width: the cell's width in units of a figure two units tall above the water
export const FX = {
  splash: { frames: 16, cols: 4, fps: 16, cell: [384, 288], origin: [0.5, 0.7916], centre: [0.5, 0.3205], width: 2.8 },
  surge: { frames: 16, cols: 4, fps: 16, cell: [384, 288], origin: [0.5, 0.7916], centre: [0.5, 0.3205], width: 2.8 },
  impact: { frames: 10, cols: 4, fps: 20, cell: [320, 320], origin: [0.5, 0.8793], centre: [0.5, 0.5], width: 2.6 },
  slash: { frames: 8, cols: 4, fps: 18, cell: [320, 320], origin: [0.5, 0.8793], centre: [0.5, 0.5], width: 2.6 },
  death: { frames: 16, cols: 4, fps: 12, cell: [320, 400], origin: [0.5, 0.8778], centre: [0.5, 0.5495], width: 2.4 },
  guard: { frames: 12, cols: 4, fps: 16, cell: [320, 400], origin: [0.3659, 0.7883], centre: [0.3654, 0.4848], width: 2.6 },
  ember: { frames: 12, cols: 4, fps: 14, cell: [320, 400], origin: [0.5, 0.8451], centre: [0.5, 0.5165], width: 2.4 },
};
