// Pocket Strikers — the numbers the whole game agrees on.
// One 2-minute match, 5-a-side, top-down, on a 1280x800 canvas.
export const VIEW = { width: 1280, height: 800 };
export const PITCH = { left: 70, right: 1210, top: 100, bottom: 700 };
export const GOAL = { halfWidth: 80, depth: 26, crossbar: 26 };
export const MATCH_SECONDS = 120;
export const STEP = 1 / 60;
export const BALL_RADIUS = 7;
export const PLAYER_RADIUS = 13;

/** Speeds in pixels per second. */
export const SPEED = {
  walk: 215,
  sprint: 295,
  dribble: 195,
  pass: 540,
  shotMin: 560,
  shotMax: 860,
  gkDive: 390,
};

/** How long a pressured defender must stay on the carrier to win the ball. */
export const TACKLE_SECONDS = 0.35;
/** A player who just received the ball cannot be tackled for this long. */
export const RECEIVE_SHIELD_SECONDS = 0.3;
/** Holding Space this long (seconds) turns a tap-pass into a charged shot. */
export const CHARGE_SECONDS = 0.8;

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Ember Foxes',
    short: 'FOX',
    color: '#ff7a1a',
    dark: '#b85a00',
    light: '#ffb066',
    attacksRight: true,
  },
  away: {
    key: 'away',
    name: 'Harbor Gulls',
    short: 'GUL',
    color: '#12b5c4',
    dark: '#0a7d8a',
    light: '#6fe3ee',
    attacksRight: false,
  },
};

/** Kickoff / home positions. Home defends the left goal and attacks right. */
export const FORMATION = {
  home: [
    { role: 'GK', x: 100, y: 400 },
    { role: 'DF', x: 300, y: 250 },
    { role: 'DF', x: 300, y: 550 },
    { role: 'FW', x: 560, y: 280 },
    { role: 'FW', x: 560, y: 520 },
  ],
  away: [
    { role: 'GK', x: 1180, y: 400 },
    { role: 'DF', x: 980, y: 250 },
    { role: 'DF', x: 980, y: 550 },
    { role: 'FW', x: 720, y: 280 },
    { role: 'FW', x: 720, y: 520 },
  ],
};

export function goalCenter(teamKey) {
  return teamKey === 'home'
    ? { x: PITCH.right, y: 400 }
    : { x: PITCH.left, y: 400 };
}

export function ownGoalCenter(teamKey) {
  return teamKey === 'home'
    ? { x: PITCH.left, y: 400 }
    : { x: PITCH.right, y: 400 };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}
