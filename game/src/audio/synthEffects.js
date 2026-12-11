// Sound effects synthesized with WebAudio, no files: a paper flick for draws, a thump for plays, a struck hit,
// a shell clack for Guard, a rising wash for the tide, a chime for pearls, a dull buzz for a refused purchase, chords for victory and defeat,
// and a quiet generative loop for each act. The audio context starts on the first input, as browsers require.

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

/**
 * The quiet loop under each act: a drone on the root and fifth, and sparse plucked notes picked from the act's
 * mode by a seeded generator, so each act has its own colour. Semitones are counted from the root.
 */
const ACT_MOODS = {
  1: { root: 146.83, notes: [0, 3, 5, 7, 9, 10, 12], beat: 0.75, rest: 0.45, wave: 'triangle' },
  2: { root: 110, notes: [0, 3, 5, 7, 8, 12, 15], beat: 0.9, rest: 0.5, wave: 'triangle' },
  3: { root: 82.41, notes: [0, 1, 5, 7, 8, 12, 13], beat: 1.1, rest: 0.55, wave: 'sine' },
};
const MUSIC_LEVEL = 0.5;

/** A sound player bound to the settings; call `unlock()` from the first input. */
export function createSoundBoard(settings) {
  const board = { context: null, settings, wantedAct: 0, music: null };
  board.unlock = () => {
    if (board.context) return;
    const AudioContextType = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextType) return;
    board.context = new AudioContextType();
    if (board.wantedAct) startMusic(board, board.wantedAct);
  };
  board.play = (name) => playRecipe(board, RECIPES[name]);
  /** Play the act's loop (0 for silence); switching acts fades one loop out as the next begins. */
  board.setAct = (act) => {
    board.wantedAct = act;
    if (!board.context || board.music?.act === act) return;
    stopMusic(board);
    if (act) startMusic(board, act);
  };
  /** Follow a change of the master or music volume. */
  board.refreshMusic = () => {
    if (board.music) board.music.bus.gain.setTargetAtTime(musicVolume(board), board.context.currentTime, 0.3);
  };
  return board;
}

function musicVolume(board) {
  return board.settings.master * board.settings.music * MUSIC_LEVEL;
}

function startMusic(board, act) {
  const context = board.context;
  const mood = ACT_MOODS[act] ?? ACT_MOODS[1];
  const now = context.currentTime;
  const bus = context.createGain();
  bus.gain.setValueAtTime(0.0001, now);
  bus.gain.setTargetAtTime(musicVolume(board), now, 1.2);
  const soften = context.createBiquadFilter();
  soften.type = 'lowpass';
  soften.frequency.value = 1600;
  bus.connect(soften);
  soften.connect(context.destination);

  const sources = [];
  const swell = context.createOscillator();
  swell.frequency.value = 0.07;
  const swellDepth = context.createGain();
  swellDepth.gain.value = 0.01;
  swell.connect(swellDepth);
  for (const ratio of [0.5, 0.75]) {
    const drone = context.createOscillator();
    drone.type = 'sine';
    drone.frequency.value = mood.root * ratio;
    const level = context.createGain();
    level.gain.value = 0.03;
    swellDepth.connect(level.gain);
    drone.connect(level);
    level.connect(bus);
    drone.start(now);
    sources.push(drone);
  }
  swell.start(now);
  sources.push(swell);

  let seed = 7919 * act;
  const next = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  let at = now + 1;
  const timer = setInterval(() => {
    while (at < context.currentTime + 0.4) {
      if (next() > mood.rest && musicVolume(board) > 0) pluck(context, bus, mood, mood.notes[Math.floor(next() * mood.notes.length)], at);
      at += mood.beat * (next() < 0.2 ? 2 : 1);
    }
  }, 120);
  board.music = { act, bus, sources, timer };
}

function pluck(context, bus, mood, semitone, at) {
  const tone = context.createOscillator();
  tone.type = mood.wave;
  tone.frequency.value = mood.root * 2 ** (semitone / 12);
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0.0001, at);
  envelope.gain.exponentialRampToValueAtTime(0.06, at + 0.04);
  envelope.gain.exponentialRampToValueAtTime(0.0001, at + 2.2);
  tone.connect(envelope);
  envelope.connect(bus);
  tone.start(at);
  tone.stop(at + 2.3);
}

function stopMusic(board) {
  const music = board.music;
  if (!music) return;
  board.music = null;
  clearInterval(music.timer);
  const now = board.context.currentTime;
  music.bus.gain.setTargetAtTime(0.0001, now, 0.4);
  for (const source of music.sources) source.stop(now + 2);
}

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
