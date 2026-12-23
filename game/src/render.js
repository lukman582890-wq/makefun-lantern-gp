// Rendering for LANTERN GP: a dusk circuit strung with paper lanterns,
// drawn entirely with canvas paths. The camera follows the player kart;
// the HUD shows position, lap, item, speed and a live minimap.

import { SAMPLES, SAMPLE_COUNT, TRACK_WIDTH, BOOST_PADS, SHORTCUT, SHORTCUT_PAD, WORLD_BOUNDS, sampleAt } from './track.js';
import { ITEMS } from './items.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

function pathFromSamples(ctx, lateral) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const s = SAMPLES[i % SAMPLE_COUNT];
    const x = s.x + s.nx * lateral, y = s.y + s.ny * lateral;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawGround(ctx, cam) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#1d2b53');
  grad.addColorStop(1, '#14213d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Mown grass bands and scattered festival dots, cheap texture.
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (let i = 0; i < 260; i++) {
    const x = WORLD_BOUNDS.minX + ((i * 733) % 2500);
    const y = WORLD_BOUNDS.minY + ((i * 389) % 1760);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,210,63,0.10)' : 'rgba(128,237,153,0.08)';
    ctx.beginPath();
    ctx.arc(x, y, 3 + (i % 4), 0, Math.PI * 2);
    ctx.fill();
  }
  // Dirt shortcut through the bottom-left hairpin.
  ctx.fillStyle = '#6b4a2f';
  ctx.beginPath();
  ctx.ellipse(SHORTCUT.x, SHORTCUT.y, SHORTCUT.r, SHORTCUT.r * 0.62, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,63,0.5)';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 12]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawTrack(ctx) {
  // Kerbs first (red/white), then asphalt, then the centre dashes.
  for (const [width, style] of [[TRACK_WIDTH + 26, '#e63946'], [TRACK_WIDTH + 14, '#f1faee']]) {
    pathFromSamples(ctx, 0);
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  pathFromSamples(ctx, 0);
  ctx.strokeStyle = '#343a4a';
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();
  pathFromSamples(ctx, 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 30]);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const side of [-1, 1]) {
    pathFromSamples(ctx, side * (TRACK_WIDTH / 2 - 7));
    ctx.strokeStyle = 'rgba(255,210,63,0.8)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  // Start/finish chequer band across sample 0.
  const a = sampleAt(0, -TRACK_WIDTH / 2), b = sampleAt(0, TRACK_WIDTH / 2);
  const s = SAMPLES[0];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 10; c++) {
      const t = c / 10;
      const x = a.x + (b.x - a.x) * t + Math.cos(s.angle) * r * 16;
      const y = a.y + (b.y - a.y) * t + Math.sin(s.angle) * r * 16;
      ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(s.angle);
      ctx.fillRect(0, 0, 16, TRACK_WIDTH / 10);
      ctx.restore();
    }
  }
  // Lanterns strung along both edges: the namesake of the Grand Prix.
  for (let i = 0; i < SAMPLE_COUNT; i += 9) {
    for (const side of [-1, 1]) {
      const p = sampleAt(i + (side > 0 ? 4 : 0), side * (TRACK_WIDTH / 2 + 34));
      const hue = ['#ffd23f', '#ff5d8f', '#4cc9f0', '#80ed99'][(i / 9 | 0) % 4];
      ctx.fillStyle = 'rgba(255,220,120,0.16)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hue;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 10, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(p.x - 5, p.y - 15, 10, 4);
      ctx.fillRect(p.x - 5, p.y + 11, 10, 4);
    }
  }
  // Boost pads read as glowing chevrons before you reach them.
  for (const pad of [...BOOST_PADS, SHORTCUT_PAD]) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = 'rgba(76,201,240,0.85)';
    for (let c = 0; c < 3; c++) {
      ctx.beginPath();
      ctx.moveTo(-24 + c * 22, -26);
      ctx.lineTo(-6 + c * 22, 0);
      ctx.lineTo(-24 + c * 22, 26);
      ctx.lineTo(-14 + c * 22, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Soft shadow and boost flame behind the kart.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(3, 6, 26, 15, kart.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.angle);
  if (kart.boost > 0 || kart.turbo > 0) {
    const flick = 26 + Math.sin(time * 40 + kart.id) * 8;
    ctx.fillStyle = kart.turbo > 0 ? '#4cc9f0' : '#ff9f45';
    ctx.beginPath();
    ctx.moveTo(-22, -8); ctx.lineTo(-22 - flick, 0); ctx.lineTo(-22, 8);
    ctx.closePath(); ctx.fill();
  }
  // Wheels.
  ctx.fillStyle = '#15151c';
  for (const [wx, wy] of [[14, -16], [14, 16], [-15, -17], [-15, 17]]) {
    ctx.fillRect(wx - 8, wy - 5, 16, 10);
  }
  // Body: nose, cockpit, spoiler, driver helmet in kart colours.
  ctx.fillStyle = kart.dark;
  ctx.beginPath();
  ctx.moveTo(30, 0); ctx.lineTo(12, -15); ctx.lineTo(-18, -15);
  ctx.lineTo(-24, -8); ctx.lineTo(-24, 8); ctx.lineTo(-18, 15); ctx.lineTo(12, 15);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.moveTo(27, 0); ctx.lineTo(10, -12); ctx.lineTo(-15, -12);
  ctx.lineTo(-20, 0); ctx.lineTo(-15, 12); ctx.lineTo(10, 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#20242e';
  ctx.beginPath(); ctx.ellipse(-3, 0, 12, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(-4, 0, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(0, -5, 5, 10);
  ctx.fillStyle = kart.dark;
  ctx.fillRect(-27, -16, 7, 32);
  if (kart.drift > 0.15) {
    ctx.fillStyle = kart.drift > 0.85 ? '#4cc9f0' : '#ffd23f';
    for (const wy of [-17, 17]) {
      ctx.beginPath(); ctx.arc(-18, wy, 4 + kart.drift * 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  if (kart.shield > 0) {
    ctx.strokeStyle = 'rgba(76,201,240,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 38 + Math.sin(time * 6) * 3, 0, Math.PI * 2); ctx.stroke();
  }
  // Name plate, readable at a glance in screenshots.
  ctx.font = 'bold 15px Verdana';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  const w = ctx.measureText(kart.name).width + 14;
  ctx.fillRect(kart.x - w / 2, kart.y - 52, w, 20);
  ctx.fillStyle = kart.id === 0 ? '#ffd23f' : '#fff';
  ctx.fillText(kart.name, kart.x, kart.y - 37);
}

function drawItems(ctx, world, time) {
  for (const box of world.boxes) {
    if (box.taken > 0) continue;
    const bob = Math.sin(time * 3 + box.x * 0.01) * 4;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(time * 1.4);
    ctx.fillStyle = '#7b2ff7';
    ctx.fillRect(-17, -17, 34, 34);
    ctx.fillStyle = '#b892ff';
    ctx.fillRect(-13, -13, 26, 26);
    ctx.restore();
    ctx.font = 'bold 24px Verdana';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.fillText('?', box.x, box.y + bob + 8);
  }
  for (const peel of world.peels) {
    ctx.fillStyle = '#f1fa8c';
    ctx.beginPath(); ctx.ellipse(peel.x, peel.y, 13, 8, 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a8b83a';
    ctx.fillRect(peel.x - 2, peel.y - 12, 4, 8);
  }
  for (const rocket of world.rockets) {
    ctx.save();
    ctx.translate(rocket.x, rocket.y);
    ctx.rotate(rocket.angle);
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.moveTo(20, 0); ctx.lineTo(-8, -8); ctx.lineTo(-14, 0); ctx.lineTo(-8, 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.moveTo(-14, -5); ctx.lineTo(-28, 0); ctx.lineTo(-14, 5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const ev of world.events) {
    if (ev.type === 'spin') {
      ctx.font = 'bold 26px Verdana';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd23f';
      ctx.fillText('✦ ✦ ✦', ev.x, ev.y - 44 - ev.t * 30);
    }
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,14,34,0.78)';
  ctx.strokeStyle = 'rgba(255,210,63,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
}

function drawMinimap(ctx, karts) {
  const mx = VIEW_W - 252, my = VIEW_H - 212, mw = 232, mh = 192;
  panel(ctx, mx, my, mw, mh);
  const sx = (x) => mx + 12 + (x - WORLD_BOUNDS.minX) / (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX) * (mw - 24);
  const sy = (y) => my + 12 + (y - WORLD_BOUNDS.minY) / (WORLD_BOUNDS.maxY - WORLD_BOUNDS.minY) * (mh - 24);
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i += 4) {
    const s = SAMPLES[i % SAMPLE_COUNT];
    if (i === 0) ctx.moveTo(sx(s.x), sy(s.y)); else ctx.lineTo(sx(s.x), sy(s.y));
  }
  ctx.closePath();
  ctx.strokeStyle = '#8d99ae';
  ctx.lineWidth = 7;
  ctx.stroke();
  for (const kart of karts) {
    ctx.fillStyle = kart.color;
    ctx.beginPath();
    ctx.arc(sx(kart.x), sy(kart.y), kart.id === 0 ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (kart.id === 0) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
}

export function formatTime(sec) {
  if (!sec || sec < 0) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

function drawHud(ctx, state) {
  const player = state.karts[0];
  panel(ctx, 18, 16, 250, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 44px Verdana';
  ctx.fillText(state.position + ordinal(state.position), 34, 66);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 25px Verdana';
  ctx.fillText('LAP ' + Math.min(player.lap, state.totalLaps) + '/' + state.totalLaps, 150, 62);
  ctx.font = '19px Verdana';
  ctx.fillStyle = '#cfe3ff';
  ctx.fillText('TIME ' + formatTime(state.raceTime), 34, 100);
  ctx.fillText('BEST ' + formatTime(player.bestLap), 150, 100);

  // Item slot, big enough to read before you use it.
  panel(ctx, VIEW_W / 2 - 74, 16, 148, 92);
  ctx.textAlign = 'center';
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.fillStyle = item.color;
    ctx.font = 'bold 40px Verdana';
    ctx.fillText(item.icon, VIEW_W / 2, 62);
    ctx.font = 'bold 19px Verdana';
    ctx.fillText(item.label, VIEW_W / 2, 94);
  } else {
    ctx.fillStyle = '#5a6a8a';
    ctx.font = 'bold 34px Verdana';
    ctx.fillText('?', VIEW_W / 2, 66);
    ctx.font = '16px Verdana';
    ctx.fillText('NO ITEM', VIEW_W / 2, 94);
  }

  // Speedometer and drift charge.
  panel(ctx, 18, VIEW_H - 104, 250, 86);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 38px Verdana';
  ctx.fillText(Math.round(Math.abs(player.speed) * 0.36) + '', 34, VIEW_H - 52);
  ctx.font = '18px Verdana';
  ctx.fillStyle = '#cfe3ff';
  ctx.fillText('km/h', 118, VIEW_H - 52);
  ctx.fillStyle = '#2a3555';
  ctx.fillRect(34, VIEW_H - 40, 214, 12);
  ctx.fillStyle = player.drift > 0.85 ? '#4cc9f0' : '#ffd23f';
  ctx.fillRect(34, VIEW_H - 40, 214 * Math.min(1, player.drift / 0.85), 12);
  ctx.font = '14px Verdana';
  ctx.fillStyle = '#cfe3ff';
  ctx.fillText('DRIFT TURBO', 34, VIEW_H - 24);

  // Live standings, top right.
  panel(ctx, VIEW_W - 252, 16, 232, 196);
  ctx.font = 'bold 19px Verdana';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('STANDINGS', VIEW_W - 232, 44);
  const sorted = [...state.karts].sort((a, b) =>
    (b.finished - a.finished) || (b.progress - a.progress));
  sorted.forEach((kart, i) => {
    ctx.fillStyle = kart.color;
    ctx.fillRect(VIEW_W - 232, 58 + i * 19, 14, 12);
    ctx.fillStyle = kart.id === 0 ? '#ffd23f' : '#fff';
    ctx.font = (kart.id === 0 ? 'bold ' : '') + '17px Verdana';
    ctx.fillText((i + 1) + '. ' + kart.name + (kart.finished ? '  🏁' : ''), VIEW_W - 210, 69 + i * 19);
  });

  drawMinimap(ctx, state.karts);

  if (state.banner && state.bannerT > 0) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px Verdana';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(state.banner, VIEW_W / 2 + 3, 203);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(state.banner, VIEW_W / 2, 200);
  }
}

function ordinal(n) {
  return ['th', 'st', 'nd', 'rd'][n] || 'th';
}

export function drawRace(ctx, state) {
  const player = state.karts[0];
  const lookX = Math.cos(player.angle) * 90, lookY = Math.sin(player.angle) * 90;
  const cam = {
    x: player.x + lookX - VIEW_W / 2,
    y: player.y + lookY - VIEW_H / 2,
  };
  if (state.camOverride) { cam.x = state.camOverride.x; cam.y = state.camOverride.y; }
  drawGround(ctx, cam);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawTrack(ctx);
  drawItems(ctx, state.world, state.time);
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, state.time);
  ctx.restore();
  drawHud(ctx, state);
}

export function drawTitle(ctx, state) {
  drawRace(ctx, state);
  ctx.fillStyle = 'rgba(8,10,28,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 96px Verdana';
  ctx.fillText('LANTERN GP', VIEW_W / 2, 210);
  ctx.fillStyle = '#ff5d8f';
  ctx.font = 'bold 34px Verdana';
  ctx.fillText('NEON KART RACING · 8 KARTS · 3 LAPS', VIEW_W / 2, 262);
  panel(ctx, VIEW_W / 2 - 330, 310, 660, 230);
  ctx.fillStyle = '#fff';
  ctx.font = '24px Verdana';
  const lines = [
    '↑ / W  accelerate        ↓ / S  brake & reverse',
    '← → / A D  steer        SHIFT / SPACE  drift',
    'E / ENTER  use item      R  restart race',
    '',
    'Drift through corners to charge a mini-turbo.',
    'Grab ? boxes: trailing karts draw stronger items.',
    'A dirt shortcut hides inside the bottom-left hairpin…',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 356 + i * 31));
  ctx.fillStyle = '#80ed99';
  ctx.font = 'bold 36px Verdana';
  ctx.fillText('PRESS ENTER OR CLICK TO RACE', VIEW_W / 2, 620);
}

export function drawFinish(ctx, state) {
  drawRace(ctx, state);
  ctx.fillStyle = 'rgba(8,10,28,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  const player = state.karts[0];
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 80px Verdana';
  ctx.fillText(state.position === 1 ? '🏆 YOU WIN!' : 'FINISH ' + state.position + ordinal(state.position), VIEW_W / 2, 170);
  panel(ctx, VIEW_W / 2 - 300, 210, 600, 330);
  const sorted = [...state.karts].sort((a, b) =>
    (b.finished - a.finished) ||
    (a.finished && b.finished ? a.finishTime - b.finishTime : b.progress - a.progress));
  sorted.forEach((kart, i) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = kart.color;
    ctx.fillRect(VIEW_W / 2 - 260, 240 + i * 36, 22, 16);
    ctx.fillStyle = kart.id === 0 ? '#ffd23f' : '#fff';
    ctx.font = (kart.id === 0 ? 'bold ' : '') + '26px Verdana';
    ctx.fillText((i + 1) + '. ' + kart.name, VIEW_W / 2 - 222, 256 + i * 36);
    ctx.textAlign = 'right';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : 'LAP ' + Math.min(kart.lap, 3), VIEW_W / 2 + 260, 256 + i * 36);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#80ed99';
  ctx.font = 'bold 32px Verdana';
  ctx.fillText('PRESS R TO RACE AGAIN', VIEW_W / 2, 620);
}
