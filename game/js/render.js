// Everything the eye sees: the pitch, the crowd, the players, the ball and
// every screen. One canvas, flat colours, no images — nothing to load.
import {
  GOAL,
  PITCH,
  PLAYER_RADIUS,
  TEAMS,
  VIEW,
  clamp,
} from './config.js';
import { createRandom } from './random.js';
import {
  PHASE_END,
  PHASE_GOAL,
  PHASE_KICKOFF,
  PHASE_PAUSED,
  PHASE_PLAY,
  PHASE_TITLE,
  clockText,
  resultText,
} from './match.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CROWD_SEED = 20261207;

/** Buttons the renderer draws, in canvas pixels, for click handling. */
export const BUTTONS = {
  kickoff: { x: 490, y: 540, w: 300, h: 64 },
  watch: { x: 490, y: 624, w: 300, h: 64 },
  replay: { x: 490, y: 580, w: 300, h: 64 },
};

function crowdDots() {
  const random = createRandom(CROWD_SEED);
  const dots = [];
  // Rings of spectators around the pitch, skipping the goal mouths.
  for (let i = 0; i < 420; i += 1) {
    const side = Math.floor(random() * 4);
    let x = 0;
    let y = 0;
    if (side === 0) {
      x = 30 + random() * (VIEW.width - 60);
      y = 18 + random() * 46;
    } else if (side === 1) {
      x = 30 + random() * (VIEW.width - 60);
      y = VIEW.height - 64 + random() * 46;
    } else if (side === 2) {
      x = 14 + random() * 26;
      y = 110 + random() * 580;
    } else {
      x = VIEW.width - 40 + random() * 26;
      y = 110 + random() * 580;
    }
    dots.push({
      x,
      y,
      phase: random() * Math.PI * 2,
      color: ['#ffd23f', '#ff8fa3', '#7ee0ff', '#ffffff', '#b8ff9e'][Math.floor(random() * 5)],
    });
  }
  return dots;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowd = crowdDots();
  const font = (size, weight) => `${weight ? weight + ' ' : ''}${size}px Arial, Helvetica, sans-serif`;

  function drawCrowd(match) {
    for (const dot of crowd) {
      // On a goal the crowd is on its feet: a wave rolls around the stands.
      const bounce = match.crowd > 0 ? Math.abs(Math.sin(match.time * 9 + dot.phase + dot.x * 0.008)) * 12 * match.crowd : 0;
      ctx.fillStyle = dot.color;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // The grass: strong mowing stripes.
    ctx.fillStyle = '#2e8b3a';
    ctx.fillRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    for (let i = 0; i < 10; i += 1) {
      if (i % 2 === 0) continue;
      ctx.fillStyle = '#247a2f';
      ctx.fillRect(PITCH.left + i * ((PITCH.right - PITCH.left) / 10), PITCH.top, (PITCH.right - PITCH.left) / 10, PITCH.bottom - PITCH.top);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(640, PITCH.top);
    ctx.lineTo(640, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(640, 400, 90, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(640, 400, 5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x = side === 0 ? PITCH.left : PITCH.right;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(x, x + dir * 150), 400 - 190, 150, 380);
      ctx.strokeRect(Math.min(x, x + dir * 60), 400 - 110, 60, 220);
      // Penalty spot.
      ctx.beginPath();
      ctx.arc(x + dir * 105, 400, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Corner arcs.
    for (const [cx, cy, a0] of [
      [PITCH.left, PITCH.top, 0],
      [PITCH.right, PITCH.top, Math.PI / 2],
      [PITCH.right, PITCH.bottom, Math.PI],
      [PITCH.left, PITCH.bottom, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const x = side === 0 ? PITCH.left : PITCH.right;
      const dir = side === 0 ? -1 : 1;
      // Net: white mesh behind the mouth.
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(Math.min(x, x + dir * GOAL.depth), 400 - GOAL.halfWidth, GOAL.depth, GOAL.halfWidth * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      for (let i = 0; i <= 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + dir * (GOAL.depth * i) / 4, 400 - GOAL.halfWidth);
        ctx.lineTo(x + dir * (GOAL.depth * i) / 4, 400 + GOAL.halfWidth);
        ctx.stroke();
      }
      for (let i = 0; i <= 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x, 400 - GOAL.halfWidth + (GOAL.halfWidth * 2 * i) / 4);
        ctx.lineTo(x + dir * GOAL.depth, 400 - GOAL.halfWidth + (GOAL.halfWidth * 2 * i) / 4);
        ctx.stroke();
      }
      // Posts.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 3, 400 - GOAL.halfWidth - 3, 6, 6);
      ctx.fillRect(x - 3, 400 + GOAL.halfWidth - 3, 6, 6);
    }
  }

  function drawPlayer(player, isControlled, match) {
    const team = TEAMS[player.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(player.x + 2, player.y + 4, PLAYER_RADIUS, PLAYER_RADIUS * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    // Kit.
    ctx.fillStyle = team.color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(player.x + Math.cos(player.facing) * (PLAYER_RADIUS + 4), player.y + Math.sin(player.facing) * (PLAYER_RADIUS + 4));
    ctx.stroke();
    // Role letter.
    ctx.fillStyle = '#ffffff';
    ctx.font = font(12, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(player.role === 'GK' ? 'G' : player.role, player.x, player.y + 0.5);
    if (isControlled) {
      // The human's player: a gold ring and a YOU tag.
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER_RADIUS + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.font = font(12, 'bold');
      ctx.fillText('YOU', player.x, player.y - PLAYER_RADIUS - 13);
      // Stamina bar.
      const w = 44;
      const x = player.x - w / 2;
      const y = player.y + PLAYER_RADIUS + 8;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - 1, y - 1, w + 2, 8);
      ctx.fillStyle = player.stamina > 25 ? '#7ee787' : '#ff6b6b';
      ctx.fillRect(x, y, w * clamp(player.stamina, 0, 100) / 100, 6);
      // Shot-charge bar while Space is held.
      if (match.charge > 0) {
        const cw = 52;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(player.x - cw / 2 - 1, y + 10, cw + 2, 8);
        ctx.fillStyle = '#ff9f1c';
        ctx.fillRect(player.x - cw / 2, y + 11, cw * match.charge, 6);
        ctx.fillStyle = '#ffffff';
        ctx.font = font(11, 'bold');
        ctx.fillText('SHOT', player.x, y + 28);
      }
    }
    // The tap-pass preview: a pulsing gold ring and a PASS tag on the
    // teammate the controlled player's next tap-pass would go to.
    if (match.passPreview === player) {
      const pulse = 1 + Math.sin(match.time * 6) * 0.12;
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, (PLAYER_RADIUS + 11) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - PLAYER_RADIUS - 22);
      ctx.lineTo(player.x - 6, player.y - PLAYER_RADIUS - 30);
      ctx.lineTo(player.x + 6, player.y - PLAYER_RADIUS - 30);
      ctx.closePath();
      ctx.fill();
      ctx.font = font(11, 'bold');
      ctx.fillText('PASS', player.x, player.y - PLAYER_RADIUS - 34);
    }
    // A pass target the ball is travelling to gets a faint ring.
    if (match.ball.passTarget === player) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER_RADIUS + 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawBall(match) {
    const ball = match.ball;
    // Motion trail: the ball's recent path, fading back from it, so a fast
    // ball reads at speed.
    const trail = ball.trail ?? [];
    for (let i = 0; i < trail.length; i += 1) {
      const point = trail[i];
      const f = (i + 1) / trail.length;
      ctx.globalAlpha = f * 0.4;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(point.x, point.y - point.z * 0.55, 2 + f * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Shadow stays on the grass; the ball rises above it.
    const lift = ball.z * 0.55;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 3, 8 - Math.min(3, ball.z * 0.02), 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    const radius = 7 + ball.z * 0.045;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - lift - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 3, ball.y - lift + 2, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticles(match) {
    for (const p of match.particles) {
      ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size * 0.6);
    }
    ctx.globalAlpha = 1;
  }

  function drawScoreboard(match) {
    const w = 430;
    const x = (VIEW.width - w) / 2;
    const y = 8;
    ctx.fillStyle = 'rgba(10,16,24,0.88)';
    roundRect(x, y, w, 52, 10);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS.home.light;
    ctx.font = font(20, 'bold');
    ctx.fillText('FOX', x + 52, y + 27);
    ctx.fillStyle = '#ffffff';
    ctx.font = font(28, 'bold');
    ctx.fillText(`${match.score.home}  -  ${match.score.away}`, x + w / 2, y + 27);
    ctx.fillStyle = TEAMS.away.light;
    ctx.font = font(20, 'bold');
    ctx.fillText('GUL', x + w - 52, y + 27);
    // Clock sits under the score on its own line.
    ctx.fillStyle = '#ffffff';
    ctx.font = font(15, 'bold');
    ctx.fillText(clockText(match), x + w / 2, y + 44);
    // Team names, small, at the edges.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = font(11);
    ctx.textAlign = 'left';
    ctx.fillText('Ember Foxes (you)', 16, y + 20);
    ctx.textAlign = 'right';
    ctx.fillText('Harbor Gulls', VIEW.width - 16, y + 20);
    if (match.messageTimer > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.font = font(15, 'bold');
      ctx.textAlign = 'center';
      ctx.fillText(match.message, VIEW.width / 2, 84);
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawButton(button, label, hovered) {
    ctx.fillStyle = hovered ? '#ffb066' : '#ff7a1a';
    roundRect(button.x, button.y, button.w, button.h, 12);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    roundRect(button.x, button.y, button.w, button.h, 12);
    ctx.stroke();
    ctx.fillStyle = '#1a1206';
    ctx.font = font(24, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, button.x + button.w / 2, button.y + button.h / 2 + 1);
  }

  function drawTitle(match, hover) {
    ctx.fillStyle = 'rgba(8,14,20,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = font(64, 'bold');
    ctx.fillText('POCKET STRIKERS', VIEW.width / 2, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = font(22);
    ctx.fillText('A two-minute street soccer match — first to lead when the whistle blows.', VIEW.width / 2, 196);
    ctx.fillStyle = '#7ee787';
    ctx.font = font(19, 'bold');
    ctx.fillText('The twist: hold SPACE to charge a shot — a charged shot rises over the keeper.', VIEW.width / 2, 232);
    ctx.fillStyle = '#ffffff';
    ctx.font = font(19);
    const lines = [
      'Move: WASD or Arrow keys    •    Sprint: SHIFT (drains stamina)',
      'Tap SPACE: pass to a teammate    •    Hold SPACE, release: shoot at goal',
      'Click a teammate: pass straight to them    •    P / Esc: pause',
      'Outfielders make runs and press; keepers dive at shots. Score more than the Gulls.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 300 + i * 34));
    const kickoffButton = BUTTONS.kickoff;
    const kickoffHovered = hover.x >= kickoffButton.x && hover.x <= kickoffButton.x + kickoffButton.w && hover.y >= kickoffButton.y && hover.y <= kickoffButton.y + kickoffButton.h;
    drawButton(kickoffButton, 'KICK OFF', kickoffHovered);
    const watchButton = BUTTONS.watch;
    const watchHovered = hover.x >= watchButton.x && hover.x <= watchButton.x + watchButton.w && hover.y >= watchButton.y && hover.y <= watchButton.y + watchButton.h;
    drawButton(watchButton, 'WATCH A MATCH', watchHovered);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = font(15);
    ctx.fillText('or press Enter', VIEW.width / 2, watchButton.y + watchButton.h + 28);
  }

  function drawGoalBanner(match) {
    const pulse = 1 + Math.sin(match.time * 8) * 0.04;
    ctx.save();
    ctx.translate(VIEW.width / 2, 300);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(10,16,24,0.8)';
    roundRect(-260, -58, 520, 116, 16);
    ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.font = font(64, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', 0, -6);
    ctx.fillStyle = '#ffffff';
    ctx.font = font(22, 'bold');
    const scorer = match.goalScorer === 'home' ? 'Ember Foxes' : 'Harbor Gulls';
    ctx.fillText(`${scorer} score — ${match.score.home} : ${match.score.away}`, 0, 36);
    ctx.restore();
  }

  function drawKickoff(match) {
    ctx.fillStyle = 'rgba(8,14,20,0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // The countdown: 3, 2, 1, one second each, then the whistle.
    const count = Math.max(1, Math.ceil(match.kickoffTimer));
    ctx.fillStyle = '#ffd23f';
    ctx.font = font(110, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(count), VIEW.width / 2, 320);
    ctx.fillStyle = '#ffffff';
    ctx.font = font(22);
    ctx.fillText('Get ready…', VIEW.width / 2, 430);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,14,20,0.65)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = font(44, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', VIEW.width / 2, 360);
    ctx.font = font(19);
    ctx.fillText('Press P or Esc to carry on', VIEW.width / 2, 410);
  }

  /** The player with the most goals — the last scorer breaks a tie — or,
   * in a goalless match, the keepers. A shirt number is the player's place
   * in their team's line-up: 1 the keeper, 2–3 the defenders, 4–5 the
   * forwards. */
  function manOfTheMatch(match) {
    const entries = Object.values(match.scorers ?? {});
    if (entries.length === 0) return 'Man of the Match: both keepers — a goalless shutout';
    let best = entries[0];
    for (const entry of entries) {
      if (entry.goals > best.goals || (entry.goals === best.goals && entry.player.id === match.lastScorerId)) {
        best = entry;
      }
    }
    const number = match.teams[best.player.team].indexOf(best.player) + 1;
    const name = TEAMS[best.player.team].name;
    return `Man of the Match: ${name} No. ${number} — ${best.goals} goal${best.goals === 1 ? '' : 's'}`;
  }

  function drawEnd(match, hover) {
    ctx.fillStyle = 'rgba(8,14,20,0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = font(52, 'bold');
    ctx.fillText('FULL TIME', VIEW.width / 2, 170);
    ctx.fillStyle = '#ffffff';
    ctx.font = font(40, 'bold');
    ctx.fillText(`Ember Foxes  ${match.score.home}  :  ${match.score.away}  Harbor Gulls`, VIEW.width / 2, 240);
    ctx.fillStyle = '#7ee787';
    ctx.font = font(26, 'bold');
    ctx.fillText(resultText(match), VIEW.width / 2, 300);
    ctx.fillStyle = '#ffffff';
    ctx.font = font(19);
    const poss = match.stats.possession ?? { home: 0, away: 0 };
    const possTotal = poss.home + poss.away;
    const homePoss = possTotal > 0 ? Math.round((poss.home / possTotal) * 100) : 50;
    const lines = [
      `Shots — Foxes ${match.stats.homeShots}, Gulls ${match.stats.awayShots}`,
      `Passes — Foxes ${match.stats.homePasses}, Gulls ${match.stats.awayPasses}`,
      `Tackles won — ${match.stats.tackles}`,
      `Possession — Foxes ${homePoss}%, Gulls ${100 - homePoss}%`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 360 + i * 32));
    ctx.fillStyle = '#ffd23f';
    ctx.font = font(22, 'bold');
    ctx.fillText(manOfTheMatch(match), VIEW.width / 2, 504);
    const button = BUTTONS.replay;
    const hovered = hover.x >= button.x && hover.x <= button.x + button.w && hover.y >= button.y && hover.y <= button.y + button.h;
    drawButton(button, 'PLAY AGAIN', hovered);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = font(15);
    ctx.fillText('or press Enter', VIEW.width / 2, button.y + button.h + 28);
  }

  function drawHints() {
    ctx.fillStyle = 'rgba(10,16,24,0.7)';
    ctx.fillRect(0, VIEW.height - 34, VIEW.width, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = font(14);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD / Arrows move  •  SPACE tap to pass, hold to charge a shot  •  SHIFT sprint  •  Click a teammate to pass to them  •  P pause', VIEW.width / 2, VIEW.height - 17);
  }

  return {
    /** Paint the whole frame for the match's current phase. */
    draw(match, hover) {
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = '#101c14';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawCrowd(match);
      drawPitch();
      drawGoals();
      const controlledId = match.controlledId;
      for (const player of [...match.teams.away, ...match.teams.home]) {
        drawPlayer(player, player.id === controlledId && match.phase === PHASE_PLAY, match);
      }
      drawBall(match);
      drawParticles(match);
      if (match.phase === PHASE_PLAY || match.phase === PHASE_GOAL || match.phase === PHASE_KICKOFF || match.phase === PHASE_PAUSED) {
        drawScoreboard(match);
      }
      if (match.phase === PHASE_PLAY || match.phase === PHASE_GOAL) drawHints();
      if (match.phase === PHASE_TITLE) drawTitle(match, hover);
      else if (match.phase === PHASE_KICKOFF) drawKickoff(match);
      else if (match.phase === PHASE_GOAL) drawGoalBanner(match);
      else if (match.phase === PHASE_PAUSED) drawPaused();
      else if (match.phase === PHASE_END) drawEnd(match, hover);
    },
  };
}
