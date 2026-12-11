// Sound effects synthesized with WebAudio, no files: a paper flick for draws, a thump for plays, a struck hit,
// a shell clack for Guard, a rising wash for the tide, a chime for pearls, a dull buzz for a refused purchase, chords for victory and defeat.
// The board also keeps the act's ambient loop playing. The audio context starts on the first input, as browsers require.

import { startActLoop } from './ambientLoop.js';

/** A sound player bound to the settings; call `unlock()` from the first input. */
export function createSoundBoard(settings) {
  const board = { context: null, settings, wantedAct: 0, loop: null };
  const musicVolume = () => settings.master * settings.music;
  board.unlock = () => {
    if (board.context) return;
    const AudioContextType = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextType) return;
    board.context = new AudioContextType();
    if (board.wantedAct) board.loop = startActLoop(board.context, board.wantedAct, musicVolume);
  };
  board.play = (name) => playRecipe(board, RECIPES[name]);
  /** Play the act's loop (0 for silence); switching acts fades one loop out as the next begins. */
  board.setAct = (act) => {
    board.wantedAct = act;
    if (!board.context || board.loop?.act === act) return;
    board.loop?.stop();
    board.loop = act ? startActLoop(board.context, act, musicVolume) : null;
  };
  /** Follow a change of the master or music volume. */
  board.refreshMusic = () => board.loop?.refresh();
  return board;
}

/** Play one effect: its tones (a sweep or a chord) and a burst of fading noise, at the effects volume. */
function playRecipe(board, recipe) {
  const context = board.context;
  if (!context || !recipe) return;
  const volume = board.settings.master * board.settings.effects;
  if (volume <= 0) return;
  const now = context.currentTime;
  const output = context.createGain();
  output.gain.setValueAtTime(recipe.gain * volume, now);
  output.gain.exponentialRampToValueAtTime(0.0001, now + recipe.length);
  output.connect(context.destination);
  const tones = recipe.chord ?? [recipe.from];
  tones.forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    oscillator.type = recipe.wave ?? 'triangle';
    oscillator.frequency.setValueAtTime(frequency, now + index * 0.06);
    if (recipe.to) oscillator.frequency.exponentialRampToValueAtTime(recipe.to, now + recipe.length);
    oscillator.connect(output);
    oscillator.start(now + index * 0.06);
    oscillator.stop(now + recipe.length + 0.05);
  });
  if (recipe.noise) {
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * recipe.length), context.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 12345;
    for (let index = 0; index < data.length; index += 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[index] = ((seed / 0x7fffffff) * 2 - 1) * (1 - index / data.length);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    const noiseGain = context.createGain();
    noiseGain.gain.value = recipe.noise;
    source.connect(noiseGain);
    noiseGain.connect(output);
    source.start(now);
  }
}

/** Each effect: oscillator wave, sweep from and to (Hz), length (s), gain, and how much noise. */
const RECIPES = {
  draw: { wave: 'triangle', from: 880, to: 1320, length: 0.06, gain: 0.08, noise: 0.05 },
  play: { wave: 'sine', from: 220, to: 140, length: 0.12, gain: 0.22, noise: 0.08 },
  hit: { wave: 'square', from: 160, to: 60, length: 0.16, gain: 0.16, noise: 0.25 },
  guard: { wave: 'triangle', from: 520, to: 480, length: 0.1, gain: 0.12, noise: 0.12 },
  tide: { wave: 'sine', from: 180, to: 360, length: 0.45, gain: 0.12, noise: 0.18 },
  pearls: { wave: 'triangle', from: 1320, to: 1760, length: 0.14, gain: 0.1, noise: 0 },
  deny: { wave: 'square', from: 140, to: 120, length: 0.09, gain: 0.08, noise: 0 },
  victory: { chord: [392, 494, 587, 784], length: 0.9, gain: 0.1 },
  defeat: { chord: [220, 208, 175], length: 1.1, gain: 0.1 },
};
