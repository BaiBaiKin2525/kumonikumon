import { describe, expect, it } from 'vitest';
import {
  ALL_STEPS,
  generateStepProblemSet,
  generateWeaknessProblemSet,
  getStepById,
} from '../index';
import { buildAIDiagnosticPayload, masteryAssessor } from '../../services/masteryAssessor';
import {
  applyDrillCompletion,
  createDefaultAppData,
  getWeeklyStickerSummary,
} from '../../store/useAppStore';
import { PROBLEMS_PER_SET } from '../../types/curriculum';
import { getWeekDateKeys, getWeekKey } from '../../utils/dateHelpers';
import { evaluateUserInput, gcd } from '../../utils/mathHelpers';

describe('10-Stage Curriculum Auto-Generators', () => {
  it('generates 20 valid, verifiable problems for every single step (A-1 through J-5)', () => {
    expect(ALL_STEPS.length).toBeGreaterThanOrEqual(50);

    for (const step of ALL_STEPS) {
      for (let run = 0; run < 2; run++) {
        const problems = generateStepProblemSet(step.id, PROBLEMS_PER_SET);
        expect(problems).toHaveLength(20);

        for (const p of problems) {
          expect(p.stepId).toBe(step.id);
          expect(p.tokens.length).toBeGreaterThan(0);
          expect(p.promptText.length).toBeGreaterThan(0);

          if (p.answer.type === 'integer') {
            expect(Number.isInteger(p.answer.value)).toBe(true);
            expect(p.answer.value).toBeGreaterThanOrEqual(0);
            const ev = evaluateUserInput(
              'integer',
              { primary: String(p.answer.value), secondary: '' },
              p.answer
            );
            expect(ev.status).toBe('correct');
          } else if (p.answer.type === 'decimal') {
            expect(Number.isFinite(Number(p.answer.value))).toBe(true);
            expect(Number(p.answer.value)).toBeGreaterThanOrEqual(0);
            const ev = evaluateUserInput(
              'decimal',
              { primary: p.answer.value, secondary: '' },
              p.answer
            );
            expect(ev.status).toBe('correct');
          } else if (p.answer.type === 'division_rem') {
            expect(p.answer.quotient).toBeGreaterThanOrEqual(1);
            expect(p.answer.remainder).toBeGreaterThanOrEqual(1);
            const ev = evaluateUserInput(
              'division_rem',
              {
                primary: String(p.answer.quotient),
                secondary: String(p.answer.remainder),
              },
              p.answer
            );
            expect(ev.status).toBe('correct');
          } else if (p.answer.type === 'fraction') {
            expect(p.answer.num).toBeGreaterThan(0);
            expect(p.answer.den).toBeGreaterThan(1);
            expect(gcd(p.answer.num, p.answer.den)).toBe(1);

            const ok = evaluateUserInput(
              'fraction',
              { primary: String(p.answer.num), secondary: String(p.answer.den) },
              p.answer
            );
            expect(ok.status).toBe('correct');

            const unreduced = evaluateUserInput(
              'fraction',
              { primary: String(p.answer.num * 2), secondary: String(p.answer.den * 2) },
              p.answer
            );
            expect(unreduced.status).toBe('unreduced');
          }
        }
      }
    }
  });
});

describe('Daily 5-Drill Sticker System, Weekly Counter, Level-Up & AI Telemetry', () => {
  function buildAttempts(stepId: string, wrongCount: number, elapsedMsPerQ = 2000) {
    const problems = generateStepProblemSet(stepId, PROBLEMS_PER_SET);
    return problems.map((problem, idx) => {
      const isCorrectFirstTry = idx >= wrongCount;
      return {
        problem,
        userFirstAnswer: isCorrectFirstTry ? 'ok' : '99999',
        isCorrectFirstTry,
        isUnreducedFraction: false,
        elapsedMs: elapsedMsPerQ,
        usedScratchpad: false,
      };
    });
  }

  it('awards 5 stickers for 5 daily drills and sums weekly stickers across Mon-Sun', () => {
    let data = createDefaultAppData();
    const profileId = data.activeProfileId;
    const weekKey = getWeekKey(new Date(2026, 11, 9)); // Wed Dec 9, 2026 -> Mon Dec 7
    const weekDays = getWeekDateKeys(weekKey);

    // Day 0 (Mon): 5 sets -> 5 stickers
    for (let i = 0; i < 5; i++) {
      const { nextData, result } = applyDrillCompletion(data, profileId, {
        mode: 'standard',
        stepId: 'C-1',
        elapsedSec: 50,
        attempts: buildAttempts('C-1', 0),
        dateKey: weekDays[0],
      });
      data = nextData;
      expect(result.todayStickersTotal).toBe(i + 1);
    }

    // Day 0 (Mon) 6th set -> capped at 5 stickers/day
    const sixth = applyDrillCompletion(data, profileId, {
      mode: 'standard',
      stepId: 'C-2',
      elapsedSec: 55,
      attempts: buildAttempts('C-2', 0),
      dateKey: weekDays[0],
    });
    data = sixth.nextData;
    expect(sixth.result.todayStickersTotal).toBe(5);

    // Day 2 (Wed): 3 sets -> 3 stickers
    for (let i = 0; i < 3; i++) {
      const res = applyDrillCompletion(data, profileId, {
        mode: 'standard',
        stepId: 'C-2',
        elapsedSec: 55,
        attempts: buildAttempts('C-2', 0),
        dateKey: weekDays[2],
      });
      data = res.nextData;
    }

    const active = data.profiles.find((p) => p.id === profileId)!;
    const summary = getWeeklyStickerSummary(active, weekKey);
    expect(summary.totalStickers).toBe(8);
    expect(summary.totalSets).toBe(9);
  });

  it('supports all_5_required sticker rule cleanly', () => {
    let data = createDefaultAppData();
    data.settings.stickerRule = 'all_5_required';
    const profileId = data.activeProfileId;
    const dateKey = '2026-12-09';

    for (let i = 1; i <= 4; i++) {
      const res = applyDrillCompletion(data, profileId, {
        mode: 'standard',
        stepId: 'C-1',
        elapsedSec: 50,
        attempts: buildAttempts('C-1', 0),
        dateKey,
      });
      data = res.nextData;
      expect(res.result.todayStickersTotal).toBe(0);
    }

    const fifth = applyDrillCompletion(data, profileId, {
      mode: 'standard',
      stepId: 'C-1',
      elapsedSec: 50,
      attempts: buildAttempts('C-1', 0),
      dateKey,
    });
    expect(fifth.result.todayStickersTotal).toBe(5);
  });

  it('advances step after 3 qualified clears and tracks weaknesses + AI payload', () => {
    let data = createDefaultAppData();
    const profileId = data.activeProfileId; // 光希 (小2) starts at B-1
    const step = getStepById('B-1');

    // 1st attempt with 5 mistakes -> registers into weakPool and does not level up
    const missRun = applyDrillCompletion(data, profileId, {
      mode: 'standard',
      stepId: 'B-1',
      elapsedSec: 50,
      attempts: buildAttempts('B-1', 5),
    });
    data = missRun.nextData;
    expect(missRun.result.isQualifiedClear).toBe(false);
    expect(missRun.result.leveledUpTo).toBeUndefined();

    let prof = data.profiles.find((p) => p.id === profileId)!;
    expect(Object.keys(prof.weakPool).length).toBeGreaterThan(0);

    const weakGen = generateWeaknessProblemSet(prof, 20);
    expect(weakGen.problems).toHaveLength(20);
    expect(weakGen.targetStepIds).toContain('B-1');

    const report = masteryAssessor.evaluateProfile(prof);
    expect(report.weakSteps.some((w) => w.stepId === 'B-1')).toBe(true);

    const aiPayload = buildAIDiagnosticPayload(prof);
    expect(aiPayload.recentErrorSamples).toHaveLength(5);

    // 3 qualified clears -> auto level up from B-1 to B-2
    for (let i = 0; i < step.requiredClears; i++) {
      const res = applyDrillCompletion(data, profileId, {
        mode: 'standard',
        stepId: 'B-1',
        elapsedSec: step.targetTimeSec - 5,
        attempts: buildAttempts('B-1', 0),
      });
      data = res.nextData;
      if (i < step.requiredClears - 1) {
        expect(res.result.leveledUpTo).toBeUndefined();
      } else {
        expect(res.result.leveledUpFrom).toBe('B-1');
        expect(res.result.leveledUpTo).toBe('B-2');
      }
    }

    prof = data.profiles.find((p) => p.id === profileId)!;
    expect(prof.currentStepId).toBe('B-2');
  });
});
