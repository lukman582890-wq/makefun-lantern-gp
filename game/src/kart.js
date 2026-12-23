// Kart physics and AI drivers for LANTERN GP.
// A kart is a point with heading, speed and drift state; steering authority
// grows with speed, drifting trades grip for a sharper turn and charges a
// mini-turbo that fires when the drift is released.

import { SAMPLES, SAMPLE_COUNT, TRACK_WIDTH, nearestSample, sampleAt, SHORTCUT } from './track.js';

export const RACERS = [
  { name: 'YOU', color: '#ffd23f', dark: '#c79a00', skill: 1.0 },
  { name: 'MIO', color: '#ff5d8f', dark: '#c22a5c', skill: 0.985 },
  { name: 'KAI', color: '#4cc9f0', dark: '#1d7fa8', skill: 0.975 },
  { name: 'REN', color: '#80ed99', dark: '#2f9e57', skill: 0.965 },
  { name: 'SORA', color: '#b892ff', dark: '#7a4fd0', skill: 0.955 },
  { name: 'JUN', color: '#ff9f45', dark: '#c96a12', skill: 0.945 },
  { name: 'AYA', color: '#f1fa8c', dark: '#a8b83a', skill: 0.935 },
  { name: 'LEO', color: '#ff6b6b', dark: '#b83232', skill: 0.925 },
];

const MAX_SPEED = 430;
const ACCEL = 340;
const BRAKE = 520;

export function makeKart(i) {
  // Two-column starting grid just behind the start line (sample 0).
  const row = Math.floor(i / 2), col = i % 2;
  const spot = sampleAt(SAMPLE_COUNT - 6 - row * 5, col === 0 ? -42 : 42);
  return {
    id: i, name: RACERS[i].name, color: RACERS[i].color, dark: RACERS[i].dark,
    skill: RACERS[i].skill,
    x: spot.x, y: spot.y, angle: spot.angle, speed: 0, vx: 0, vy: 0,
    sample: SAMPLE_COUNT - 6 - row * 5, progress: -6 - row * 5,
    lap: 1, finished: false, finishTime: 0,
    item: null, shield: 0, boost: 0, spin: 0, drift: 0, driftDir: 0, turbo: 0,
    offTrack: false, aiOffset: (i % 3 - 1) * 38, aiWobble: i * 1.7,
    bestLap: 0, lapStart: 0,
  };
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// input: {throttle:-1..1, steer:-1..1, drift:boolean}
export function stepKart(k, input, dt, raceTime) {
  if (k.spin > 0) {
    k.spin -= dt;
    k.speed = Math.max(0, k.speed - 600 * dt);
    k.angle += 11 * dt;
  } else {
    const drifting = input.drift && Math.abs(input.steer) > 0.1 && k.speed > 170;
    if (drifting) {
      if (k.driftDir === 0) k.driftDir = Math.sign(input.steer);
      k.drift += dt;
    } else {
      if (k.drift > 0.85) { k.turbo = 0.9; }        // charged mini-turbo
      else if (k.drift > 0.45) { k.turbo = Math.max(k.turbo, 0.45); }
      k.drift = 0; k.driftDir = 0;
    }
    const steerRate = (drifting ? 2.55 : 1.85) * Math.min(1, Math.abs(k.speed) / 190);
    k.angle += input.steer * steerRate * dt * (k.speed < 0 ? -1 : 1);

    let top = MAX_SPEED * (k.id === 0 ? 1 : k.skill);
    if (k.offTrack) top *= 0.52;
    if (k.boost > 0 || k.turbo > 0) top *= 1.42;
    if (input.throttle > 0) k.speed += ACCEL * input.throttle * dt * (k.speed < top ? 1 : 0.25);
    else if (input.throttle < 0) k.speed -= BRAKE * dt;
    k.speed -= k.speed * (k.offTrack ? 0.9 : 0.28) * dt;   // rolling drag
    if (k.speed > top) k.speed = Math.max(top, k.speed - 260 * dt);
    if (k.speed < -110) k.speed = -110;
    if (input.throttle === 0 && Math.abs(k.speed) < 4) k.speed = 0;
  }
  if (k.boost > 0) k.boost -= dt;
  if (k.turbo > 0) k.turbo -= dt;
  if (k.shield > 0) k.shield -= dt;

  // Velocity blends toward the heading; drifting keeps more of the old line,
  // which is what makes a drift slide wide and feel intentional.
  const grip = k.drift > 0 ? 3.2 : 9.0;
  const tx = Math.cos(k.angle) * k.speed, ty = Math.sin(k.angle) * k.speed;
  const blend = 1 - Math.exp(-grip * dt);
  k.vx += (tx - k.vx) * blend;
  k.vy += (ty - k.vy) * blend;
  k.x += k.vx * dt;
  k.y += k.vy * dt;

  const near = nearestSample(k.x, k.y, k.sample);
  let delta = near.index - k.sample;
  if (delta > SAMPLE_COUNT / 2) delta -= SAMPLE_COUNT;
  if (delta < -SAMPLE_COUNT / 2) delta += SAMPLE_COUNT;
  k.sample = near.index;
  k.progress += delta;
  const inShortcut = Math.hypot(k.x - SHORTCUT.x, k.y - SHORTCUT.y) < SHORTCUT.r;
  k.offTrack = near.dist > TRACK_WIDTH / 2 && !inShortcut;

  const lapNow = Math.floor(k.progress / SAMPLE_COUNT) + 1;
  if (lapNow > k.lap && !k.finished) {
    const lapTime = raceTime - k.lapStart;
    if (k.lapStart > 0 && (k.bestLap === 0 || lapTime < k.bestLap)) k.bestLap = lapTime;
    k.lapStart = raceTime;
    k.lap = lapNow;
  }
}

// AI: aim at a point ahead on the centerline with a personal lateral offset,
// brake for sharp bends, drift the hairpin, rubber-band gently so the pack
// stays a race instead of a parade.
export function aiInput(k, raceTime, playerProgress) {
  const lookAhead = 16 + Math.floor(Math.abs(k.speed) / 26);
  const wobble = Math.sin(raceTime * 0.35 + k.aiWobble) * 22;
  const target = sampleAt(k.sample + lookAhead, k.aiOffset + wobble);
  const want = Math.atan2(target.y - k.y, target.x - k.x);
  const diff = angleDiff(want, k.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const bend = Math.abs(angleDiff(SAMPLES[(k.sample + 26) % SAMPLE_COUNT].angle, SAMPLES[k.sample].angle));
  let throttle = 1;
  if (bend > 0.85 && k.speed > 300) throttle = 0.15;
  if (Math.abs(diff) > 1.15) throttle = -0.4;
  const gap = playerProgress - k.progress;
  k.skillBoost = gap > 60 ? 1.045 : gap < -60 ? 0.965 : 1;
  return { throttle, steer, drift: bend > 0.95 && k.speed > 260 && Math.abs(steer) > 0.55 };
}

export function racePosition(karts, kart) {
  let pos = 1;
  for (const other of karts) {
    if (other === kart) continue;
    if (other.finished && !kart.finished) pos++;
    else if (!other.finished && !kart.finished && other.progress > kart.progress) pos++;
    else if (other.finished && kart.finished && other.finishTime < kart.finishTime) pos++;
  }
  return pos;
}
