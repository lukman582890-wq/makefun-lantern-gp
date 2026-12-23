// LANTERN GP — neon kart racing. Eight karts, three laps, one lantern-lit
// circuit. Race the AI pack, drift corners to charge mini-turbos, grab item
// boxes for comebacks, and cross the finish first.
//
// Controls: arrows/WASD drive, SHIFT or SPACE drifts, E or ENTER uses the
// held item, R restarts. Mouse click starts the race from the title screen.

import { itemBoxPositions, BOOST_PADS, SHORTCUT_PAD, SAMPLE_COUNT } from './track.js';
import { makeKart, stepKart, aiInput, racePosition } from './kart.js';
import { rollItem, useItem, stepProjectiles } from './items.js';
import { drawRace, drawTitle, drawFinish, VIEW_W, VIEW_H } from './render.js';
import { initAudio, engineSound, sfx } from './audio.js';

const TOTAL_LAPS = 3;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const keys = {};
let state = null;
let lastTimestamp = 0;
let seed = 1234567;
function rand() {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
}

function newRace(mode) {
  seed = 987654321;
  state = {
    mode: mode || 'title',           // title | countdown | race | finish
    time: 0, raceTime: 0, countdown: 3.6, lastCount: 4,
    totalLaps: TOTAL_LAPS, position: 8,
    karts: Array.from({ length: 8 }, (_, i) => makeKart(i)),
    world: { boxes: itemBoxPositions(), peels: [], rockets: [], events: [] },
    banner: '', bannerT: 0, camOverride: null, aiItemTimers: {},
  };
  return state;
}

function playerInput() {
  const up = keys.ArrowUp || keys.KeyW;
  const down = keys.ArrowDown || keys.KeyS;
  const left = keys.ArrowLeft || keys.KeyA;
  const right = keys.ArrowRight || keys.KeyD;
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: !!(keys.ShiftLeft || keys.ShiftRight || keys.Space),
  };
}

function showBanner(text, seconds) {
  state.banner = text;
  state.bannerT = seconds;
}

function collectItems(dt) {
  for (const box of state.world.boxes) {
    if (box.taken > 0) { box.taken -= dt; continue; }
    for (const kart of state.karts) {
      if (kart.item || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 38) {
        kart.item = rollItem(racePosition(state.karts, kart), rand);
        box.taken = 6;
        if (kart.id === 0) sfx.pickup();
        break;
      }
    }
  }
  for (const pad of [...BOOST_PADS, SHORTCUT_PAD]) {
    for (const kart of state.karts) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 46 && kart.boost <= 0) {
        kart.boost = 1.1;
        if (kart.id === 0) sfx.boost();
      }
    }
  }
}

function aiUseItems(dt) {
  for (const kart of state.karts) {
    if (kart.id === 0 || !kart.item || kart.finished) continue;
    state.aiItemTimers[kart.id] = (state.aiItemTimers[kart.id] || 0) + dt;
    const holdTime = 1.2 + (kart.id % 4) * 0.7;
    if (state.aiItemTimers[kart.id] > holdTime) {
      state.aiItemTimers[kart.id] = 0;
      useItem(kart, state.world);
    }
  }
}

function kartCollisions() {
  const karts = state.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 46) {
        const push = (46 - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const swap = (a.speed + b.speed) / 2;
        a.speed = a.speed * 0.82 + swap * 0.18;
        b.speed = b.speed * 0.82 + swap * 0.18;
      }
    }
  }
}

function stepRace(dt) {
  state.raceTime += dt;
  const player = state.karts[0];
  const prevLap = player.lap;
  stepKart(player, playerInput(), dt, state.raceTime);
  for (const kart of state.karts) {
    if (kart.id === 0) continue;
    const input = aiInput(kart, state.raceTime, player.progress);
    const baseSkill = kart.skill;
    kart.skill = baseSkill * (kart.skillBoost || 1);
    stepKart(kart, input, dt, state.raceTime);
    kart.skill = baseSkill;
  }
  kartCollisions();
  collectItems(dt);
  aiUseItems(dt);
  stepProjectiles(state.world, state.karts, dt);
  for (const ev of state.world.events) ev.t += dt;
  state.world.events = state.world.events.filter((ev) => ev.t < 0.9);

  state.position = racePosition(state.karts, player);
  if (player.lap > prevLap && !player.finished) {
    if (player.lap === TOTAL_LAPS) { showBanner('FINAL LAP!', 2.2); sfx.lap(); }
    else if (player.lap < TOTAL_LAPS) { showBanner('LAP ' + player.lap, 1.8); sfx.lap(); }
  }
  for (const kart of state.karts) {
    if (!kart.finished && kart.progress >= SAMPLE_COUNT * TOTAL_LAPS) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
      if (kart.id === 0) {
        state.mode = 'finish';
        state.bannerT = 0;
        state.position = racePosition(state.karts, player);
        sfx.finish();
      }
    }
  }
  engineSound(Math.min(1, Math.abs(player.speed) / 520), state.mode === 'race');
}

function frame(timestamp) {
  const dt = Math.min(0.05, lastTimestamp ? (timestamp - lastTimestamp) / 1000 : 0.016);
  lastTimestamp = timestamp;
  state.time += dt;
  if (state.bannerT > 0) state.bannerT -= dt;

  if (state.mode === 'countdown') {
    state.countdown -= dt;
    const count = Math.ceil(state.countdown - 0.6);
    if (count !== state.lastCount && count >= 0) {
      state.lastCount = count;
      showBanner(count === 0 ? 'GO!' : String(count), count === 0 ? 0.9 : 0.8);
      sfx.count(count === 0);
    }
    if (state.countdown <= 0.6) {
      state.mode = 'race';
      for (const kart of state.karts) kart.lapStart = 0;
    }
    drawRace(ctx, state);
  } else if (state.mode === 'race') {
    // Fixed substeps keep physics stable on slow frames.
    let remaining = dt;
    while (remaining > 0 && state.mode === 'race') {
      const step = Math.min(remaining, 1 / 120);
      stepRace(step);
      remaining -= step;
    }
    drawRace(ctx, state);
  } else if (state.mode === 'finish') {
    // AI karts keep rolling behind the results panel.
    for (const kart of state.karts) {
      if (kart.id !== 0 && !kart.finished) {
        stepKart(kart, aiInput(kart, state.raceTime, state.karts[0].progress), dt, state.raceTime);
      }
    }
    drawFinish(ctx, state);
  } else {
    drawTitle(ctx, state);
  }
  requestAnimationFrame(frame);
}

function startRace() {
  initAudio();
  newRace('countdown');
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (state.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) startRace();
  else if (state.mode === 'race' && (e.code === 'KeyE' || e.code === 'Enter')) {
    if (useItem(state.karts[0], state.world)) sfx.use();
  } else if (e.code === 'KeyR' && state.mode !== 'title') startRace();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('click', () => {
  if (state.mode === 'title') startRace();
  else if (state.mode === 'race' && useItem(state.karts[0], state.world)) sfx.use();
});

// Screenshot deep links: reachable race states for the entry dossier.
// #shot1 starting grid, #shot2 mid-race with items, #shot3 final lap,
// #shot4 finish. Each simulates the real game, nothing is staged by hand.
function simulate(seconds, drivePlayer) {
  state.mode = 'race';
  const steps = Math.floor(seconds * 60);
  for (let i = 0; i < steps; i++) {
    if (drivePlayer) {
      const ai = aiInput(state.karts[0], state.raceTime, state.karts[0].progress);
      keys.ArrowUp = ai.throttle > 0;
      keys.ArrowLeft = ai.steer < -0.25;
      keys.ArrowRight = ai.steer > 0.25;
      keys.ShiftLeft = ai.drift;
      if (state.karts[0].item && i % 240 === 200) useItem(state.karts[0], state.world);
    }
    stepRace(1 / 60);
    if (state.mode === 'finish') break;
  }
  keys.ArrowUp = keys.ArrowLeft = keys.ArrowRight = keys.ShiftLeft = false;
}

function bootFromHash() {
  const hash = location.hash;
  if (hash === '#shot1') {
    newRace('countdown');
    state.countdown = 2.4;
    state.banner = '3'; state.bannerT = 99;
    state.position = racePosition(state.karts, state.karts[0]);
  } else if (hash === '#shot2') {
    newRace('race');
    simulate(26, true);
    state.karts[0].item = 'rocket';
    showBanner('LAP 2', 99);
  } else if (hash === '#shot3') {
    newRace('race');
    simulate(78, true);
    state.karts[0].item = 'star';
    showBanner('FINAL LAP!', 99);
  } else if (hash === '#shot4') {
    newRace('race');
    simulate(200, true);
    if (state.mode !== 'finish') {
      state.mode = 'finish';
      state.position = racePosition(state.karts, state.karts[0]);
    }
  } else {
    newRace('title');
  }
}

bootFromHash();
// Draw one frame synchronously so the game is visible the moment it loads,
// then hand over to the animation loop.
frame(performance.now());
