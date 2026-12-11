// The single FIFO queue every effect resolves through. A card's effects go in listed order; triggers
// append behind them (powers in play order, then keepsakes in acquisition order, then enemies left to right);
// after every single effect the caller's death check runs. The queue is bounded so a runaway trigger loop
// fails loudly in tests instead of hanging the game.

/** Most effects one action may resolve before the engine declares a loop. */
export const MAX_QUEUE_STEPS = 600;

/**
 * A fresh resolution context: the state being changed, the events to replay, and the queue. `framer`, when
 * given, snapshots the displayed values after each event so the interface can replay them in step.
 */
export function createContext(state, framer = null) {
  return { state, events: [], queue: [], steps: 0, phaseStep: 'action', framer };
}

/** Record an event for the interface to play back, with a display frame when the context keeps them. */
export function emit(ctx, event) {
  if (ctx.framer) event.frame = ctx.framer(ctx.state);
  ctx.events.push(event);
}

/** Append one effect, with `base` fields (source, chosen target, card) merged in. */
export function enqueue(ctx, effect, base = {}) {
  ctx.queue.push({ ...effect, ...base });
}

/** Append a list of effects in order. */
export function enqueueAll(ctx, effects, base = {}) {
  for (const effect of effects ?? []) enqueue(ctx, effect, base);
}

/** Drop everything still queued (the combat ended mid-resolution). */
export function clearQueue(ctx) {
  ctx.queue.length = 0;
}

/**
 * Resolve effects first-in first-out until the queue is empty or the combat ends: `applyEffect(ctx, effect)`
 * resolves one, `afterEach(ctx)` checks deaths. Throws once more than MAX_QUEUE_STEPS effects resolve.
 */
export function drainQueue(ctx, applyEffect, afterEach) {
  while (ctx.queue.length > 0) {
    if (ctx.state.phase === 'won' || ctx.state.phase === 'lost') {
      clearQueue(ctx);
      break;
    }
    ctx.steps += 1;
    if (ctx.steps > MAX_QUEUE_STEPS) throw new Error(`effectQueue: more than ${MAX_QUEUE_STEPS} effects in one action`);
    const effect = ctx.queue.shift();
    applyEffect(ctx, effect);
    afterEach(ctx);
  }
}
