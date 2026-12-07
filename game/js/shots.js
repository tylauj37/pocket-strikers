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
 * own AI brain, expressed through the human's controls. The demo mode in
 * main.js steers the human's player with this too, so a watched match is
 * played the way the game's own AI plays. */
export function autopilotFrame(match) {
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

function stagePlay(match, seed) {
  startMatch(match);
  // Skip the kickoff countdown, then play on until a charged home shot is
  // in flight: the ball rising toward the Gulls' goal, at least 150 px off
  // the line so it is still travelling when the frame is taken, with its
  // trail behind it. Home shots are rare early in some seeds, so the hunt
  // runs to full time rather than a fixed minute.
  simulate(match, 4, (m) => m.phase === 'play');
  let shot = false;
  for (let i = 0; i < 60 * 240 && match.phase !== 'end'; i += 1) {
    stepMatch(match, autopilotFrame(match), SAMPLE);
    const ball = match.ball;
    if (
      ball.owner === null &&
      ball.z > 10 &&
      ball.vx > 200 &&
      ball.x < PITCH.right - 150 &&
      ball.lastTouch !== null &&
      ball.lastTouch.team === 'home'
    ) {
      shot = true;
      break;
    }
  }
  if (shot) {
    simulate(match, 0.1, null);
    return match;
  }
  // No charged home shot all match: stage a fresh match the old way, the
  // controlled player holding the ball with a pass on.
  const retry = createMatch(createRandom(seed + 7919));
  startMatch(retry);
  simulate(retry, 4, (m) => m.phase === 'play');
  simulate(retry, 8, null);
  const found = simulate(retry, 45, (m) => m.ball.owner !== null && m.ball.owner.id === m.controlledId && m.passPreview !== null);
  if (!found) simulate(retry, 8, null);
  return retry;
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
  simulate(match, 4, (m) => m.phase === 'play');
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
  if (shot === 'play') return stagePlay(match, seed);
  if (shot === 'goal') return stageGoal(match);
  if (shot === 'end') return stageEnd(match);
  return match; // start: the title screen, untouched.
}

export { MATCH_SECONDS };
