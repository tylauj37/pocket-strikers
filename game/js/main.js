// Boot and the one loop: input is read every frame, the match advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The match moves between six phases:
// title, kickoff, play, goal, paused and end.
//
// ?seed=N fixes the match's random stream. ?shot=start|play|goal|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot. ?selftest=1 runs the rules
// checks and writes them on the page. ?demo=1 (or the WATCH A MATCH button)
// watches a match: the autopilot steers the human's player too, and any
// key or click takes over control.
import { STEP, VIEW } from './config.js';
import { createRandom } from './random.js';
import {
  PHASE_END,
  PHASE_GOAL,
  PHASE_KICKOFF,
  PHASE_PAUSED,
  PHASE_PLAY,
  PHASE_TITLE,
  createMatch,
  startMatch,
  stepMatch,
} from './match.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { BUTTONS, createRenderer } from './render.js';
import { autopilotFrame, stageShot } from './shots.js';
import { runSelftest } from './selftest.js';
import { soundClick, unlockAudio } from './audio.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const selftest = params.get('selftest') === '1';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch(createRandom(seed));
const renderer = createRenderer(canvas);
const input = createInput(canvas);

// Demo mode (?demo=1, or the WATCH A MATCH button): the autopilot steers
// the human's player too, so the match plays itself from kickoff to full
// time. Any key or click takes over control.
let demo = params.get('demo') === '1' && !shot && !selftest;
if (demo) startMatch(match);

function inButton(point, button) {
  return point.x >= button.x && point.x <= button.x + button.w && point.y >= button.y && point.y <= button.y + button.h;
}

function announce(text) {
  if (status) status.textContent = text;
}

// ---- screenshot scenes: paint once, flag ready, stop. ----
if (shot) {
  const staged = stageShot(shot, seed);
  renderer.draw(staged, { x: -1, y: -1 });
  renderer.draw(staged, { x: -1, y: -1 });
  window.__shotReady = true;
} else if (selftest) {
  const result = runSelftest();
  const lines = result.checks.map((c) => `${c.ok ? 'PASS' : 'FAIL'} ${c.name}${c.error ? ` (${c.error})` : ''}`);
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = [`SELFTEST ${result.passed}/${result.checks.length} passed`, ...lines].join('\n');
  document.body.appendChild(pre);
  window.__selftest = result;
  renderer.draw(match, { x: -1, y: -1 });
} else {
  // ---- the real game loop. ----
  let last = performance.now();
  let accumulator = 0;
  let lastPhase = match.phase;
  let demoEndTimer = 0;

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    accumulator += elapsed;

    const drained = input.drain();
    // Any input at all — a pressed key, a held key, a click — ends demo
    // mode and hands the human's player back. (The WATCH A MATCH click
    // that starts demo mode is consumed by the title handler below, after
    // this check has already run with demo still off.)
    if (demo && (drained.pressed.size > 0 || drained.clicks.length > 0 || input.keys.size > 0 || input.spaceHeld())) {
      demo = false;
    }
    const heldEntry = [...drained.pressed].find((a) => a.startsWith('__spaceHeld:'));
    const frameInput = demo
      ? autopilotFrame(match)
      : {
          move: input.moveVector(),
          sprint: input.keys.has('sprint'),
          actions: drained.pressed,
          clicks: drained.clicks,
          spaceHeld: input.spaceHeld(),
          spaceHeldSeconds: input.spaceHeldSeconds(),
          heldSeconds: heldEntry ? Number.parseFloat(heldEntry.slice('__spaceHeld:'.length)) : 0,
        };

    // Menu keys and buttons, by phase.
    if (match.phase === PHASE_TITLE) {
      if (drained.pressed.has(ACTION_CONFIRM) || drained.clicks.some((c) => inButton(c, BUTTONS.kickoff))) {
        soundClick();
        startMatch(match);
      } else if (drained.clicks.some((c) => inButton(c, BUTTONS.watch))) {
        soundClick();
        startMatch(match);
        demo = true;
      }
    } else if (match.phase === PHASE_END) {
      if (drained.pressed.has(ACTION_CONFIRM) || drained.clicks.some((c) => inButton(c, BUTTONS.replay))) {
        soundClick();
        startMatch(match);
      }
    } else if (drained.pressed.has(ACTION_PAUSE)) {
      if (match.phase === PHASE_PAUSED) {
        match.phase = match.pausedFrom ?? PHASE_PLAY;
        match.pausedFrom = null;
      } else if (match.phase === PHASE_PLAY || match.phase === PHASE_KICKOFF || match.phase === PHASE_GOAL) {
        match.pausedFrom = match.phase;
        match.phase = PHASE_PAUSED;
      }
    }

    while (accumulator >= STEP) {
      stepMatch(match, frameInput, STEP);
      accumulator -= STEP;
      // Actions fire once: clear them after the first step of the frame.
      frameInput.actions = new Set();
      frameInput.clicks = [];
    }

    if (match.phase !== lastPhase) {
      lastPhase = match.phase;
      if (match.phase === PHASE_PLAY) announce(`Kick off. Foxes ${match.score.home}, Gulls ${match.score.away}.`);
      if (match.phase === PHASE_GOAL) announce(`Goal! Foxes ${match.score.home}, Gulls ${match.score.away}.`);
      if (match.phase === PHASE_END) announce(`Full time. Foxes ${match.score.home}, Gulls ${match.score.away}.`);
    }

    // In demo mode the match loops: a few seconds after full time, kick
    // off again so there is always a match to watch.
    if (demo && match.phase === PHASE_END) {
      demoEndTimer += elapsed;
      if (demoEndTimer > 5) {
        startMatch(match);
        demoEndTimer = 0;
      }
    } else {
      demoEndTimer = 0;
    }

    renderer.draw(match, input.mouse);
    requestAnimationFrame(frame);
  }

  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });
  announce('Pocket Strikers. Press Enter to kick off.');
  requestAnimationFrame(frame);
}

export { VIEW };
