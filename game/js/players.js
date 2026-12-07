// The players: their bodies, and the brains — teammates who make support
// runs and call for a pass, opponents who press, tackle and shoot, and
// keepers who hold their line and dive at shots.
import {
  FORMATION,
  GOAL,
  PITCH,
  PLAYER_RADIUS,
  RECEIVE_SHIELD_SECONDS,
  SPEED,
  TACKLE_SECONDS,
  TEAMS,
  clamp,
  distance,
  goalCenter,
  ownGoalCenter,
} from './config.js';
import { kickBall } from './physics.js';
import { range } from './random.js';

let nextId = 1;

export function createPlayer(teamKey, role, home) {
  const team = TEAMS[teamKey];
  const id = nextId;
  nextId += 1;
  return {
    id,
    team: teamKey,
    role,
    name: role,
    x: home.x,
    y: home.y,
    homeX: home.x,
    homeY: home.y,
    vx: 0,
    vy: 0,
    facing: team.attacksRight ? 0 : Math.PI,
    stamina: 100,
    sprinting: false,
    /** Seconds this player has spent glued to the carrier. */
    tackleTime: 0,
    /** Seconds until this player may act again (shoot/pass cooldown). */
    cooldown: 0,
    /** Where the AI is running to right now. */
    targetX: home.x,
    targetY: home.y,
    /** How long the AI holds its current decision before rethinking. */
    thinkIn: 0,
  };
}

export function createTeams() {
  const teams = { home: [], away: [] };
  for (const key of ['home', 'away']) {
    FORMATION[key].forEach((spot) => {
      teams[key].push(createPlayer(key, spot.role, { x: spot.x, y: spot.y }));
    });
  }
  return teams;
}

export function resetPositions(teams, ball) {
  for (const key of ['home', 'away']) {
    teams[key].forEach((player) => {
      player.x = player.homeX;
      player.y = player.homeY;
      player.vx = 0;
      player.vy = 0;
      player.stamina = 100;
      player.tackleTime = 0;
      player.cooldown = 0;
    });
  }
  // Kickoff: a home forward takes the ball at the centre spot.
  const forward = teams.home.find((p) => p.role === 'FW');
  forward.x = 640;
  forward.y = 400;
  ball.owner = forward;
  ball.lastTouch = forward;
  ball.passTarget = null;
}

function moveToward(player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const length = Math.hypot(dx, dy);
  if (length < 4) {
    player.vx = 0;
    player.vy = 0;
    return;
  }
  player.vx = (dx / length) * speed;
  player.vy = (dy / length) * speed;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.facing = Math.atan2(dy, dx);
}

/** The teammate best placed to receive a pass from `from`. */
export function bestPassTarget(players, from, ball) {
  const mates = players.filter((p) => p.team === from.team && p !== from && p.role !== 'GK');
  if (mates.length === 0) return null;
  const goal = goalCenter(from.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const progress = distance(from.x, from.y, goal.x, goal.y) - distance(mate.x, mate.y, goal.x, goal.y);
    const openness = nearestOpponentDistance(players, mate);
    const score = progress * 1.4 + openness * 0.9 - distance(from.x, from.y, mate.x, mate.y) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function nearestOpponentDistance(players, player) {
  let nearest = Infinity;
  for (const other of players) {
    if (other.team === player.team) continue;
    nearest = Math.min(nearest, distance(player.x, player.y, other.x, other.y));
  }
  return nearest;
}

function nearestOpponent(players, player) {
  let nearest = null;
  let best = Infinity;
  for (const other of players) {
    if (other.team === player.team) continue;
    const d = distance(player.x, player.y, other.x, other.y);
    if (d < best) {
      best = d;
      nearest = other;
    }
  }
  return nearest;
}

function shootAtGoal(player, ball, random) {
  const goal = goalCenter(player.team);
  const aimY = goal.y + range(random, -GOAL.halfWidth * 0.7, GOAL.halfWidth * 0.7);
  const aimX = goal.x + (player.team === 'home' ? 30 : -30);
  const dist = distance(player.x, player.y, goal.x, goal.y);
  const power = clamp(0.45 + (1 - dist / 700) * 0.5, 0.3, 1);
  kickBall(ball, player.x, player.y, aimX, aimY, power, 0.25 + random() * 0.35, player);
  player.cooldown = 1.1;
}

function passTo(player, ball, target) {
  if (!target) return false;
  const leadX = target.x + target.vx * 0.28;
  const leadY = target.y + target.vy * 0.28;
  kickBall(ball, player.x, player.y, leadX, leadY, 0.35, 0, player);
  ball.passTarget = target;
  player.cooldown = 0.7;
  return true;
}

/**
 * The AI's own decision, expressed as a frame of human controls: where to
 * run, whether to sprint, and whether to pass or shoot. The screenshot
 * autopilot steers the human's player with this, so a staged match is
 * played the way the game's own AI plays — no scripted goals.
 */
export function decideFrame(player, ball, players, random) {
  const goal = goalCenter(player.team);
  const presser = nearestOpponent(players, player);
  const pressure = presser ? distance(player.x, player.y, presser.x, presser.y) : Infinity;
  if (ball.owner === player) {
    const distToGoal = distance(player.x, player.y, goal.x, goal.y);
    if (distToGoal < 300) return { move: { x: 0, y: 0 }, sprint: false, shoot: true, heldSeconds: 0.6, pass: false };
    if (pressure < 55) {
      if (distToGoal < 430 && random() < 0.5) {
        return { move: { x: 0, y: 0 }, sprint: false, shoot: true, heldSeconds: 0.6, pass: false };
      }
      return { move: { x: 0, y: 0 }, sprint: false, shoot: false, heldSeconds: 0, pass: true };
    }
    // Dribble toward goal, veering away from the nearest opponent.
    let tx = goal.x;
    let ty = goal.y;
    if (presser && pressure < 90) {
      const away = Math.atan2(player.y - presser.y, player.x - presser.x);
      tx = player.x + Math.cos(away) * 120 + (goal.x - player.x) * 0.4;
      ty = player.y + Math.sin(away) * 120 + (goal.y - player.y) * 0.4;
    }
    const dx = tx - player.x;
    const dy = ty - player.y;
    const length = Math.hypot(dx, dy) || 1;
    return { move: { x: dx / length, y: dy / length }, sprint: player.stamina > 40, shoot: false, heldSeconds: 0, pass: false };
  }
  // Without the ball, chase it (or its carrier).
  const target = ball.owner ?? ball;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const length = Math.hypot(dx, dy) || 1;
  return {
    move: { x: dx / length, y: dy / length },
    sprint: length > 120 && player.stamina > 30,
    shoot: false,
    heldSeconds: 0,
    pass: false,
  };
}

/** The AI owner dribbles, passes under pressure and shoots in range. */
function aiWithBall(player, ball, players, random, dt, onShot) {
  player.cooldown -= dt;
  const goal = goalCenter(player.team);
  const distToGoal = distance(player.x, player.y, goal.x, goal.y);
  const presser = nearestOpponent(players, player);
  const pressure = presser ? distance(player.x, player.y, presser.x, presser.y) : Infinity;

  if (player.role === 'GK') {
    // A keeper who catches it boots it upfield after a beat.
    if (player.cooldown <= 0) {
      const mate = bestPassTarget(players, player, ball);
      if (mate) passTo(player, ball, mate);
      player.cooldown = 0.8;
    }
    return;
  }
  if (player.cooldown <= 0 && distToGoal < 340) {
    shootAtGoal(player, ball, random);
    if (onShot) onShot(player.team);
    return;
  }
  if (player.cooldown <= 0 && pressure < 55) {
    // Pressured in range: have a go rather than always recycling the ball.
    if (distToGoal < 430 && random() < 0.5) {
      shootAtGoal(player, ball, random);
      if (onShot) onShot(player.team);
      return;
    }
    const mate = bestPassTarget(players, player, ball);
    if (mate && passTo(player, ball, mate)) return;
  }
  // Dribble toward goal, veering away from the nearest opponent.
  let tx = goal.x;
  let ty = goal.y;
  if (presser && pressure < 90) {
    const away = Math.atan2(player.y - presser.y, player.x - presser.x);
    tx = player.x + Math.cos(away) * 120 + (goal.x - player.x) * 0.4;
    ty = player.y + Math.sin(away) * 120 + (goal.y - player.y) * 0.4;
  }
  moveToward(player, tx, ty, SPEED.dribble, dt);
}

/** Teammates without the ball: one makes a run, the rest hold a shape. */
function aiSupport(player, ball, players, dt) {
  const hasBall = ball.owner && ball.owner.team === player.team;
  const goal = goalCenter(player.team);
  if (player.role === 'GK') return; // Keepers are steered in stepPlayers.
  if (ball.passTarget === player) {
    // A pass is coming to this player: run to meet it.
    moveToward(player, ball.x, ball.y, SPEED.sprint * 0.95, dt);
    return;
  }
  if (hasBall) {
    const carrier = ball.owner;
    const isRunner = player.role === 'FW' && player.id % 2 === 0;
    if (isRunner) {
      // A forward run: get beyond the defence, toward the goal.
      moveToward(player, goal.x + (player.team === 'home' ? -140 : 140), goal.y + (player.y < 400 ? -110 : 110), SPEED.walk, dt);
    } else {
      // Spread wide of the carrier so a pass has somewhere to go.
      const side = player.y < 400 ? -1 : 1;
      moveToward(
        player,
        clamp(carrier.x + (player.team === 'home' ? -90 : 90), PITCH.left + 40, PITCH.right - 40),
        clamp(carrier.y + side * 150, PITCH.top + 40, PITCH.bottom - 40),
        SPEED.walk,
        dt,
      );
    }
  } else {
    // Without the ball, drift back toward a home spot shifted to the play.
    const shift = (ball.x - 640) * 0.25;
    moveToward(player, clamp(player.homeX + shift, PITCH.left + 30, PITCH.right - 30), player.homeY, SPEED.walk, dt);
  }
}

/** Defenders without the ball: the nearest presses, the next contains. */
function aiDefend(player, ball, players, dt) {
  if (player.role === 'GK') return;
  const carrier = ball.owner;
  const mates = players.filter((p) => p.team === player.team && p.role !== 'GK');
  const sorted = [...mates].sort(
    (a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y),
  );
  const rank = sorted.indexOf(player);
  if (ball.owner === null) {
    // A loose ball is everyone's: chase it.
    moveToward(player, ball.x, ball.y, SPEED.walk, dt);
    return;
  }
  if (rank === 0) {
    // Press the carrier, aiming a step ahead of them.
    moveToward(player, carrier.x + carrier.vx * 0.12, carrier.y + carrier.vy * 0.12, SPEED.sprint * 0.9, dt);
  } else if (rank === 1) {
    // Contain: sit between the carrier and our goal.
    const own = ownGoalCenter(player.team);
    moveToward(player, (carrier.x + own.x) / 2, (carrier.y + own.y) / 2, SPEED.walk, dt);
  } else {
    const shift = (ball.x - 640) * 0.25;
    moveToward(player, clamp(player.homeX + shift, PITCH.left + 30, PITCH.right - 30), player.homeY, SPEED.walk, dt);
  }
}

/** Keepers hold their line and dive at shots heading for their goal. */
function aiKeeper(player, ball, random, dt) {
  const own = ownGoalCenter(player.team);
  const goalX = own.x;
  const inwards = player.team === 'home' ? 1 : -1;
  // The ball is coming at this keeper's goal when it travels toward the
  // keeper's own goal line: left for home's goal, right for away's.
  const towardGoal = player.team === 'home' ? -1 : 1;
  const ballComing = ball.owner === null && Math.sign(ball.vx) === towardGoal && Math.abs(ball.vx) > 240;
  // Otherwise the keeper holds a step off the line, tracking the ball.
  const lineX = goalX + inwards * 34;
  const targetY = clamp(ball.y, 400 - GOAL.halfWidth - 10, 400 + GOAL.halfWidth + 10);
  if (ballComing && distance(player.x, player.y, ball.x, ball.y) < 260) {
    // Dive at where the ball will cross the line, not where it is now:
    // a shot at 800 px/s is long past a keeper who chases its tail.
    // The read is not perfect — a well-placed corner beats the dive.
    const lineAt = goalX + inwards * 10;
    const timeToLine = (lineAt - ball.x) / ball.vx;
    const readY = ball.y + ball.vy * Math.max(0, timeToLine);
    const interceptY = clamp(readY + range(random, -30, 30), 400 - GOAL.halfWidth - 20, 400 + GOAL.halfWidth + 20);
    moveToward(player, lineX, interceptY, SPEED.gkDive, dt);
  } else {
    moveToward(player, lineX, targetY, SPEED.walk * 0.9, dt);
  }
  player.x = clamp(player.x, Math.min(goalX, goalX + inwards * 90), Math.max(goalX, goalX + inwards * 90));
  player.y = clamp(player.y, 400 - GOAL.halfWidth - 40, 400 + GOAL.halfWidth + 40);
}

/** Steal the ball when a defender stays glued to the carrier. */
function tryTackle(players, ball, dt, onSteal) {
  const carrier = ball.owner;
  if (!carrier || ball.sinceKick < RECEIVE_SHIELD_SECONDS) return;
  for (const other of players) {
    if (other.team === carrier.team) continue;
    if (distance(other.x, other.y, carrier.x, carrier.y) < PLAYER_RADIUS + 12) {
      other.tackleTime += dt;
      if (other.tackleTime >= TACKLE_SECONDS) {
        other.tackleTime = 0;
        // The ball pops loose in front of the tackler.
        const angle = Math.atan2(carrier.y - other.y, carrier.x - other.x);
        ball.owner = null;
        ball.passTarget = null;
        ball.lastLoser = carrier;
        ball.loserTimer = 0.6;
        ball.vx = Math.cos(angle) * 160;
        ball.vy = Math.sin(angle) * 160;
        ball.vz = 0;
        ball.lastTouch = other;
        onSteal(other);
        return;
      }
    } else {
      other.tackleTime = 0;
    }
  }
}

/**
 * Step every player for one fixed step. `controlledId` is the human's player;
 * that player is steered by the caller, everyone else by this AI.
 */
export function stepPlayers(all, ball, random, dt, controlledId, onSteal, onShot) {
  const players = [...all.home, ...all.away];
  for (const player of players) {
    player.thinkIn -= dt;
    if (player.id === controlledId) continue;
    // A keeper with the ball punts it upfield — check ownership first,
    // or a keeper who catches it holds it for the rest of the match.
    if (ball.owner === player) aiWithBall(player, ball, players, random, dt, onShot);
    else if (player.role === 'GK') {
      aiKeeper(player, ball, random, dt);
    } else if (ball.passTarget === player) {
      // A pass is coming to this player: run to meet it.
      moveToward(player, ball.x, ball.y, SPEED.sprint * 0.95, dt);
    } else if (ball.owner && ball.owner.team === player.team) aiSupport(player, ball, players, dt);
    else aiDefend(player, ball, players, dt);
    player.x = clamp(player.x, PITCH.left - 10, PITCH.right + 10);
    player.y = clamp(player.y, PITCH.top - 10, PITCH.bottom + 10);
  }
  tryTackle(players, ball, dt, onSteal);
  return players;
}

export { bestPassTarget as pickPassTarget, passTo, shootAtGoal };
