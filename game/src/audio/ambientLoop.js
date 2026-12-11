// The quiet generative loop under each act: a drone on the root and fifth that swells slowly, and sparse plucked
// notes picked from the act's mode by a seeded generator, so each act has its own colour and never repeats exactly.
// Loops fade in and out, and follow the master and music volume while they play.

/** Start act `act`'s loop on `context`; `volume()` gives the current music volume. Returns a handle. */
export function startActLoop(context, act, volume) {
  const mood = ACT_MOODS[act] ?? ACT_MOODS[1];
  const now = context.currentTime;
  const bus = context.createGain();
  bus.gain.setValueAtTime(0.0001, now);
  bus.gain.setTargetAtTime(volume() * LOOP_LEVEL, now, 1.2);
  const soften = context.createBiquadFilter();
  soften.type = 'lowpass';
  soften.frequency.value = 1600;
  bus.connect(soften);
  soften.connect(context.destination);

  const sources = startDrone(context, bus, mood, now);
  let seed = 7919 * act;
  const next = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  let at = now + 1;
  const timer = setInterval(() => {
    while (at < context.currentTime + 0.4) {
      if (next() > mood.rest && volume() > 0) pluck(context, bus, mood, mood.notes[Math.floor(next() * mood.notes.length)], at);
      at += mood.beat * (next() < 0.2 ? 2 : 1);
    }
  }, 120);

  return {
    act,
    /** Follow a change of volume. */
    refresh: () => bus.gain.setTargetAtTime(volume() * LOOP_LEVEL, context.currentTime, 0.3),
    /** Fade out and stop. */
    stop: () => {
      clearInterval(timer);
      const end = context.currentTime;
      bus.gain.setTargetAtTime(0.0001, end, 0.4);
      for (const source of sources) source.stop(end + 2);
    },
  };
}

/** The drone: root an octave down and the fifth, their level breathing with a very slow wave. */
function startDrone(context, bus, mood, now) {
  const swell = context.createOscillator();
  swell.frequency.value = 0.07;
  const swellDepth = context.createGain();
  swellDepth.gain.value = 0.01;
  swell.connect(swellDepth);
  const sources = [swell];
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
  return sources;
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

/** Each act's root, mode (semitones from the root), beat in seconds, chance of a rest and pluck wave. */
const ACT_MOODS = {
  1: { root: 146.83, notes: [0, 3, 5, 7, 9, 10, 12], beat: 0.75, rest: 0.45, wave: 'triangle' },
  2: { root: 110, notes: [0, 3, 5, 7, 8, 12, 15], beat: 0.9, rest: 0.5, wave: 'triangle' },
  3: { root: 82.41, notes: [0, 1, 5, 7, 8, 12, 13], beat: 1.1, rest: 0.55, wave: 'sine' },
};
/** The loop sits under the effects. */
const LOOP_LEVEL = 0.5;
