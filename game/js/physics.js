// The ball: position, velocity and height. A shot lifts it (z), so a rising
// ball is drawn bigger with its shadow on the grass — a shot that rises.
import { BALL_RADIUS, GOAL, PITCH, clamp } from './config.js';

const GRAVITY = 950;
const GROUND_FRICTION = 0.85;
const AIR_FRICTION = 0.12;
const BOUNCE = 0.45;

export function createBall() {
  return {
    x: 640,
    y: 400,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    /** The player carrying the ball, or null while it travels. */
    owner: null,
    /** Who touched it last (for restarts). */
    lastTouch: null,
    /** The teammate a pass is meant for, or null. */
    passTarget: null,
    /** The player who just lost the ball in a tackle — they sit out briefly. */
    lastLoser: null,
    /** Seconds the last loser may not pick the ball up again. */
    loserTimer: 0,
    /** Seconds since the ball was last kicked (receive shield timing). */
    sinceKick: 99,
    /** Recent loose-ball positions, newest last: the motion trail the
     * renderer draws so the ball reads at speed. Purely visual. */
    trail: [],
  };
}

export function resetBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.passTarget = null;
  ball.sinceKick = 99;
  ball.trail = [];
}

/** Kick the ball toward a point. `power` 0..1 sets speed; `loft` 0..1 lifts it. */
export function kickBall(ball, fromX, fromY, toX, toY, power, loft, kicker) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const length = Math.hypot(dx, dy) || 1;
  const speed = 420 + power * 460;
  ball.vx = (dx / length) * speed;
  ball.vy = (dy / length) * speed;
  ball.vz = loft * (180 + power * 260);
  ball.z = 0;
  ball.owner = null;
  ball.lastTouch = kicker;
  // The kicker may not pick their own kick straight back up.
  ball.lastLoser = kicker;
  ball.loserTimer = 0.5;
  ball.sinceKick = 0;
  // A fresh kick starts a fresh trail.
  ball.trail = [{ x: fromX, y: fromY, z: 0 }];
}

/** Advance the ball one fixed step. Returns 'goal-home' | 'goal-away' | 'out' | null. */
export function stepBall(ball, dt) {
  ball.sinceKick += dt;
  if (ball.owner) return null;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) {
    ball.vz -= GRAVITY * dt;
    ball.vx *= Math.exp(-AIR_FRICTION * dt);
    ball.vy *= Math.exp(-AIR_FRICTION * dt);
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = -ball.vz * BOUNCE;
      if (Math.abs(ball.vz) < 40) ball.vz = 0;
    }
  } else {
    ball.vx *= Math.exp(-GROUND_FRICTION * dt);
    ball.vy *= Math.exp(-GROUND_FRICTION * dt);
    if (Math.hypot(ball.vx, ball.vy) < 8) {
      ball.vx = 0;
      ball.vy = 0;
    }
  }

  // A fast loose ball leaves a short trail behind it.
  if (Math.hypot(ball.vx, ball.vy) > 200) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (ball.trail.length > 10) ball.trail.shift();
  }

  // Across a goal line, inside the mouth and under the bar: a goal.
  const inMouth = Math.abs(ball.y - 400) < GOAL.halfWidth;
  if (ball.x < PITCH.left - 2 && inMouth && ball.z < GOAL.crossbar) return 'goal-away';
  if (ball.x > PITCH.right + 2 && inMouth && ball.z < GOAL.crossbar) return 'goal-home';
  // Over the bar or wide of the mouth, or past a sideline: out of play.
  if (
    ball.x < PITCH.left - GOAL.depth - 30 ||
    ball.x > PITCH.right + GOAL.depth + 30 ||
    ball.y < PITCH.top - 30 ||
    ball.y > PITCH.bottom + 30
  ) {
    return 'out';
  }
  return null;
}

/** Where the ball should restart after going out, and who gets it. */
export function restartSpot(ball) {
  const x = clamp(ball.x, PITCH.left + 30, PITCH.right - 30);
  const y = clamp(ball.y, PITCH.top + 30, PITCH.bottom - 30);
  const behindGoal = ball.x < PITCH.left || ball.x > PITCH.right;
  // The team that did not touch it last takes the restart.
  const team = ball.lastTouch && ball.lastTouch.team === 'home' ? 'away' : 'home';
  return { x, y, team, behindGoal };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export { BALL_RADIUS };
