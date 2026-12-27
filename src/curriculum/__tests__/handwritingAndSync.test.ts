import { describe, expect, it } from 'vitest';
import {
  applyDrillCompletion,
  createDefaultAppData,
  getStreakDays,
  getWeeklyStickerSummary,
} from '../../store/useAppStore';
import { ALL_STEPS, STAGES, generateStepProblemSet } from '../index';
import { PROBLEMS_PER_SET } from '../../types/curriculum';
import { Point, Stroke } from '../../utils/digitFeatures';
import { recognizeHandwrittenNumber } from '../../utils/handwritingRecognizer';
import {
  applyTransferCodeToProfile,
  decodeCompactUrlSnapshot,
  decodeTransferCode,
  encodeCompactUrlSnapshot,
  encodeTransferCode,
  enforceFixedProfiles,
  scoreAppData,
} from '../../utils/persistence';
import { mergeAppDataStates } from '../../utils/cloudSync';
import { getWeekKey, parseDateKey } from '../../utils/dateHelpers';

function line(x0: number, y0: number, x1: number, y1: number, n = 12): Stroke {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t };
  });
}

function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 20): Stroke {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + (a1 - a0) * (i / n);
    return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
  });
}

function shift(strokes: Stroke[], dx: number, dy: number, s = 100): Stroke[] {
  return strokes.map((st) => st.map((p: Point) => ({ x: dx + p.x * s, y: dy + p.y * s })));
}

function sampleDigit(d: number): Stroke[] {
  switch (d) {
    case 0:
      return [arc(0.5, 0.5, 0.34, 0.46, -Math.PI * 0.5, Math.PI * 1.5, 28)];
    case 1:
      return [line(0.5, 0.08, 0.48, 0.92)];
    case 2:
      return [
        [
          ...arc(0.48, 0.26, 0.28, 0.2, Math.PI * 1.05, Math.PI * 2.05, 14),
          ...line(0.76, 0.28, 0.2, 0.9, 12).slice(1),
          ...line(0.2, 0.9, 0.84, 0.9, 10).slice(1),
        ],
      ];
    case 3:
      return [
        [
          ...arc(0.48, 0.28, 0.28, 0.2, -Math.PI * 0.85, Math.PI * 0.48, 14),
          ...arc(0.5, 0.72, 0.3, 0.22, -Math.PI * 0.48, Math.PI * 0.88, 16),
        ],
      ];
    case 4:
      // Japanese 2-stroke 4
      return [
        [...line(0.48, 0.1, 0.2, 0.62, 10), ...line(0.2, 0.62, 0.85, 0.62, 10).slice(1)],
        line(0.62, 0.22, 0.62, 0.94, 12),
      ];
    case 5:
      // Japanese 2-stroke 5 (vertical+loop first, top bar second)
      return [
        [
          ...line(0.3, 0.14, 0.28, 0.45, 8),
          ...arc(0.5, 0.68, 0.3, 0.24, -Math.PI * 0.65, Math.PI * 0.85, 18),
        ],
        line(0.28, 0.14, 0.8, 0.14, 10),
      ];
    case 6:
      return [
        [
          ...line(0.62, 0.08, 0.24, 0.68, 14),
          ...arc(0.5, 0.7, 0.26, 0.22, Math.PI, -Math.PI * 1.1, 20),
        ],
      ];
    case 7:
      // Japanese 2-stroke 7 (short left tick + top-right-down)
      return [
        line(0.22, 0.12, 0.21, 0.3, 6),
        [...line(0.22, 0.14, 0.8, 0.14, 10), ...line(0.8, 0.14, 0.42, 0.92, 14).slice(1)],
      ];
    case 8:
      return [
        arc(0.5, 0.29, 0.23, 0.2, 0, Math.PI * 2, 18),
        arc(0.5, 0.71, 0.27, 0.22, 0, Math.PI * 2, 18),
      ];
    case 9:
    default:
      return [
        [
          ...arc(0.48, 0.32, 0.25, 0.2, -Math.PI * 0.15, -Math.PI * 2.15, 20),
          ...line(0.71, 0.32, 0.56, 0.94, 14),
        ],
      ];
  }
}

describe('Offline Multi-Digit Handwriting Recognizer', () => {
  it('recognizes all single digits 0-9 including Japanese 2-stroke 4, 5, 7', () => {
    for (let d = 0; d <= 9; d++) {
      const strokes = shift(sampleDigit(d), 20, 20, 100);
      const res = recognizeHandwrittenNumber(strokes, { allowDecimal: false });
      expect(res.text).toBe(String(d));
      expect(res.confidence).toBeGreaterThan(0.6);
    }
  });

  it('segments and recognizes multi-digit numbers and decimals in one wide box', () => {
    // "15"
    const s15 = [...shift(sampleDigit(1), 10, 20, 90), ...shift(sampleDigit(5), 115, 20, 90)];
    expect(recognizeHandwrittenNumber(s15, { allowDecimal: false }).text).toBe('15');

    // "248"
    const s248 = [
      ...shift(sampleDigit(2), 10, 20, 85),
      ...shift(sampleDigit(4), 115, 20, 85),
      ...shift(sampleDigit(8), 220, 20, 85),
    ];
    expect(recognizeHandwrittenNumber(s248, { allowDecimal: false }).text).toBe('248');

    // "3.25"
    const dotStroke: Stroke = [
      { x: 112, y: 94 },
      { x: 116, y: 96 },
      { x: 114, y: 99 },
    ];
    const s325 = [
      ...shift(sampleDigit(3), 10, 20, 85),
      dotStroke,
      ...shift(sampleDigit(2), 130, 20, 85),
      ...shift(sampleDigit(5), 235, 20, 85),
    ];
    expect(recognizeHandwrittenNumber(s325, { allowDecimal: true }).text).toBe('3.25');
  });
});

describe('Kindle Fire Persistence: 20-Digit Transfer Code & Compact URL Snapshot', () => {
  it('round-trips a 20-digit transfer code accurately and rejects corrupted codes', () => {
    let data = createDefaultAppData();
    const pid = data.activeProfileId;

    const makeAttempts = (stepId: string) =>
      generateStepProblemSet(stepId, PROBLEMS_PER_SET).map((problem) => ({
        problem,
        userFirstAnswer: 'ok',
        isCorrectFirstTry: true,
        isUnreducedFraction: false,
        elapsedMs: 1800,
        usedScratchpad: false,
      }));

    // Monday 2026-12-07: 4 sets -> 4 stickers
    for (let i = 0; i < 4; i++) {
      data = applyDrillCompletion(data, pid, {
        mode: 'standard',
        stepId: 'C-1',
        elapsedSec: 45,
        attempts: makeAttempts('C-1'),
        dateKey: '2026-12-07',
      }).nextData;
    }
    // Tuesday 2026-12-08: 2 sets -> 2 stickers
    for (let i = 0; i < 2; i++) {
      data = applyDrillCompletion(data, pid, {
        mode: 'standard',
        stepId: 'C-2',
        elapsedSec: 55,
        attempts: makeAttempts('C-2'),
        dateKey: '2026-12-08',
      }).nextData;
    }

    const original = data.profiles.find((p) => p.id === pid)!;
    const streak = getStreakDays(original, '2026-12-08');
    const code = encodeTransferCode(original, '2026-12-08', streak);
    expect(code.replace(/-/g, '')).toHaveLength(20);

    const decoded = decodeTransferCode(code);
    expect(decoded).not.toBeNull();
    expect(decoded!.stepId).toBe(original.currentStepId);
    expect(decoded!.points).toBe(original.points);
    expect(decoded!.todaySets).toBe(2);
    expect(decoded!.priorWeekStickers).toBe(4);
    expect(decoded!.streakDays).toBe(2);

    // Restoring into a fresh wiped profile recovers weekly sticker sum = 6
    const fresh = createDefaultAppData().profiles[0];
    const restored = applyTransferCodeToProfile(fresh, decoded!, data.settings);
    const weekKey = getWeekKey(parseDateKey('2026-12-08'));
    const weekly = getWeeklyStickerSummary(restored, weekKey);
    expect(weekly.totalStickers).toBe(6);
    expect(restored.points).toBe(original.points);
    expect(restored.currentStepId).toBe(original.currentStepId);

    // Corrupting 1 digit must fail CRC6 check
    const raw = code.replace(/-/g, '');
    const badDigit = raw[5] === '9' ? '0' : String(Number(raw[5]) + 1);
    const corrupted = raw.slice(0, 5) + badDigit + raw.slice(6);
    expect(decodeTransferCode(corrupted)).toBeNull();
  });

  it('round-trips compact URL snapshot and ranks non-empty state above fresh default', () => {
    let data = createDefaultAppData();
    const pid = data.activeProfileId;
    const attempts = generateStepProblemSet('C-1', PROBLEMS_PER_SET).map((problem) => ({
      problem,
      userFirstAnswer: 'ok',
      isCorrectFirstTry: true,
      isUnreducedFraction: false,
      elapsedMs: 1800,
      usedScratchpad: false,
    }));
    data = applyDrillCompletion(data, pid, {
      mode: 'standard',
      stepId: 'C-1',
      elapsedSec: 45,
      attempts,
      dateKey: '2026-12-08',
    }).nextData;

    const encoded = encodeCompactUrlSnapshot(data);
    const decoded = decodeCompactUrlSnapshot(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded!.profiles[0].points).toBe(data.profiles[0].points);
    expect(scoreAppData(decoded)).toBeGreaterThan(scoreAppData(createDefaultAppData()));
  });

  it('enforces fixed profiles (光希/将生/環) and supports 1歳 transfer code + conflict-free cloud merge', () => {
    const base = createDefaultAppData();
    expect(base.profiles.map((p) => `${p.name}(${p.gradeLabel})`)).toEqual([
      '光希(小2)',
      '将生(年長)',
      '環(1歳)',
    ]);

    // Legacy profile migration preserves points while fixing names & grades
    const legacyProfiles = base.profiles.map((p, idx) => ({
      ...p,
      name: `こども ${idx + 1}`,
      gradeLabel: idx === 0 ? '小3' : idx === 1 ? '小1' : '小5',
      points: idx === 0 ? 120 : 0,
    }));
    const migrated = enforceFixedProfiles(legacyProfiles);
    expect(migrated.map((p) => `${p.name}(${p.gradeLabel})`)).toEqual([
      '光希(小2)',
      '将生(年長)',
      '環(1歳)',
    ]);
    expect(migrated[0].points).toBe(120);

    // Transfer code round-trip for 環 (1歳)
    const tamaki = base.profiles[2];
    const tamakiCode = encodeTransferCode({ ...tamaki, points: 55 }, '2026-12-21', 3);
    const tamakiDecoded = decodeTransferCode(tamakiCode);
    expect(tamakiDecoded).not.toBeNull();
    expect(tamakiDecoded!.gradeLabel).toBe('1歳');
    expect(tamakiDecoded!.points).toBe(55);

    // Concurrent tablet merge: Tablet A completes drill for 光希, Tablet B completes drill for 将生
    const makeAttempts = (stepId: string) =>
      generateStepProblemSet(stepId, PROBLEMS_PER_SET).map((problem) => ({
        problem,
        userFirstAnswer: 'ok',
        isCorrectFirstTry: true,
        isUnreducedFraction: false,
        elapsedMs: 1800,
        usedScratchpad: false,
      }));

    const tabletA = applyDrillCompletion(base, 'child-1', {
      mode: 'standard',
      stepId: 'B-1',
      elapsedSec: 50,
      attempts: makeAttempts('B-1'),
      dateKey: '2026-12-21',
    }).nextData;

    const tabletB = applyDrillCompletion(base, 'child-2', {
      mode: 'standard',
      stepId: 'A-1',
      elapsedSec: 40,
      attempts: makeAttempts('A-1'),
      dateKey: '2026-12-21',
    }).nextData;

    const merged = mergeAppDataStates(tabletA, tabletB);
    const koki = merged.profiles.find((p) => p.id === 'child-1')!;
    const masaki = merged.profiles.find((p) => p.id === 'child-2')!;
    expect(koki.points).toBeGreaterThan(0);
    expect(koki.dailyHistory['2026-12-21']?.stickersEarned).toBe(1);
    expect(masaki.points).toBeGreaterThan(0);
    expect(masaki.dailyHistory['2026-12-21']?.stickersEarned).toBe(1);
  });

  it('round-trips v2 20-digit transfer code for step index > 63 (J-5)', () => {
    const base = createDefaultAppData();
    const j5Idx = ALL_STEPS.findIndex((s) => s.id === 'J-5');
    expect(j5Idx).toBeGreaterThan(63);

    const profile = { ...base.profiles[0], currentStepId: 'J-5', points: 420 };
    const code = encodeTransferCode(profile, '2026-12-27', 5);
    expect(code.replace(/-/g, '')).toHaveLength(20);

    const decoded = decodeTransferCode(code);
    expect(decoded).not.toBeNull();
    expect(decoded!.stepId).toBe('J-5');
    expect(decoded!.points).toBe(420);
    expect(decoded!.streakDays).toBe(5);
  });

  it('provides 20 progressive Stage G fraction steps with visual bars and 通分 hints', () => {
    const stageG = STAGES.find((s) => s.id === 'G');
    expect(stageG).toBeDefined();
    expect(stageG!.steps).toHaveLength(20);
    expect(stageG!.steps[0].id).toBe('G-1');
    expect(stageG!.steps[19].id).toBe('G-20');

    // G-1: visual fraction bar tokens
    const g1 = generateStepProblemSet('G-1', PROBLEMS_PER_SET);
    expect(g1).toHaveLength(PROBLEMS_PER_SET);
    expect(g1.every((p) => p.tokens.some((t) => t.kind === 'fracBar'))).toBe(true);

    // G-6 (等しい分数 □) & G-11 (通分の分母さがし): integer answers
    for (const stepId of ['G-6', 'G-11']) {
      const set = generateStepProblemSet(stepId, PROBLEMS_PER_SET);
      expect(set).toHaveLength(PROBLEMS_PER_SET);
      expect(set.every((p) => p.answer.type === 'integer')).toBe(true);
    }

    // G-12..G-17 (通分たし算・ひき算): concrete hints present on every problem
    for (const stepId of ['G-12', 'G-13', 'G-14', 'G-15', 'G-16', 'G-17']) {
      const set = generateStepProblemSet(stepId, PROBLEMS_PER_SET);
      expect(set).toHaveLength(PROBLEMS_PER_SET);
      expect(set.every((p) => Boolean(p.hint && p.hint.length > 0))).toBe(true);
    }
  });
});
