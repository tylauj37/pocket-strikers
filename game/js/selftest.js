// The selftest (?selftest=1): drives the real match step with synthetic
// frames and checks the rules hold — goals count, the clock ends the match,
// passes arrive, tackles steal, sprint costs stamina, a shot over the bar
// is no goal. Results land in window.__selftest and on the page.
import { PITCH, STEP } from './config.js';
import { createMatch, startMatch } from './match.js';
import { stepMatch } from './match.js';
import { controlledPlayer } from './match.js';
import { createRandom } from './random.js';

function idleFrame() {
  return {
    move: { x: 0, y: 0 },
    sprint: false,
    actions: new Set(),
    clicks: [],
    spaceHeld: false,
    spaceHeldSeconds: 0,
    heldSeconds: 0,
  };
}

function steps(match, count, frame) {
  for (let i = 0; i < count; i += 1) stepMatch(match, frame ?? idleFrame(), STEP);
}

function fresh() {
  const match = createMatch(createRandom(7));
  startMatch(match);
  match.phase = 'play';
  return match;
}

const checks = [];

function check(name, fn) {
  try {
    const ok = fn();
    checks.push({ name, ok: !!ok });
  } catch (error) {
    checks.push({ name, ok: false, error: String(error) });
  }
}

export function runSelftest() {
  check('a goal across the line counts', () => {
    const match = fresh();
    match.ball.owner = null;
    match.ball.x = PITCH.right - 6;
    match.ball.y = 400;
    match.ball.z = 0;
    match.ball.vx = 500;
    match.ball.vy = 0;
    match.ball.vz = 0;
    steps(match, 30);
    return match.score.home === 1 && match.phase === 'goal';
  });

  check('the clock ends the match at 0:00', () => {
    const match = fresh();
    match.clock = 0.5;
    steps(match, 60);
    return match.phase === 'end' && match.clock === 0;
  });

  check('a pass arrives at a teammate', () => {
    const match = fresh();
    const passer = controlledPlayer(match);
    const frame = idleFrame();
    frame.actions.add('pass');
    stepMatch(match, frame, STEP);
    let received = false;
    for (let i = 0; i < 240; i += 1) {
      stepMatch(match, idleFrame(), STEP);
      if (match.ball.owner && match.ball.owner.team === 'home' && match.ball.owner !== passer) {
        received = true;
        break;
      }
    }
    return received;
  });

  check('a defender glued to the carrier wins the ball', () => {
    const match = fresh();
    const carrier = controlledPlayer(match);
    const defender = match.teams.away.find((p) => p.role === 'FW');
    defender.x = carrier.x + 10;
    defender.y = carrier.y;
    let stolen = false;
    for (let i = 0; i < 120; i += 1) {
      defender.x = carrier.x + 10;
      defender.y = carrier.y;
      stepMatch(match, idleFrame(), STEP);
      if (match.ball.owner !== carrier) {
        stolen = true;
        break;
      }
    }
    return stolen;
  });

  check('sprinting drains stamina', () => {
    const match = fresh();
    const frame = idleFrame();
    frame.move = { x: 1, y: 0 };
    frame.sprint = true;
    const before = controlledPlayer(match).stamina;
    steps(match, 60, frame);
    return controlledPlayer(match).stamina < before - 10;
  });

  check('a shot over the bar is no goal', () => {
    const match = fresh();
    match.ball.owner = null;
    match.ball.x = PITCH.right - 110;
    match.ball.y = 400;
    match.ball.z = 0;
    match.ball.vx = 700;
    match.ball.vy = 0;
    match.ball.vz = 420;
    steps(match, 150);
    return match.score.home === 0 && match.score.away === 0;
  });

  check('after a goal the match kicks off again', () => {
    const match = fresh();
    match.ball.owner = null;
    match.ball.x = PITCH.right - 6;
    match.ball.y = 400;
    match.ball.z = 0;
    match.ball.vx = 500;
    match.ball.vy = 0;
    match.ball.vz = 0;
    steps(match, 30);
    if (match.phase !== 'goal') return false;
    // Step until play resumes and check the kickoff taker has the ball.
    // A goal celebration (2.6 s) plus a 3-second kickoff countdown is
    // 5.6 s, so allow 8.
    for (let i = 0; i < 60 * 8; i += 1) {
      stepMatch(match, idleFrame(), STEP);
      if (match.phase === 'play') {
        return match.ball.owner !== null && match.ball.owner.team === 'home';
      }
    }
    return false;
  });

  check('a charged shot leaves the foot fast', () => {
    const match = fresh();
    const frame = idleFrame();
    frame.actions.add('shoot');
    frame.heldSeconds = 0.7;
    stepMatch(match, frame, STEP);
    return match.ball.owner === null && Math.hypot(match.ball.vx, match.ball.vy) > 600;
  });

  const passed = checks.filter((c) => c.ok).length;
  return { passed, failed: checks.length - passed, checks };
}
