export interface Point {
  x: number;
  y: number;
}

export type Stroke = Point[];

export const DIGIT_FEATURE_DIM = 140;

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function resampleStroke(stroke: Stroke, step: number): Point[] {
  if (stroke.length === 0) return [];
  if (stroke.length === 1) return [{ ...stroke[0] }];
  const out: Point[] = [{ ...stroke[0] }];
  let accum = 0;
  let prev = stroke[0];
  for (let i = 1; i < stroke.length; i++) {
    let curr = stroke[i];
    let d = dist(prev, curr);
    while (accum + d >= step && d > 1e-6) {
      const t = (step - accum) / d;
      const nx = prev.x + t * (curr.x - prev.x);
      const ny = prev.y + t * (curr.y - prev.y);
      const np = { x: nx, y: ny };
      out.push(np);
      prev = np;
      d = dist(prev, curr);
      accum = 0;
    }
    accum += d;
    prev = curr;
  }
  const last = stroke[stroke.length - 1];
  if (dist(out[out.length - 1], last) > step * 0.25) {
    out.push({ ...last });
  }
  return out;
}

function segmentsIntersect(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const cross = (o: Point, a: Point, b: Point) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const d1 = cross(b1, b2, a1);
  const d2 = cross(b1, b2, a2);
  const d3 = cross(a1, a2, b1);
  const d4 = cross(a1, a2, b2);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/**
 * Extracts 140 stroke-order and stroke-direction invariant features from a single digit cluster:
 * - 64: 8x8 soft Gaussian/bilinear ink density raster
 * - 64: 4x4 spatial grid x 4 unsigned orientation bins (0, 45, 90, 135 deg)
 * - 12: aspect ratio, stroke count, path length ratio, band ink/orientation energies, crossing score
 */
export function extractDigitFeatures(strokes: Stroke[]): Float32Array {
  const feats = new Float32Array(DIGIT_FEATURE_DIM);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let totalPts = 0;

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

  const normStrokes: Stroke[] = strokes
    .filter((s) => s.length > 0)
    .map((s) => {
      const mapped = s.map((p) => ({
        x: 0.5 + (p.x - cx) * scale,
        y: 0.5 + (p.y - cy) * scale,
      }));
      return resampleStroke(mapped, 0.035);
    });

  // 1) 8x8 soft density raster (indices 0..63)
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
    for (let i = 0; i < 64; i++) {
      feats[i] = Math.min(1, feats[i] / maxCell);
    }
  }

  // 2) 4x4 x 4 unsigned orientation histogram (indices 64..127)
  // Plus directional band energies for structural features
  const angles = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4];
  let totalLen = 0;
  let topInk = 0;
  let midInk = 0;
  let botInk = 0;
  let topHoriz = 0;
  let midHoriz = 0;
  let botHoriz = 0;
  let leftVert = 0;
  let rightVert = 0;

  const allSegs: { a: Point; b: Point; sIdx: number; pIdx: number }[] = [];

  for (let sIdx = 0; sIdx < normStrokes.length; sIdx++) {
    const s = normStrokes[sIdx];
    for (let i = 0; i < s.length - 1; i++) {
      const a = s[i];
      const b = s[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-5) continue;
      totalLen += len;
      allSegs.push({ a, b, sIdx, pIdx: i });

      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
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

      // Relative to bounding box vertical extent in normalized space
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
  for (let i = 64; i < 128; i++) {
    feats[i] = Math.min(1, (feats[i] / lenNorm) * 4);
  }

  // Self-intersection / cross-stroke count
  let crossings = 0;
  for (let i = 0; i < allSegs.length; i++) {
    for (let j = i + 1; j < allSegs.length; j++) {
      const s1 = allSegs[i];
      const s2 = allSegs[j];
      if (s1.sIdx === s2.sIdx && Math.abs(s1.pIdx - s2.pIdx) <= 3) continue;
      if (segmentsIntersect(s1.a, s1.b, s2.a, s2.b)) {
        crossings += 1;
        if (crossings >= 6) break;
      }
    }
    if (crossings >= 6) break;
  }

  // 3) 12 Structural features (indices 128..139)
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
