// Items for LANTERN GP: pickups that create comebacks without deciding the
// race by luck. Trailing karts draw stronger items; the leader draws defence.

export const ITEMS = {
  boost:  { label: 'BOOST',  icon: '▲', color: '#ffd23f' },
  shield: { label: 'SHIELD', icon: '◆', color: '#4cc9f0' },
  peel:   { label: 'PEEL',   icon: '◐', color: '#f1fa8c' },
  rocket: { label: 'ROCKET', icon: '➤', color: '#ff6b6b' },
  star:   { label: 'STAR',   icon: '★', color: '#ffe66d' },
};

// position is 1..8. First place gets peel/shield, last place gets star/rocket.
export function rollItem(position, rand) {
  const table = position <= 2
    ? ['peel', 'shield', 'boost', 'peel']
    : position <= 5
      ? ['boost', 'peel', 'shield', 'rocket', 'boost']
      : ['rocket', 'star', 'boost', 'rocket', 'star'];
  return table[Math.floor(rand() * table.length) % table.length];
}

export function useItem(kart, world) {
  const item = kart.item;
  if (!item || kart.spin > 0) return null;
  kart.item = null;
  if (item === 'boost') kart.boost = 1.5;
  else if (item === 'shield') kart.shield = 6;
  else if (item === 'star') { kart.boost = 2.6; kart.shield = 2.6; }
  else if (item === 'peel') {
    world.peels.push({
      x: kart.x - Math.cos(kart.angle) * 34,
      y: kart.y - Math.sin(kart.angle) * 34,
      owner: kart.id, age: 0,
    });
  } else if (item === 'rocket') {
    world.rockets.push({
      x: kart.x + Math.cos(kart.angle) * 36,
      y: kart.y + Math.sin(kart.angle) * 36,
      angle: kart.angle, speed: 620, owner: kart.id, life: 3.2, sample: kart.sample,
    });
  }
  return item;
}

// A hit spins a kart exactly once. A shield eats the hit instead and pops.
export function hitKart(kart, world, source) {
  if (kart.spin > 0 || kart.finished) return false;
  if (kart.shield > 0) {
    kart.shield = 0;
    world.events.push({ type: 'shield-pop', x: kart.x, y: kart.y, t: 0 });
    return false;
  }
  kart.spin = 1.15;
  kart.drift = 0; kart.driftDir = 0;
  world.events.push({ type: 'spin', x: kart.x, y: kart.y, t: 0, source });
  return true;
}

export function stepProjectiles(world, karts, dt) {
  for (const peel of world.peels) peel.age += dt;
  world.peels = world.peels.filter((peel) => {
    if (peel.age > 25) return false;
    for (const kart of karts) {
      if (kart.id === peel.owner && peel.age < 1.2) continue;
      if (Math.hypot(kart.x - peel.x, kart.y - peel.y) < 30) {
        hitKart(kart, world, 'peel');
        return false;
      }
    }
    return true;
  });

  world.rockets = world.rockets.filter((rocket) => {
    rocket.life -= dt;
    if (rocket.life <= 0) return false;
    // Rockets home along the track toward the nearest kart ahead of the owner.
    let target = null, bestGap = Infinity;
    for (const kart of karts) {
      if (kart.id === rocket.owner || kart.finished) continue;
      const d = Math.hypot(kart.x - rocket.x, kart.y - rocket.y);
      if (d < 460 && d < bestGap) { bestGap = d; target = kart; }
    }
    if (target) {
      const want = Math.atan2(target.y - rocket.y, target.x - rocket.x);
      let diff = want - rocket.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rocket.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));
    }
    rocket.x += Math.cos(rocket.angle) * rocket.speed * dt;
    rocket.y += Math.sin(rocket.angle) * rocket.speed * dt;
    world.events.push({ type: 'rocket-trail', x: rocket.x, y: rocket.y, t: 0 });
    for (const kart of karts) {
      if (kart.id === rocket.owner) continue;
      if (Math.hypot(kart.x - rocket.x, kart.y - rocket.y) < 34) {
        hitKart(kart, world, 'rocket');
        return false;
      }
    }
    return true;
  });
}
