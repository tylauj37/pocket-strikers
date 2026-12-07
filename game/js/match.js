// The match: its phases, clock, score, restarts and the human's player.
// Title -> kickoff -> play -> (goal -> kickoff) -> full time -> end.
import {
  CHARGE_SECONDS,
  GOAL,
  MATCH_SECONDS,
  PITCH,
  PLAYER_RADIUS,
  SPEED,
  TEAMS,
  clamp,
  distance,
  goalCenter,
} from './config.js';
import { createBall, kickBall, resetBall, restartSpot, stepBall } from './physics.js';
import {
  bestPassTarget,
  createTeams,
  resetPositions,
  stepPlayers,
} from './players.js';
import { soundCheer, soundCount, soundKick, soundReceive, soundWhistle, soundWhistleShort } from './audio.js';

export const PHASE_TITLE = 'title';
export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_PAUSED = 'paused';
export const PHASE_END = 'end';

const KICKOFF_SECONDS = 3.0;
const GOAL_SECONDS = 2.6;

export function createMatch(random) {
  const teams = createTeams();
  const ball = createBall();
  const match = {
    random,
    teams,
    ball,
    phase: PHASE_TITLE,
    pausedFrom: null,
    clock: MATCH_SECONDS,
    time: 0,
    score: { home: 0, away: 0 },
    stats: {
      homeShots: 0,
      awayShots: 0,
      homePasses: 0,
      awayPasses: 0,
      tackles: 0,
      possession: { home: 0, away: 0 },
    },
    /** Goals by player id: { [id]: { player, goals } } — the end screen's
     * Man of the Match. Stats only; never a rule. */
    scorers: {},
    lastScorerId: null,
    /** The passTarget the last step saw: a new one means a pass was kicked. */
    _passTarget: null,
    /** The countdown number showing during the kickoff phase. */
    countdown: 3,
    controlledId: null,
    controlTimer: 0,
    kickoffTimer: 0,
    goalTimer: 0,
    goalScorer: null,
    crowd: 0,
    particles: [],
    charge: 0,
    /** The teammate a tap-pass from the controlled player would go to
     * right now, or null: the pass preview the renderer highlights. */
    passPreview: null,
    message: '',
    messageTimer: 0,
  };
  resetPositions(teams, ball);
  match.controlledId = pickControlled(match).id;
  return match;
}

export function startMatch(match) {
  match.score = { home: 0, away: 0 };
  match.stats = {
    homeShots: 0,
    awayShots: 0,
    homePasses: 0,
    awayPasses: 0,
    tackles: 0,
    possession: { home: 0, away: 0 },
  };
  match.scorers = {};
  match.lastScorerId = null;
  match._passTarget = null;
  match.countdown = 3;
  match.clock = MATCH_SECONDS;
  match.time = 0;
  match.crowd = 0;
  match.particles = [];
  match.charge = 0;
  resetPositions(match.teams, match.ball);
  match.controlledId = pickControlled(match).id;
  match.phase = PHASE_KICKOFF;
  match.kickoffTimer = KICKOFF_SECONDS;
  soundCount();
}

export function allPlayers(match) {
  return [...match.teams.home, ...match.teams.away];
}

export function controlledPlayer(match) {
  return allPlayers(match).find((p) => p.id === match.controlledId) ?? match.teams.home[3];
}

/** The home outfielder nearest the ball is the human's player. */
export function pickControlled(match) {
  const ball = match.ball;
  let best = null;
  let bestDistance = Infinity;
  for (const player of match.teams.home) {
    if (player.role === 'GK') continue;
    const d = distance(player.x, player.y, ball.x, ball.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return best ?? match.teams.home[3];
}

function switchControlIfNeeded(match, dt) {
  match.controlTimer -= dt;
  if (match.controlTimer > 0) return;
  match.controlTimer = 0.4;
  const next = pickControlled(match);
  if (next.id !== match.controlledId) match.controlledId = next.id;
}

function spawnConfetti(match, x, y) {
  const colors = ['#ff7a1a', '#12b5c4', '#ffd23f', '#ffffff', '#ff4d6d'];
  for (let i = 0; i < 130; i += 1) {
    const angle = match.random() * Math.PI * 2;
    const speed = 120 + match.random() * 320;
    match.particles.push({
      x,
      y: y - 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 160,
      color: colors[Math.floor(match.random() * colors.length)],
      life: 1.4 + match.random() * 0.8,
      size: 4 + match.random() * 5,
    });
  }
}

function updateParticles(match, dt) {
  for (const particle of match.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 420 * dt;
    particle.life -= dt;
  }
  match.particles = match.particles.filter((p) => p.life > 0);
}

function onGoal(match, scoringTeam) {
  match.score[scoringTeam] += 1;
  match.goalScorer = scoringTeam;
  // The scorer is whoever touched the ball last — the shooter, or, on a
  // deflection, the defender it went in off. Stats only; never a rule.
  const scorer = match.ball.lastTouch;
  if (scorer) {
    const entry = match.scorers[scorer.id] ?? { player: scorer, goals: 0 };
    entry.goals += 1;
    match.scorers[scorer.id] = entry;
    match.lastScorerId = scorer.id;
  }
  match.phase = PHASE_GOAL;
  match.goalTimer = GOAL_SECONDS;
  match.crowd = 1;
  const goal = goalCenter(scoringTeam);
  spawnConfetti(match, goal.x, goal.y);
  soundCheer();
}

function onOutOfPlay(match) {
  const spot = restartSpot(match.ball);
  const team = match.teams[spot.team];
  let nearest = null;
  let best = Infinity;
  for (const player of team) {
    const d = distance(player.x, player.y, spot.x, spot.y);
    if (d < best) {
      best = d;
      nearest = player;
    }
  }
  resetBall(match.ball, spot.x, spot.y);
  match.ball.owner = nearest;
  match.ball.lastTouch = nearest;
  match.message = spot.behindGoal ? 'Goal kick' : 'Throw-in';
  match.messageTimer = 1.2;
  match.controlledId = pickControlled(match).id;
}

/** Whoever reaches a loose ball first takes it; keepers catch shots. */
function tryPickup(match, dt) {
  const ball = match.ball;
  if (ball.owner) return;
  if (ball.loserTimer > 0) ball.loserTimer -= dt;
  const players = [...allPlayers(match)].sort(
    (a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y),
  );
  for (const player of players) {
    if (ball.lastLoser === player && ball.loserTimer > 0) continue;
    const d = distance(player.x, player.y, ball.x, ball.y);
    const isKeeper = player.role === 'GK';
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const catchable = ball.z < 26 && (ballSpeed < 620 || (isKeeper && ballSpeed < 950));
    if (d < PLAYER_RADIUS + 9 && catchable) {
      const wasPass = ball.passTarget !== null;
      ball.owner = player;
      ball.lastTouch = player;
      ball.passTarget = null;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.z = 0;
      if (wasPass) soundReceive();
      match.controlledId = pickControlled(match).id;
      return;
    }
  }
}

function shootControlled(match, heldSeconds) {
  const player = controlledPlayer(match);
  const ball = match.ball;
  if (ball.owner !== player) return;
  const goal = goalCenter('home');
  const keeper = match.teams.away.find((p) => p.role === 'GK');
  // Aim at the corner away from the keeper.
  const aimY = keeper && keeper.y > 400 ? goal.y - 52 : goal.y + 52;
  const power = clamp(0.3 + (heldSeconds / CHARGE_SECONDS) * 0.7, 0.3, 1);
  kickBall(ball, player.x, player.y, goal.x + 40, aimY, power, 0.25 + power * 0.4, player);
  match.stats.homeShots += 1;
  soundKick(true);
  player.cooldown = 0.9;
}

function passControlled(match, target) {
  const player = controlledPlayer(match);
  const ball = match.ball;
  if (ball.owner !== player) return;
  const mate = target ?? bestPassTarget(allPlayers(match), player, ball);
  if (!mate) return;
  const leadX = mate.x + mate.vx * 0.28;
  const leadY = mate.y + mate.vy * 0.28;
  kickBall(ball, player.x, player.y, leadX, leadY, 0.35, 0, player);
  ball.passTarget = mate;
  // No stat here: the pass watcher at the end of stepMatch counts every
  // pass, either team, the once its passTarget appears.
  soundKick(false);
  player.cooldown = 0.6;
}

/** Move the human's player from this frame's input. */
function stepControlled(match, frame, dt) {
  const player = controlledPlayer(match);
  const ball = match.ball;
  const move = frame.move;
  const wantSprint = frame.sprint && player.stamina > 0;
  let speed = SPEED.walk;
  if (ball.owner === player) speed = SPEED.dribble;
  if (wantSprint) {
    speed = Math.max(speed, SPEED.sprint);
    player.stamina = Math.max(0, player.stamina - 30 * dt);
    player.sprinting = true;
  } else {
    player.stamina = Math.min(100, player.stamina + 14 * dt);
    player.sprinting = false;
  }
  if (move.x !== 0 || move.y !== 0) {
    player.x = clamp(player.x + move.x * speed * dt, PITCH.left - 10, PITCH.right + 10);
    player.y = clamp(player.y + move.y * speed * dt, PITCH.top - 10, PITCH.bottom + 10);
    player.facing = Math.atan2(move.y, move.x);
    player.vx = move.x * speed;
    player.vy = move.y * speed;
  } else {
    player.vx = 0;
    player.vy = 0;
  }

  // Click a teammate to pass straight to them.
  for (const click of frame.clicks) {
    for (const mate of match.teams.home) {
      if (mate !== player && distance(click.x, click.y, mate.x, mate.y) < 34) {
        passControlled(match, mate);
        break;
      }
    }
  }
  // Space: tap passes, holding charges a shot.
  if (frame.actions.has('pass')) passControlled(match, null);
  if (frame.actions.has('shoot')) {
    const held = frame.heldSeconds ?? 0;
    shootControlled(match, held);
  }
  match.charge = frame.spaceHeld ? clamp(frame.spaceHeldSeconds / CHARGE_SECONDS, 0, 1) : 0;
}

/** One fixed step of the match. `frame` is {move, sprint, actions:Set, clicks, spaceHeld, spaceHeldSeconds, heldSeconds}. */
export function stepMatch(match, frame, dt) {
  match.time += dt;
  match.crowd = Math.max(0, match.crowd - dt * 0.25);
  if (match.messageTimer > 0) match.messageTimer -= dt;
  updateParticles(match, dt);

  if (match.phase === PHASE_TITLE) {
    // The ball idles at the centre spot behind the title card.
    return;
  }
  if (match.phase === PHASE_PAUSED) return;

  if (match.phase === PHASE_END) return;

  if (match.phase === PHASE_KICKOFF) {
    match.kickoffTimer -= dt;
    // A beep on every count as the numbers tick down: 3, 2, 1.
    const count = Math.max(1, Math.ceil(match.kickoffTimer));
    if (count < match.countdown) {
      match.countdown = count;
      soundCount();
    }
    if (match.kickoffTimer <= 0) {
      match.phase = PHASE_PLAY;
      soundWhistleShort();
    }
    return;
  }

  if (match.phase === PHASE_GOAL) {
    match.goalTimer -= dt;
    // Everyone holds the moment: the scorer's run, the keeper's dive, the
    // crowd on its feet. The ball sits in the net.
    if (match.goalTimer <= 0) {
      resetPositions(match.teams, match.ball);
      match.controlledId = pickControlled(match).id;
      match.phase = PHASE_KICKOFF;
      match.kickoffTimer = KICKOFF_SECONDS;
      match.countdown = 3;
      soundCount();
    }
    return;
  }

  // PHASE_PLAY
  match.clock -= dt;
  if (match.clock <= 0) {
    match.clock = 0;
    match.phase = PHASE_END;
    soundWhistle();
    return;
  }

  // Possession, in seconds: whoever has the ball, or touched it last while
  // it is loose. Stats only; never a rule.
  const possTeam = match.ball.owner?.team ?? match.ball.lastTouch?.team;
  if (possTeam) match.stats.possession[possTeam] += dt;

  switchControlIfNeeded(match, dt);
  stepControlled(match, frame, dt);
  stepPlayers(
    match.teams,
    match.ball,
    match.random,
    dt,
    match.controlledId,
    () => {
      match.stats.tackles += 1;
    },
    (team) => {
      if (team === 'home') match.stats.homeShots += 1;
      else match.stats.awayShots += 1;
    },
  );

  // The ball rides with its owner.
  const ball = match.ball;
  if (ball.owner) {
    const owner = ball.owner;
    ball.x = owner.x + Math.cos(owner.facing) * 17;
    ball.y = owner.y + Math.sin(owner.facing) * 17;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.trail = [];
  } else {
    const result = stepBall(ball, dt);
    if (result === 'goal-home') onGoal(match, 'home');
    else if (result === 'goal-away') onGoal(match, 'away');
    else if (result === 'out') onOutOfPlay(match);
    else tryPickup(match, dt);
  }

  // The tap-pass preview: the teammate the controlled player's next
  // tap-pass would go to. Recomputed every step, so it follows the play.
  const controlled = controlledPlayer(match);
  match.passPreview =
    ball.owner === controlled ? bestPassTarget(allPlayers(match), controlled, ball) : null;

  // Passes, either team: a passTarget that was not there last step means
  // someone just kicked a pass. The passer is whoever touched it last.
  const passTarget = match.ball.passTarget;
  if (passTarget && passTarget !== match._passTarget) {
    const passer = match.ball.lastTouch;
    if (passer) match.stats[`${passer.team}Passes`] += 1;
  }
  match._passTarget = passTarget;
}

export function resultText(match) {
  if (match.score.home > match.score.away) return 'You win!';
  if (match.score.home < match.score.away) return 'The Gulls win it.';
  return 'A hard-fought draw.';
}

export function clockText(match) {
  const total = Math.max(0, Math.ceil(match.clock));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export { TEAMS };
