// Playing the hand with mouse and keyboard. Click a card to raise it, then click an enemy (attacks) or the
// table (everything else) to play it; or drag it past 6px and drop it on its target. An invalid drop returns
// the card with a shake; right click or Esc cancels. 1-9 select, arrows or Tab cycle targets, Enter or Space
// play, M moors the raised card, E ends the turn. Attacks draw a targeting line and preview their damage.

import { dispatchCombat, playBlocker } from '../combat/turnFlow.js';
import { cardDefOf } from '../combat/combatState.js';
import { cardPlacement, cardTopCentre } from './handLayout.js';
import { stageCentre } from '../fx/damageNumbers.js';
import { renderFrame, renderLive, targetOrder, updatePreview } from './combatScreen.js';
import { showTip } from './tooltips.js';

/** Wire the combat screen's inputs; returns the keyboard handler and the damage preview. */
export function attachHandInteraction(view) {
  const { root, app } = view;
  let drag = null;
  let pointer = { x: 640, y: 400 };

  const state = () => app.run.combat;
  const needsTarget = (uid) => cardDefOf(state(), uid).target === 'enemy';
  const relayout = () => { if (view.frame) renderFrame(view, view.frame); };
  const toStage = (event) => {
    const box = app.stage.getBoundingClientRect();
    const scale = box.width / 1280;
    return { x: (event.clientX - box.left) / scale, y: (event.clientY - box.top) / scale };
  };

  function select(uid) {
    view.finish();
    view.selected = uid;
    view.target = null;
    if (uid && needsTarget(uid)) view.target = targetOrder(view)[0] ?? null;
    if (uid && !needsTarget(uid)) view.target = null;
    renderLive(view);
    drawTargetLine();
  }

  function cancel() {
    if (!view.selected) return false;
    view.selected = null;
    view.target = null;
    renderLive(view);
    drawTargetLine();
    return true;
  }

  function play(uid, target = null) {
    const blocker = playBlocker(state(), uid, target ?? undefined);
    if (blocker || (needsTarget(uid) && !target)) {
      reject(uid, blocker ?? 'Choose a target');
      return;
    }
    view.selected = null;
    view.target = null;
    view.hovered = null;
    drawTargetLine();
    app.act({ type: 'combat', action: { type: 'play', uid, target: target ?? undefined } });
  }

  function reject(uid, reason) {
    const element = view.cardEls.get(uid);
    if (element) {
      element.classList.remove('is-shaking');
      element.getBoundingClientRect();
      element.classList.add('is-shaking');
      showTip(app, element, `<span class="label">Cannot play</span><p>${reason}.</p>`, 1200);
    }
    app.sound('deny');
    relayout();
  }

  function moor(uid) {
    if (!uid || state().moorUsed) return;
    view.selected = null;
    view.target = null;
    drawTargetLine();
    app.act({ type: 'combat', action: { type: 'moor', uid } });
  }

  function drawTargetLine() {
    const line = root.querySelector('.target-line');
    const [path, head] = line.querySelectorAll('path');
    const uid = view.selected;
    if (!uid || !needsTarget(uid) || drag?.moved) {
      path.setAttribute('d', '');
      head.setAttribute('d', '');
      return;
    }
    const hand = state().zones.hand;
    const place = cardPlacement(hand.indexOf(uid), hand.length, hand.indexOf(uid));
    const top = cardTopCentre(place);
    const start = { x: top.x, y: top.y + 8 };
    const anchor = view.target ? app.sea.anchorOf(view.target, 'center') : null;
    const targetElement = view.target ? view.enemyEls.get(view.target)?.querySelector('.figure') : null;
    const end = anchor?.visible ? anchor : targetElement ? stageCentre(app.stage, targetElement) : pointer;
    const control = { x: (start.x + end.x) / 2, y: Math.min(start.y, end.y) - 140 };
    path.setAttribute('d', `M${start.x} ${start.y} Q${control.x} ${control.y} ${end.x} ${end.y}`);
    const angle = Math.atan2(end.y - control.y, end.x - control.x);
    const tip = (distance, turn) => `${end.x + Math.cos(angle + turn) * distance} ${end.y + Math.sin(angle + turn) * distance}`;
    head.setAttribute('d', `M${tip(4, 0)} L${tip(18, 2.6)} L${tip(18, -2.6)} Z`);
  }

  function enemyAt(event) {
    const element = document.elementFromPoint(event.clientX, event.clientY)?.closest('.enemy');
    return element && !element.classList.contains('is-dead') ? element.dataset.uid : null;
  }

  root.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const card = event.target.closest('.hand .card');
    if (card && state().zones.hand.includes(card.dataset.uid)) {
      drag = { uid: card.dataset.uid, x: event.clientX, y: event.clientY, moved: false };
      card.setPointerCapture?.(event.pointerId);
    }
  });

  root.addEventListener('pointermove', (event) => {
    pointer = toStage(event);
    if (drag) {
      if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > DRAG_THRESHOLD) {
        drag.moved = true;
        select(drag.uid);
        view.cardEls.get(drag.uid)?.classList.add('is-dragging');
      }
      if (drag.moved) {
        const element = view.cardEls.get(drag.uid);
        if (element) element.style.transform = `translate(${pointer.x - 96}px, ${pointer.y - 132}px) scale(1.06)`;
        if (needsTarget(drag.uid)) {
          const over = enemyAt(event);
          if (over !== view.target) { view.target = over; renderLive(view); element?.classList.add('is-dragging'); if (element) element.style.transform = `translate(${pointer.x - 96}px, ${pointer.y - 132}px) scale(1.06)`; }
        }
        return;
      }
    }
    const card = event.target.closest('.hand .card');
    const hovered = card ? card.dataset.uid : null;
    if (hovered !== view.hovered && !view.selected) {
      view.hovered = hovered;
      relayout();
    }
    if (view.selected && needsTarget(view.selected)) {
      const over = enemyAt(event);
      if (over && over !== view.target) { view.target = over; renderLive(view); }
      drawTargetLine();
    }
  });

  root.addEventListener('pointerup', (event) => {
    if (event.button !== 0) return;
    const current = drag;
    drag = null;
    if (current?.moved) {
      view.cardEls.get(current.uid)?.classList.remove('is-dragging');
      if (needsTarget(current.uid)) {
        const over = enemyAt(event);
        if (over) play(current.uid, over);
        else reject(current.uid, 'Drop it on an enemy');
      } else if (pointer.y < TABLE_LINE) play(current.uid);
      else cancel() || relayout();
      return;
    }
    if (current) {
      if (view.selected === current.uid && !needsTarget(current.uid)) play(current.uid);
      else if (view.selected === current.uid) cancel();
      else select(current.uid);
      return;
    }
    const button = event.target.closest('[data-action], [data-pile]');
    if (button) {
      if (button.disabled) return;
      if (button.dataset.pile) app.openPile(button.dataset.pile);
      else if (button.dataset.action === 'endTurn') endTurn();
      else if (button.dataset.action === 'moor') moor(view.selected);
      else app.command(button.dataset.action);
      return;
    }
    if (view.selected) {
      const over = enemyAt(event);
      if (needsTarget(view.selected) && over) play(view.selected, over);
      else if (!needsTarget(view.selected) && pointer.y < TABLE_LINE) play(view.selected);
    }
  });

  root.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    drag = null;
    cancel();
  });

  function endTurn() {
    view.selected = null;
    view.target = null;
    view.hovered = null;
    drawTargetLine();
    app.act({ type: 'combat', action: { type: 'endTurn' } });
  }

  function cycleTarget(direction) {
    const order = targetOrder(view);
    if (order.length === 0) return;
    const index = order.indexOf(view.target);
    view.target = order[(index + direction + order.length) % order.length];
    renderLive(view);
    drawTargetLine();
  }

  return {
    /** HP the selected card would take from `target` if played now, found by trying the play. */
    previewLoss(uid, target) {
      const before = state().enemies.find((enemy) => enemy.uid === target);
      if (!before || cardDefOf(state(), uid).type !== 'attack' || playBlocker(state(), uid, target)) return 0;
      const after = dispatchCombat(state(), { type: 'play', uid, target }).state.enemies.find((enemy) => enemy.uid === target);
      return Math.max(0, before.hp - Math.max(0, after.hp));
    },
    /** Handle a key on the combat screen; returns true when used. */
    onKey(key) {
      const hand = state().zones.hand;
      if (state().phase !== 'player') return false;
      if (/^[1-9]$/.test(key)) {
        const uid = hand[Number(key) - 1];
        if (uid) (view.selected === uid ? cancel() : select(uid));
        return true;
      }
      if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Tab') {
        if (view.selected && needsTarget(view.selected)) cycleTarget(key === 'ArrowLeft' ? -1 : 1);
        else if (hand.length > 0) select(hand[(hand.indexOf(view.selected) + (key === 'ArrowLeft' ? -1 : 1) + hand.length) % hand.length]);
        return true;
      }
      if (key === 'Enter' || key === ' ') {
        if (view.selected) play(view.selected, needsTarget(view.selected) ? view.target : null);
        return true;
      }
      if (key === 'e' || key === 'E') { endTurn(); return true; }
      if (key === 'm' || key === 'M') { moor(view.selected ?? view.hovered); return true; }
      if (key === 'Escape') return cancel();
      return false;
    },
    redrawTargetLine: drawTargetLine,
    updatePreview: () => updatePreview(view),
  };
}

/** Pixels a pressed card must travel before the press becomes a drag. */
const DRAG_THRESHOLD = 6;

/** Stage y above which a card that needs no target is played, dropped there or raised and then clicked there. */
const TABLE_LINE = 500;
