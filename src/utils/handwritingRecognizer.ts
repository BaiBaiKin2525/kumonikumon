import { extractDigitFeatures, Point, Stroke } from './digitFeatures';
import { DIGIT_MODEL } from './digitModelWeights';

interface BBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

function strokeBBox(strokes: Stroke[]): BBox {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const s of strokes) {
    for (const p of s) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }
  const w = Math.max(0, maxX - minX);
  const h = Math.max(0, maxY - minY);
  return {
    minX,
    maxX,
    minY,
    maxY,
    w,
    h,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

function strokePathLength(s: Stroke): number {
  let len = 0;
  for (let i = 1; i < s.length; i++) {
    len += Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y);
  }
  return len;
}

function minPointDistance(a: Stroke[], b: Stroke[]): number {
  let best = Infinity;
  for (const sa of a) {
    for (let i = 0; i < sa.length; i += Math.max(1, Math.floor(sa.length / 24))) {
      const pa = sa[i];
      for (const sb of b) {
        for (let j = 0; j < sb.length; j += Math.max(1, Math.floor(sb.length / 24))) {
          const pb = sb[j];
          const d = Math.hypot(pa.x - pb.x, pa.y - pb.y);
          if (d < best) best = d;
        }
      }
    }
  }
  return best;
}

export function predictSingleDigit(strokes: Stroke[]): { digit: string; confidence: number } {
  const x = extractDigitFeatures(strokes);
  const { inDim, hiddenDim, outDim, scale, W1, b1, W2, b2 } = DIGIT_MODEL;
  const invScale = 1 / scale;

  const hidden = new Float32Array(hiddenDim);
  for (let j = 0; j < hiddenDim; j++) {
    let sum = b1[j] * invScale;
    const base = j * inDim;
    for (let i = 0; i < inDim; i++) {
      sum += W1[base + i] * invScale * x[i];
    }
    hidden[j] = sum > 0 ? sum : 0;
  }

  const logits = new Float32Array(outDim);
  let maxL = -Infinity;
  for (let k = 0; k < outDim; k++) {
    let sum = b2[k] * invScale;
    const base = k * hiddenDim;
    for (let j = 0; j < hiddenDim; j++) {
      sum += W2[base + j] * invScale * hidden[j];
    }
    logits[k] = sum;
    if (sum > maxL) maxL = sum;
  }

  let sumExp = 0;
  let bestIdx = 0;
  let bestProb = -1;
  const probs = new Float32Array(outDim);
  for (let k = 0; k < outDim; k++) {
    probs[k] = Math.exp(logits[k] - maxL);
    sumExp += probs[k];
  }
  for (let k = 0; k < outDim; k++) {
    const p = probs[k] / sumExp;
    if (p > bestProb) {
      bestProb = p;
      bestIdx = k;
    }
  }

  return { digit: String(bestIdx), confidence: bestProb };
}

export interface RecognitionResult {
  text: string;
  confidence: number;
}

/**
 * Segments and recognizes a multi-digit number (and optional decimal point)
 * written freely in a single wide handwriting box.
 */
export function recognizeHandwrittenNumber(
  rawStrokes: Stroke[],
  options: { allowDecimal: boolean }
): RecognitionResult {
  const strokes = rawStrokes.filter((s) => s.length > 0);
  if (strokes.length === 0) {
    return { text: '', confidence: 0 };
  }

  const infos = strokes.map((s) => ({
    stroke: s,
    box: strokeBBox([s]),
    len: strokePathLength(s),
  }));

  // Compute reference digit height H_ref
  const tallHeights = infos
    .map((inf) => Math.max(inf.box.h, inf.box.w * 0.7))
    .filter((h) => h >= 12)
    .sort((a, b) => a - b);
  const hRef =
    tallHeights.length > 0
      ? tallHeights[Math.min(tallHeights.length - 1, Math.floor(tallHeights.length * 0.75))]
      : Math.max(24, ...infos.map((inf) => Math.max(inf.box.h, inf.box.w)));

  const nonDotCandidates = infos.filter(
    (inf) => !(inf.box.w < 0.32 * hRef && inf.box.h < 0.32 * hRef && inf.len < 1.0 * hRef)
  );
  const globalTop =
    nonDotCandidates.length > 0
      ? Math.min(...nonDotCandidates.map((inf) => inf.box.minY))
      : Math.min(...infos.map((inf) => inf.box.minY));

  const dotTokens: { kind: 'dot'; cx: number }[] = [];
  const digitClusters: { strokes: Stroke[]; box: BBox }[] = [];

  for (const inf of infos) {
    const isSmall = inf.box.w < 0.32 * hRef && inf.box.h < 0.32 * hRef && inf.len < 1.0 * hRef;
    if (
      options.allowDecimal &&
      nonDotCandidates.length > 0 &&
      isSmall &&
      inf.box.cy > globalTop + 0.48 * hRef
    ) {
      dotTokens.push({ kind: 'dot', cx: inf.box.cx });
      continue;
    }
    // Ignore accidental micro-taps when decimal is not allowed and other strokes exist
    if (!options.allowDecimal && nonDotCandidates.length > 0 && inf.box.w < 4 && inf.box.h < 4 && inf.len < 6) {
      continue;
    }
    digitClusters.push({ strokes: [inf.stroke], box: inf.box });
  }

  // Iteratively merge strokes belonging to the same multi-stroke digit (4, 5, 7, 8, etc.)
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < digitClusters.length && !merged; i++) {
      for (let j = i + 1; j < digitClusters.length && !merged; j++) {
        const a = digitClusters[i];
        const b = digitClusters[j];

        const combMinX = Math.min(a.box.minX, b.box.minX);
        const combMaxX = Math.max(a.box.maxX, b.box.maxX);
        const combW = combMaxX - combMinX;

        const overlapX = Math.max(0, Math.min(a.box.maxX, b.box.maxX) - Math.max(a.box.minX, b.box.minX));
        const minW = Math.max(1, Math.min(a.box.w, b.box.w));
        const overlapRatio = overlapX / minW;

        const gapY = Math.max(0, Math.max(a.box.minY, b.box.minY) - Math.min(a.box.maxY, b.box.maxY));
        const gapX = Math.max(0, Math.max(a.box.minX, b.box.minX) - Math.min(a.box.maxX, b.box.maxX));

        // Protect adjacent narrow vertical '1' digits (e.g. "11") from merging
        const aIsTallThin = a.box.w < 0.24 * hRef && a.box.h > 0.58 * hRef;
        const bIsTallThin = b.box.w < 0.24 * hRef && b.box.h > 0.58 * hRef;
        if (aIsTallThin && bIsTallThin && Math.abs(a.box.cx - b.box.cx) > 0.24 * hRef) {
          continue;
        }

        const touching =
          gapX < 0.14 * hRef &&
          gapY < 0.14 * hRef &&
          combW < 1.35 * hRef &&
          minPointDistance(a.strokes, b.strokes) < 0.11 * hRef;

        const stackedOverlap =
          overlapRatio >= 0.42 && gapY < 0.28 * hRef && combW < 1.15 * hRef;

        // Japanese 2-stroke '7' left tick near top-left of main stroke
        const aSmallTick = a.box.h < 0.45 * hRef && a.box.w < 0.35 * hRef;
        const bSmallTick = b.box.h < 0.45 * hRef && b.box.w < 0.35 * hRef;
        const tickMerge =
          (aSmallTick !== bSmallTick) &&
          combW < 1.2 * hRef &&
          minPointDistance(a.strokes, b.strokes) < 0.18 * hRef;

        if (touching || stackedOverlap || tickMerge) {
          const combinedStrokes = [...a.strokes, ...b.strokes];
          digitClusters[i] = {
            strokes: combinedStrokes,
            box: strokeBBox(combinedStrokes),
          };
          digitClusters.splice(j, 1);
          merged = true;
        }
      }
    }
  }

  type TokenItem =
    | { kind: 'dot'; cx: number }
    | { kind: 'digit'; cx: number; strokes: Stroke[] };

  const ordered: TokenItem[] = [
    ...dotTokens,
    ...digitClusters.map((c) => ({ kind: 'digit' as const, cx: c.box.cx, strokes: c.strokes })),
  ].sort((a, b) => a.cx - b.cx);

  let text = '';
  let confSum = 0;
  let digitCount = 0;
  let lastWasDot = false;

  for (const item of ordered) {
    if (item.kind === 'dot') {
      if (!lastWasDot && !text.includes('.')) {
        text += text === '' ? '0.' : '.';
        lastWasDot = true;
      }
    } else {
      const pred = predictSingleDigit(item.strokes);
      text += pred.digit;
      confSum += pred.confidence;
      digitCount += 1;
      lastWasDot = false;
    }
  }

  return {
    text,
    confidence: digitCount > 0 ? confSum / digitCount : 0,
  };
}

export type { Point, Stroke };
