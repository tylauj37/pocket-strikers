// Screenshot scenes: each one plays the real rules forward from a fresh
// world with a seeded autopilot, so the frame is what a short game really
// looks like and the same seed always gives the same frame.
// ?shot=start|play|goal|end (with &seed=N).
import { MATCH_SECONDS, PITCH, STEP } from './config.js';
import { createMatch, startMatch } from './match.js';
import { createRandom } from './random.js';
import { stepMatch } from './match.js';
import { controlledPlayer } from './match.js';
import { decideFrame } from './players.js';

const SAMPLE = STEP;

/** The autopilot's frame input for the human's player this step: the game's
 * own AI brain, expressed through the human's controls. */
function autopilotFrame(match) {
  const player = controlledPlayer(match);
  const decision = decideFrame(player, match.ball, [...match.teams.home, ...match.teams.away], match.random);
  const frame = {
    move: decision.move,
    sprint: decision.sprint,
    actions: new Set(),
    clicks: [],
    spaceHeld: false,
    spaceHeldSeconds: 0,
    heldSeconds: decision.heldSeconds,
  };
  if (decision.shoot) frame.actions.add('shoot');
  if (decision.pass) frame.actions.add('pass');
  return frame;
}

function simulate(match, seconds, stopWhen) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    stepMatch(match, autopilotFrame(match), SAMPLE);
    if (stopWhen && stopWhen(match)) return true;
  }
  return false;
}

/** A goal by the book: the ball crosses the line on target, under the bar. */
function forceGoal(match) {
  match.ball.owner = null;
  match.ball.x = PITCH.right - 12;
  match.ball.y = 430;
  match.ball.z = 0;
  match.ball.vx = 650;
  match.ball.vy = 0;
  match.ball.vz = 0;
  simulate(match, 1, (m) => m.phase === 'goal');
}

function stagePlay(match) {
  startMatch(match);
  // Skip the kickoff countdown and let the teams spread out, then play on
  // until the controlled player has the ball with a pass on: the frame
  // then shows the ball at their feet and the pass preview ring.
  simulate(match, 1, (m) => m.phase === 'play');
  simulate(match, 8, null);
  const found = simulate(match, 45, (m) => m.ball.owner !== null && m.ball.owner.id === m.controlledId && m.passPreview !== null);
  if (!found) simulate(match, 8, null);
}

function stageGoal(match) {
  // Try seeds until the autopilot scores one for the Foxes; any goal will
  // do as a fallback, so the scene always has a celebration to show.
  let fallback = null;
  for (let seed = 1; seed <= 12; seed += 1) {
    const retry = createMatch(createRandom(seed));
    startMatch(retry);
    const scored = simulate(retry, 150, (m) => m.phase === 'goal');
    if (!scored) continue;
    if (retry.goalScorer === 'home') {
      simulate(retry, 1.2, null);
      return retry;
    }
    if (fallback === null) {
      fallback = retry;
      simulate(fallback, 1.2, null);
    }
  }
  if (fallback !== null) return fallback;
  // Nobody scored in twelve tries: finish one by the book instead.
  startMatch(match);
  simulate(match, 1, (m) => m.phase === 'play');
  forceGoal(match);
  simulate(match, 1.2, null);
  return match;
}

function stageEnd(match) {
  startMatch(match);
  simulate(match, 420, (m) => m.phase === 'end');
  return match;
}

/**
 * Stage one screenshot scene on a fresh match and return the match to paint.
 * `shot` is start | play | goal | end.
 */
export function stageShot(shot, seed) {
  const match = createMatch(createRandom(seed));
  if (shot === 'play') {
    stagePlay(match);
    return match;
  }
  if (shot === 'goal') return stageGoal(match);
  if (shot === 'end') return stageEnd(match);
  return match; // start: the title screen, untouched.
}

export { MATCH_SECONDS };
