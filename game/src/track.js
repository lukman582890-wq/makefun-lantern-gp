// LANTERN GP track: a closed lantern-lit circuit defined by a centerline spline.
// The centerline is sampled into evenly spaced points; every kart's race progress,
// off-track slowdown and the AI racing line all read from those samples.

export const TRACK_WIDTH = 190;

// Control points of the circuit (world units). A flowing loop with a hairpin
// at the top-right, an S-bend at the bottom and a long back straight.
const CONTROL = [
  [0, 0], [520, -60], [980, 40], [1240, 300], [1180, 620], [820, 760],
  [860, 1080], [520, 1280], [120, 1180], [-160, 880], [-420, 1080],
  [-760, 900], [-820, 520], [-560, 260], [-300, 60],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrackSamples() {
  const samples = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < 24; s++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / 24);
      samples.push({ x, y });
    }
  }
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    a.nx = Math.cos(a.angle + Math.PI / 2);
    a.ny = Math.sin(a.angle + Math.PI / 2);
  }
  return samples;
}

export const SAMPLES = buildTrackSamples();
export const SAMPLE_COUNT = SAMPLES.length;

// Index of the centerline sample nearest to a point, searched near a hint
// index so a kart can never teleport its progress across the circuit.
export function nearestSample(x, y, hint) {
  let best = hint, bestD = Infinity;
  for (let o = -40; o <= 40; o++) {
    const i = ((hint + o) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT;
    const dx = SAMPLES[i].x - x, dy = SAMPLES[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

export function sampleAt(index, lateral) {
  const s = SAMPLES[((index % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT];
  return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, angle: s.angle };
}

// Item boxes sit in two rows across the track at these sample indices.
export const ITEM_ROWS = [60, 150, 240, 320];
export function itemBoxPositions() {
  const out = [];
  for (const row of ITEM_ROWS) {
    for (const lat of [-55, 0, 55]) out.push({ ...sampleAt(row, lat), row, taken: 0 });
  }
  return out;
}

// Boost pads on the racing line, plus one on the dirt shortcut cutting the
// bottom-left hairpin: find it by trying, it rewards a brave line.
export const BOOST_PADS = [
  { ...sampleAt(28, 0) }, { ...sampleAt(196, -30) }, { ...sampleAt(282, 25) },
];
export const SHORTCUT = { x: -585, y: 985, r: 150 };
export const SHORTCUT_PAD = { x: -585, y: 985, angle: -0.6 };

export const WORLD_BOUNDS = { minX: -1050, maxX: 1450, minY: -260, maxY: 1500 };
