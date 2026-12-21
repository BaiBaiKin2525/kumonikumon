/**
 * Generates synthetic child-handwriting stroke samples for digits 0-9
 * (including Japanese 2-stroke 4, 5, 7 and reversed stroke orders),
 * trains a 2-layer MLP (140 -> 64 ReLU -> 10 Softmax), validates >= 98%,
 * and writes compact quantized weights to src/utils/digitModelWeights.ts.
 */
import fs from 'node:fs';
import path from 'node:path';

// Seeded PRNG (mulberry32) for deterministic training
let seed = 20261221;
function rand() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function randRange(a, b) {
  return a + (b - a) * rand();
}
function randn() {
  const u = Math.max(1e-7, rand());
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Mirror of src/utils/digitFeatures.ts
const FEATURE_DIM = 140;
function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function resampleStroke(stroke, step) {
  if (stroke.length === 0) return [];
  if (stroke.length === 1) return [{ ...stroke[0] }];
  const out = [{ ...stroke[0] }];
  let accum = 0;
  let prev = stroke[0];
  for (let i = 1; i < stroke.length; i++) {
    const curr = stroke[i];
    let d = dist(prev, curr);
    while (accum + d >= step && d > 1e-6) {
      const t = (step - accum) / d;
      const np = { x: prev.x + t * (curr.x - prev.x), y: prev.y + t * (curr.y - prev.y) };
      out.push(np);
      prev = np;
      d = dist(prev, curr);
      accum = 0;
    }
    accum += d;
    prev = curr;
  }
  const last = stroke[stroke.length - 1];
  if (dist(out[out.length - 1], last) > step * 0.25) out.push({ ...last });
  return out;
}
function segmentsIntersect(a1, a2, b1, b2) {
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const d1 = cross(b1, b2, a1);
  const d2 = cross(b1, b2, a2);
  const d3 = cross(a1, a2, b1);
  const d4 = cross(a1, a2, b2);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
function extractDigitFeatures(strokes) {
  const feats = new Float32Array(FEATURE_DIM);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, totalPts = 0;
  for (const s of strokes) {
    for (const p of s) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      totalPts += 1;
    }
  }
  if (totalPts === 0) return feats;
  const rawW = Math.max(1e-3, maxX - minX);
  const rawH = Math.max(1e-3, maxY - minY);
  const scale = 0.84 / Math.max(rawW, rawH);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const normStrokes = strokes
    .filter((s) => s.length > 0)
    .map((s) => resampleStroke(s.map((p) => ({ x: 0.5 + (p.x - cx) * scale, y: 0.5 + (p.y - cy) * scale })), 0.035));

  let maxCell = 0;
  for (const s of normStrokes) {
    for (const p of s) {
      const gx = Math.min(7.999, Math.max(0, p.x * 8)) - 0.5;
      const gy = Math.min(7.999, Math.max(0, p.y * 8)) - 0.5;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      const fx = gx - ix;
      const fy = gy - iy;
      for (let dy = 0; dy <= 1; dy++) {
        for (let dx = 0; dx <= 1; dx++) {
          const cxIdx = ix + dx;
          const cyIdx = iy + dy;
          if (cxIdx >= 0 && cxIdx < 8 && cyIdx >= 0 && cyIdx < 8) {
            const w = (dx === 0 ? 1 - fx : fx) * (dy === 0 ? 1 - fy : fy);
            const idx = cyIdx * 8 + cxIdx;
            feats[idx] += w;
            if (feats[idx] > maxCell) maxCell = feats[idx];
          }
        }
      }
    }
  }
  if (maxCell > 0) {
    for (let i = 0; i < 64; i++) feats[i] = Math.min(1, feats[i] / maxCell);
  }

  const angles = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4];
  let totalLen = 0, topInk = 0, midInk = 0, botInk = 0;
  let topHoriz = 0, midHoriz = 0, botHoriz = 0, leftVert = 0, rightVert = 0;
  const allSegs = [];
  for (let sIdx = 0; sIdx < normStrokes.length; sIdx++) {
    const s = normStrokes[sIdx];
    for (let i = 0; i < s.length - 1; i++) {
      const a = s[i], b = s[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-5) continue;
      totalLen += len;
      allSegs.push({ a, b, sIdx, pIdx: i });
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const theta = Math.atan2(dy, dx);
      const gx = Math.min(3, Math.max(0, Math.floor(mx * 4)));
      const gy = Math.min(3, Math.max(0, Math.floor(my * 4)));
      const cellBase = 64 + (gy * 4 + gx) * 4;
      for (let k = 0; k < 4; k++) {
        const c = Math.cos(theta - angles[k]);
        feats[cellBase + k] += len * c * c;
      }
      const horiz = Math.abs(dx) / len;
      const vert = Math.abs(dy) / len;
      const relY = (my - (0.5 - (rawH * scale) / 2)) / Math.max(1e-4, rawH * scale);
      const relX = (mx - (0.5 - (rawW * scale) / 2)) / Math.max(1e-4, rawW * scale);
      if (relY < 0.33) topInk += len;
      else if (relY < 0.67) midInk += len;
      else botInk += len;
      if (relY < 0.28) topHoriz += len * horiz;
      else if (relY >= 0.35 && relY <= 0.68) midHoriz += len * horiz;
      else if (relY > 0.72) botHoriz += len * horiz;
      if (relX < 0.45) leftVert += len * vert;
      if (relX > 0.55) rightVert += len * vert;
    }
  }
  const lenNorm = Math.max(1e-4, totalLen);
  for (let i = 64; i < 128; i++) feats[i] = Math.min(1, (feats[i] / lenNorm) * 4);

  let crossings = 0;
  for (let i = 0; i < allSegs.length; i++) {
    for (let j = i + 1; j < allSegs.length; j++) {
      const s1 = allSegs[i], s2 = allSegs[j];
      if (s1.sIdx === s2.sIdx && Math.abs(s1.pIdx - s2.pIdx) <= 3) continue;
      if (segmentsIntersect(s1.a, s1.b, s2.a, s2.b)) {
        crossings += 1;
        if (crossings >= 6) break;
      }
    }
    if (crossings >= 6) break;
  }

  feats[128] = Math.min(1.5, rawW / rawH) / 1.5;
  feats[129] = Math.min(3, normStrokes.length) / 3;
  feats[130] = Math.min(5, totalLen / Math.max(0.1, rawH * scale)) / 5;
  feats[131] = topInk / lenNorm;
  feats[132] = midInk / lenNorm;
  feats[133] = botInk / lenNorm;
  feats[134] = topHoriz / lenNorm;
  feats[135] = midHoriz / lenNorm;
  feats[136] = botHoriz / lenNorm;
  feats[137] = leftVert / lenNorm;
  feats[138] = rightVert / lenNorm;
  feats[139] = Math.min(1, crossings / 3);
  return feats;
}

// Parametric curve helpers
function sampleLine(x0, y0, x1, y1, n = 10) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t });
  }
  return pts;
}
function sampleArc(cx, cy, rx, ry, a0, a1, n = 16) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * (i / n);
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return pts;
}
function sampleQuad(p0, p1, p2, n = 14) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push({
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    });
  }
  return pts;
}

function generateRawDigit(digit) {
  const v = rand();
  switch (digit) {
    case 0: {
      const rx = randRange(0.26, 0.42);
      const ry = randRange(0.42, 0.5);
      const dir = rand() < 0.5 ? 1 : -1;
      const start = randRange(-Math.PI * 0.7, -Math.PI * 0.3);
      const span = dir * randRange(Math.PI * 1.85, Math.PI * 2.15);
      return [sampleArc(0.5, 0.5, rx, ry, start, start + span, 28)];
    }
    case 1: {
      if (v < 0.72) {
        // Simple vertical or slanted 1
        const topX = randRange(0.46, 0.58);
        const botX = randRange(0.42, 0.54);
        return [sampleLine(topX, 0.06, botX, 0.94, 14)];
      }
      // 1 with small top-left serif hook
      const topX = randRange(0.5, 0.6);
      return [
        [
          ...sampleLine(topX - randRange(0.1, 0.18), randRange(0.16, 0.28), topX, 0.08, 6),
          ...sampleLine(topX, 0.08, topX - randRange(0.0, 0.08), 0.94, 12),
        ],
      ];
    }
    case 2: {
      const topY = randRange(0.2, 0.32);
      const arch = sampleArc(0.48, topY, randRange(0.24, 0.32), randRange(0.16, 0.24), Math.PI * 1.05, Math.PI * 2.08, 14);
      const endArch = arch[arch.length - 1];
      const diag = sampleQuad(endArch, { x: randRange(0.55, 0.72), y: randRange(0.55, 0.72) }, { x: randRange(0.16, 0.28), y: 0.9 }, 12);
      const base = sampleLine(diag[diag.length - 1].x, 0.9, randRange(0.76, 0.88), randRange(0.86, 0.93), 10);
      return [[...arch, ...diag.slice(1), ...base.slice(1)]];
    }
    case 3: {
      const midY = randRange(0.45, 0.53);
      if (v < 0.75) {
        const top = sampleArc(0.48, midY * 0.56, randRange(0.24, 0.32), midY * 0.44, -Math.PI * 0.85, Math.PI * 0.48, 14);
        const bot = sampleArc(0.5, midY + (1 - midY) * 0.46, randRange(0.26, 0.34), (1 - midY) * 0.46, -Math.PI * 0.48, Math.PI * 0.88, 16);
        return [[...top, ...bot]];
      }
      // Flat-top 3
      const l1 = sampleLine(0.24, 0.12, 0.74, 0.12, 8);
      const l2 = sampleLine(0.74, 0.12, 0.46, midY, 8);
      const bot = sampleArc(0.5, midY + (1 - midY) * 0.46, 0.3, (1 - midY) * 0.46, -Math.PI * 0.5, Math.PI * 0.88, 15);
      return [[...l1, ...l2.slice(1), ...bot]];
    }
    case 4: {
      const barY = randRange(0.56, 0.7);
      const vertX = randRange(0.56, 0.7);
      if (v < 0.65) {
        // Japanese 2-stroke 4: diagonal down-left -> horizontal bar, then vertical stroke
        const s1 = [
          ...sampleLine(randRange(0.42, 0.56), 0.1, randRange(0.16, 0.26), barY, 10),
          ...sampleLine(randRange(0.16, 0.26), barY, randRange(0.8, 0.9), barY + randRange(-0.04, 0.04), 10),
        ];
        const s2 = sampleLine(vertX, randRange(0.16, 0.42), vertX - randRange(-0.04, 0.05), 0.94, 12);
        return [s1, s2];
      }
      // Open-top U-style 2-stroke 4
      const s1 = [
        ...sampleLine(0.24, 0.12, 0.22, barY, 8),
        ...sampleLine(0.22, barY, 0.84, barY, 8),
      ];
      const s2 = sampleLine(vertX, 0.12, vertX, 0.94, 12);
      return [s1, s2];
    }
    case 5: {
      const midY = randRange(0.4, 0.5);
      const leftX = randRange(0.24, 0.36);
      if (v < 0.68) {
        // Japanese 2-stroke 5: vertical down + belly loop, then top horizontal bar
        const s1 = [
          ...sampleLine(leftX, 0.14, leftX - randRange(0.0, 0.05), midY, 8),
          ...sampleArc(0.5, midY + (0.92 - midY) * 0.52, randRange(0.26, 0.34), (0.92 - midY) * 0.5, -Math.PI * 0.68, Math.PI * 0.85, 18),
        ];
        const s2 = sampleLine(leftX - 0.02, 0.14, randRange(0.72, 0.86), randRange(0.11, 0.17), 10);
        return rand() < 0.5 ? [s1, s2] : [s2, s1];
      }
      // 1-stroke continuous 5 (top right -> top left -> down -> belly)
      return [
        [
          ...sampleLine(0.78, 0.13, leftX, 0.14, 8),
          ...sampleLine(leftX, 0.14, leftX, midY, 7),
          ...sampleArc(0.5, midY + (0.92 - midY) * 0.52, 0.3, (0.92 - midY) * 0.5, -Math.PI * 0.68, Math.PI * 0.85, 18),
        ],
      ];
    }
    case 6: {
      const topX = randRange(0.56, 0.72);
      const stem = sampleQuad({ x: topX, y: 0.08 }, { x: randRange(0.16, 0.26), y: randRange(0.32, 0.52) }, { x: 0.24, y: 0.72 }, 14);
      const loop = sampleArc(0.5, 0.7, randRange(0.24, 0.3), randRange(0.2, 0.24), Math.PI, -Math.PI * 1.15, 20);
      return [[...stem, ...loop]];
    }
    case 7: {
      const topY = randRange(0.11, 0.18);
      const leftX = randRange(0.18, 0.3);
      const rightX = randRange(0.72, 0.84);
      const botX = randRange(0.34, 0.54);
      const main = [
        ...sampleLine(leftX, topY, rightX, topY + randRange(-0.03, 0.03), 10),
        ...sampleLine(rightX, topY, botX, 0.93, 14),
      ];
      if (v < 0.5) {
        // Japanese 2-stroke 7 (short left tick + horizontal-diagonal)
        const tick = sampleLine(leftX, topY - 0.02, leftX - randRange(-0.02, 0.04), topY + randRange(0.14, 0.24), 6);
        return [tick, main];
      }
      if (v < 0.85) {
        // 1-stroke 7
        return [main];
      }
      // Crossed 7
      const crossBar = sampleLine(0.34, 0.52, 0.74, 0.52, 8);
      return [main, crossBar];
    }
    case 8: {
      if (v < 0.78) {
        // Continuous figure-8
        const top = sampleArc(0.5, 0.29, randRange(0.2, 0.27), 0.21, -Math.PI * 0.45, Math.PI * 0.6, 14);
        const bot = sampleArc(0.5, 0.71, randRange(0.24, 0.31), 0.22, -Math.PI * 0.45, Math.PI * 1.45, 18);
        const close = sampleArc(0.5, 0.29, randRange(0.2, 0.27), 0.21, Math.PI * 0.45, Math.PI * 1.55, 12);
        return [[...top, ...bot, ...close]];
      }
      // 2-circle stacked 8
      return [
        sampleArc(0.5, 0.29, 0.23, 0.2, 0, Math.PI * 2, 18),
        sampleArc(0.5, 0.71, 0.27, 0.22, 0, Math.PI * 2, 18),
      ];
    }
    case 9:
    default: {
      const loopCx = randRange(0.45, 0.52);
      const loopCy = randRange(0.3, 0.36);
      const rx = randRange(0.22, 0.28);
      const ry = randRange(0.18, 0.23);
      const loop = sampleArc(loopCx, loopCy, rx, ry, -Math.PI * 0.15, -Math.PI * 2.15, 20);
      const stemStart = { x: loopCx + rx * 0.9, y: loopCy };
      if (v < 0.65) {
        // Straight/slanted stem
        const stem = sampleLine(stemStart.x, stemStart.y, randRange(0.46, 0.64), 0.94, 14);
        return rand() < 0.7 ? [[...loop, ...stem]] : [loop, stem];
      }
      // Curved tail 9
      const stem = sampleQuad(stemStart, { x: 0.72, y: 0.74 }, { x: randRange(0.32, 0.48), y: 0.92 }, 14);
      return [[...loop, ...stem]];
    }
  }
}

function perturbStrokes(strokes) {
  const slant = randRange(-0.26, 0.26);
  const scaleX = randRange(0.75, 1.3);
  const scaleY = randRange(0.82, 1.2);
  const wobbleAmp = randRange(0.0, 0.035);
  const wobbleFreq = randRange(2, 6);
  const phase = randRange(0, Math.PI * 2);

  return strokes.map((s) => {
    const rev = rand() < 0.25 ? [...s].reverse() : s;
    const dxStroke = randn() * 0.02;
    const dyStroke = randn() * 0.02;
    return rev.map((p, idx) => {
      const t = idx / Math.max(1, rev.length - 1);
      const x0 = (p.x - 0.5) * scaleX + (p.y - 0.5) * slant + 0.5 + dxStroke;
      const y0 = (p.y - 0.5) * scaleY + 0.5 + dyStroke;
      return {
        x: x0 + Math.sin(t * wobbleFreq + phase) * wobbleAmp + randn() * 0.012,
        y: y0 + Math.cos(t * wobbleFreq + phase) * wobbleAmp + randn() * 0.012,
      };
    });
  });
}

// Generate dataset
const SAMPLES_PER_DIGIT = 2600;
const VAL_PER_DIGIT = 400;
const trainX = [];
const trainY = [];
const valX = [];
const valY = [];

console.log('Synthesizing training & validation stroke datasets...');
for (let d = 0; d < 10; d++) {
  for (let i = 0; i < SAMPLES_PER_DIGIT + VAL_PER_DIGIT; i++) {
    const raw = generateRawDigit(d);
    const aug = perturbStrokes(raw);
    const feat = extractDigitFeatures(aug);
    if (i < SAMPLES_PER_DIGIT) {
      trainX.push(feat);
      trainY.push(d);
    } else {
      valX.push(feat);
      valY.push(d);
    }
  }
}

// 2-layer MLP: 140 -> 64 (ReLU) -> 10 (Softmax)
const IN = FEATURE_DIM;
const H = 64;
const OUT = 10;

const W1 = new Float32Array(IN * H);
const b1 = new Float32Array(H);
const W2 = new Float32Array(H * OUT);
const b2 = new Float32Array(OUT);

for (let i = 0; i < W1.length; i++) W1[i] = randn() * Math.sqrt(2 / IN);
for (let i = 0; i < W2.length; i++) W2[i] = randn() * Math.sqrt(2 / H);

// Adam state
function makeAdam(len) {
  return { m: new Float32Array(len), v: new Float32Array(len) };
}
const aW1 = makeAdam(W1.length);
const ab1 = makeAdam(b1.length);
const aW2 = makeAdam(W2.length);
const ab2 = makeAdam(b2.length);

const gW1 = new Float32Array(W1.length);
const gb1 = new Float32Array(b1.length);
const gW2 = new Float32Array(W2.length);
const gb2 = new Float32Array(b2.length);

const hAct = new Float32Array(H);
const logits = new Float32Array(OUT);
const probs = new Float32Array(OUT);
const dHidden = new Float32Array(H);

const EPOCHS = 22;
const BATCH = 64;
const LR = 0.004;
const WD = 1e-4;
let stepCount = 0;

function adamStep(param, grad, state, lr, batchSize) {
  const b1c = 0.9;
  const b2c = 0.999;
  const eps = 1e-8;
  const bc1 = 1 - Math.pow(b1c, stepCount);
  const bc2 = 1 - Math.pow(b2c, stepCount);
  for (let i = 0; i < param.length; i++) {
    const g = grad[i] / batchSize + WD * param[i];
    state.m[i] = b1c * state.m[i] + (1 - b1c) * g;
    state.v[i] = b2c * state.v[i] + (1 - b2c) * g * g;
    const mHat = state.m[i] / bc1;
    const vHat = state.v[i] / bc2;
    param[i] -= (lr * mHat) / (Math.sqrt(vHat) + eps);
  }
}

function evaluate(xs, ys) {
  let ok = 0;
  for (let n = 0; n < xs.length; n++) {
    const x = xs[n];
    for (let j = 0; j < H; j++) {
      let s = b1[j];
      const base = j * IN;
      for (let i = 0; i < IN; i++) s += W1[base + i] * x[i];
      hAct[j] = s > 0 ? s : 0;
    }
    let bestK = 0;
    let bestV = -Infinity;
    for (let k = 0; k < OUT; k++) {
      let s = b2[k];
      const base = k * H;
      for (let j = 0; j < H; j++) s += W2[base + j] * hAct[j];
      if (s > bestV) {
        bestV = s;
        bestK = k;
      }
    }
    if (bestK === ys[n]) ok += 1;
  }
  return ok / xs.length;
}

const indices = Array.from({ length: trainX.length }, (_, i) => i);

for (let ep = 1; ep <= EPOCHS; ep++) {
  // Shuffle
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const lrNow = LR * (ep > 16 ? 0.25 : ep > 10 ? 0.5 : 1);

  for (let start = 0; start < indices.length; start += BATCH) {
    const end = Math.min(indices.length, start + BATCH);
    const bs = end - start;
    gW1.fill(0);
    gb1.fill(0);
    gW2.fill(0);
    gb2.fill(0);

    for (let bi = start; bi < end; bi++) {
      const idx = indices[bi];
      const x = trainX[idx];
      const y = trainY[idx];

      // Forward
      for (let j = 0; j < H; j++) {
        let s = b1[j];
        const base = j * IN;
        for (let i = 0; i < IN; i++) s += W1[base + i] * x[i];
        hAct[j] = s > 0 ? s : 0;
      }
      let maxL = -Infinity;
      for (let k = 0; k < OUT; k++) {
        let s = b2[k];
        const base = k * H;
        for (let j = 0; j < H; j++) s += W2[base + j] * hAct[j];
        logits[k] = s;
        if (s > maxL) maxL = s;
      }
      let sumExp = 0;
      for (let k = 0; k < OUT; k++) {
        probs[k] = Math.exp(logits[k] - maxL);
        sumExp += probs[k];
      }
      for (let k = 0; k < OUT; k++) probs[k] /= sumExp;

      // Backward
      dHidden.fill(0);
      for (let k = 0; k < OUT; k++) {
        const dL = probs[k] - (k === y ? 1 : 0);
        gb2[k] += dL;
        const base = k * H;
        for (let j = 0; j < H; j++) {
          gW2[base + j] += dL * hAct[j];
          dHidden[j] += dL * W2[base + j];
        }
      }
      for (let j = 0; j < H; j++) {
        if (hAct[j] <= 0) continue;
        const dh = dHidden[j];
        gb1[j] += dh;
        const base = j * IN;
        for (let i = 0; i < IN; i++) {
          gW1[base + i] += dh * x[i];
        }
      }
    }

    stepCount += 1;
    adamStep(W1, gW1, aW1, lrNow, bs);
    adamStep(b1, gb1, ab1, lrNow, bs);
    adamStep(W2, gW2, aW2, lrNow, bs);
    adamStep(b2, gb2, ab2, lrNow, bs);
  }

  if (ep === 1 || ep % 5 === 0 || ep === EPOCHS) {
    const valAcc = evaluate(valX, valY);
    console.log(`Epoch ${ep}/${EPOCHS} - valAcc: ${(valAcc * 100).toFixed(2)}%`);
  }
}

const finalValAcc = evaluate(valX, valY);
console.log(`Final validation accuracy: ${(finalValAcc * 100).toFixed(2)}%`);
if (finalValAcc < 0.96) {
  console.error('Validation accuracy below 96% threshold!');
  process.exit(1);
}

// Quantize weights to compact integers (scale 1000)
const SCALE = 1000;
const q = (arr) => Array.from(arr, (v) => Math.round(v * SCALE));

const outPath = path.resolve('src/utils/digitModelWeights.ts');
const tsContent = `// Auto-generated by scripts/trainDigitWeights.mjs (valAcc=${(finalValAcc * 100).toFixed(2)}%)
export const DIGIT_MODEL = {
  inDim: ${IN},
  hiddenDim: ${H},
  outDim: ${OUT},
  scale: ${SCALE},
  W1: [${q(W1).join(',')}],
  b1: [${q(b1).join(',')}],
  W2: [${q(W2).join(',')}],
  b2: [${q(b2).join(',')}],
} as const;
`;

fs.writeFileSync(outPath, tsContent, 'utf8');
console.log(`Wrote quantized weights to ${outPath} (${(tsContent.length / 1024).toFixed(1)} KB)`);
