import { ALL_STEPS, SKILL_TAG_LABELS, STAGES, getStepById } from '../curriculum';
import { PROBLEMS_PER_SET, StageId } from '../types/curriculum';
import { ChildProfile, QuestionAttemptLog } from '../types/storage';

export type StepMasteryStatus = 'unattempted' | 'mastered' | 'practicing' | 'weak';

export interface StepAssessment {
  stepId: string;
  stageId: StageId;
  title: string;
  status: StepMasteryStatus;
  accuracyPercent: number;
  avgTimeSec: number;
  targetTimeSec: number;
  speedRatio: number; // avgTimeSec / targetTimeSec (lower is faster)
  totalSets: number;
  qualifiedClears: number;
  requiredClears: number;
  activeWeakItems: number;
  reason: string;
}

export interface SkillWeaknessSummary {
  skillTag: string;
  label: string;
  attempts: number;
  accuracyPercent: number;
  avgMs: number;
  targetMs: number;
  weakScore: number;
  relatedStepIds: string[];
}

export interface StageMasterySummary {
  stageId: StageId;
  name: string;
  totalSteps: number;
  masteredSteps: number;
  practicingSteps: number;
  weakSteps: number;
}

export interface MasteryReport {
  assessorKind: 'rule_based' | 'ai_v1';
  overallMasteryPercent: number;
  stepAssessments: Record<string, StepAssessment>;
  stageSummaries: StageMasterySummary[];
  weakSteps: StepAssessment[];
  weakSkills: SkillWeaknessSummary[];
  recommendedNextAction: string;
}

/**
 * Future-proof diagnostic payload designed for AI/LLM proficiency evaluation.
 * Contains aggregated step metrics, skill accuracy, and recent wrong-answer patterns.
 */
export interface AIDiagnosticPayload {
  schemaVersion: '1.0';
  profileSummary: {
    gradeLabel: string;
    currentStepId: string;
    totalSetsAllTime: number;
  };
  stepStats: {
    stepId: string;
    title: string;
    sets: number;
    qualifiedClears: number;
    accuracyPercent: number;
    avgTimeSec: number;
    targetTimeSec: number;
  }[];
  recentErrorSamples: {
    stepId: string;
    promptText: string;
    expected: string;
    userAnswer: string;
    isUnreducedFraction: boolean;
    elapsedMs: number;
    usedScratchpad: boolean;
  }[];
  activeWeakItems: {
    stepId: string;
    samplePrompt: string;
    missCount: number;
    slowCount: number;
  }[];
}

export interface MasteryAssessor {
  evaluateProfile(profile: ChildProfile): MasteryReport;
}

export interface AsyncAIMasteryAssessor {
  evaluateProfileAsync(payload: AIDiagnosticPayload): Promise<MasteryReport>;
}

export function buildAIDiagnosticPayload(profile: ChildProfile): AIDiagnosticPayload {
  const stepStats = Object.values(profile.stepProgress).map((p) => {
    const step = getStepById(p.stepId);
    const acc = p.totalQuestions > 0 ? Math.round((p.totalFirstTryCorrect / p.totalQuestions) * 100) : 0;
    const avgSec = p.totalSets > 0 ? Math.round(p.totalElapsedSec / p.totalSets) : 0;
    return {
      stepId: p.stepId,
      title: step.title,
      sets: p.totalSets,
      qualifiedClears: p.qualifiedClears,
      accuracyPercent: acc,
      avgTimeSec: avgSec,
      targetTimeSec: step.targetTimeSec,
    };
  });

  const recentErrorSamples = profile.recentAttemptLogs
    .filter((l: QuestionAttemptLog) => !l.isCorrectFirstTry || l.isUnreducedFraction)
    .slice(-40)
    .map((l) => ({
      stepId: l.stepId,
      promptText: l.promptText,
      expected: l.expectedFormatted,
      userAnswer: l.userFirstAnswer,
      isUnreducedFraction: l.isUnreducedFraction,
      elapsedMs: l.elapsedMs,
      usedScratchpad: l.usedScratchpad,
    }));

  const activeWeakItems = Object.values(profile.weakPool)
    .sort((a, b) => b.missCount * 2 + b.slowCount - (a.missCount * 2 + a.slowCount))
    .slice(0, 25)
    .map((w) => ({
      stepId: w.stepId,
      samplePrompt: w.samplePrompt,
      missCount: w.missCount,
      slowCount: w.slowCount,
    }));

  const totalSetsAllTime = Object.values(profile.stepProgress).reduce((s, p) => s + p.totalSets, 0);

  return {
    schemaVersion: '1.0',
    profileSummary: {
      gradeLabel: profile.gradeLabel,
      currentStepId: profile.currentStepId,
      totalSetsAllTime,
    },
    stepStats,
    recentErrorSamples,
    activeWeakItems,
  };
}

export class RuleBasedMasteryAssessor implements MasteryAssessor {
  evaluateProfile(profile: ChildProfile): MasteryReport {
    const stepAssessments: Record<string, StepAssessment> = {};
    const weakCountByStep = new Map<string, number>();

    for (const item of Object.values(profile.weakPool)) {
      weakCountByStep.set(item.stepId, (weakCountByStep.get(item.stepId) ?? 0) + 1);
    }

    for (const step of ALL_STEPS) {
      const prog = profile.stepProgress[step.id];
      const activeWeakItems = weakCountByStep.get(step.id) ?? 0;

      if (!prog || prog.totalSets === 0) {
        stepAssessments[step.id] = {
          stepId: step.id,
          stageId: step.stageId,
          title: step.title,
          status: 'unattempted',
          accuracyPercent: 0,
          avgTimeSec: 0,
          targetTimeSec: step.targetTimeSec,
          speedRatio: 0,
          totalSets: 0,
          qualifiedClears: 0,
          requiredClears: step.requiredClears,
          activeWeakItems,
          reason: 'まだ取り組んでいません',
        };
        continue;
      }

      const acc = prog.totalQuestions > 0 ? (prog.totalFirstTryCorrect / prog.totalQuestions) * 100 : 0;
      const accuracyPercent = Math.round(acc);
      const avgTimeSec = Math.round(prog.totalElapsedSec / prog.totalSets);
      const speedRatio = Number((avgTimeSec / step.targetTimeSec).toFixed(2));

      let status: StepMasteryStatus = 'practicing';
      let reason = `進級まであと ${Math.max(0, step.requiredClears - prog.qualifiedClears)} 回`;

      const isMastered =
        prog.qualifiedClears >= step.requiredClears && accuracyPercent >= 88 && speedRatio <= 1.15;

      const isWeak =
        accuracyPercent < 85 ||
        speedRatio > 1.3 ||
        activeWeakItems >= 3 ||
        (prog.totalSets >= 2 && prog.qualifiedClears === 0 && accuracyPercent < 90);

      if (isMastered) {
        status = 'mastered';
        reason = '目標タイム＆正答率をクリアして定着しています';
      } else if (isWeak) {
        status = 'weak';
        if (accuracyPercent < 85) {
          reason = `正答率が ${accuracyPercent}% と低め（90%以上をめざそう）`;
        } else if (speedRatio > 1.3) {
          reason = `計算に時間がかかっています（平均 ${avgTimeSec}秒 / 目標 ${step.targetTimeSec}秒）`;
        } else {
          reason = `ミス・お直しの問題が ${activeWeakItems} 件たまっています`;
        }
      }

      stepAssessments[step.id] = {
        stepId: step.id,
        stageId: step.stageId,
        title: step.title,
        status,
        accuracyPercent,
        avgTimeSec,
        targetTimeSec: step.targetTimeSec,
        speedRatio,
        totalSets: prog.totalSets,
        qualifiedClears: prog.qualifiedClears,
        requiredClears: step.requiredClears,
        activeWeakItems,
        reason,
      };
    }

    const stageSummaries: StageMasterySummary[] = STAGES.map((stage) => {
      let masteredSteps = 0;
      let practicingSteps = 0;
      let weakSteps = 0;
      for (const s of stage.steps) {
        const st = stepAssessments[s.id]?.status;
        if (st === 'mastered') masteredSteps += 1;
        else if (st === 'practicing') practicingSteps += 1;
        else if (st === 'weak') weakSteps += 1;
      }
      return {
        stageId: stage.id,
        name: stage.name,
        totalSteps: stage.steps.length,
        masteredSteps,
        practicingSteps,
        weakSteps,
      };
    });

    const weakSteps = Object.values(stepAssessments)
      .filter((a) => a.status === 'weak' || (a.status === 'practicing' && a.activeWeakItems > 0))
      .sort((a, b) => {
        const scoreA = (a.status === 'weak' ? 100 : 0) + (100 - a.accuracyPercent) + a.activeWeakItems * 5;
        const scoreB = (b.status === 'weak' ? 100 : 0) + (100 - b.accuracyPercent) + b.activeWeakItems * 5;
        return scoreB - scoreA;
      });

    // Skill-level aggregation from recentAttemptLogs
    const skillBuckets = new Map<
      string,
      {
        attempts: number;
        correct: number;
        totalMs: number;
        totalTargetMs: number;
        stepIds: Set<string>;
      }
    >();

    for (const log of profile.recentAttemptLogs) {
      for (const tag of log.skillTags) {
        const b = skillBuckets.get(tag) ?? {
          attempts: 0,
          correct: 0,
          totalMs: 0,
          totalTargetMs: 0,
          stepIds: new Set<string>(),
        };
        b.attempts += 1;
        if (log.isCorrectFirstTry) b.correct += 1;
        b.totalMs += log.elapsedMs;
        b.totalTargetMs += log.targetPerQuestionMs || 5000;
        b.stepIds.add(log.stepId);
        skillBuckets.set(tag, b);
      }
    }

    const weakSkills: SkillWeaknessSummary[] = [...skillBuckets.entries()]
      .filter(([, b]) => b.attempts >= 3)
      .map(([skillTag, b]) => {
        const accuracyPercent = Math.round((b.correct / b.attempts) * 100);
        const avgMs = Math.round(b.totalMs / b.attempts);
        const targetMs = Math.round(b.totalTargetMs / b.attempts);
        const speedPenalty = Math.max(0, avgMs / Math.max(1000, targetMs) - 1) * 25;
        const weakScore = (100 - accuracyPercent) * 1.4 + speedPenalty;
        return {
          skillTag,
          label: SKILL_TAG_LABELS[skillTag] ?? skillTag,
          attempts: b.attempts,
          accuracyPercent,
          avgMs,
          targetMs,
          weakScore,
          relatedStepIds: [...b.stepIds],
        };
      })
      .filter((s) => s.accuracyPercent < 95 || s.avgMs > s.targetMs * 1.1)
      .sort((a, b) => b.weakScore - a.weakScore)
      .slice(0, 8);

    const masteredTotal = Object.values(stepAssessments).filter((a) => a.status === 'mastered').length;
    const overallMasteryPercent = Math.round((masteredTotal / ALL_STEPS.length) * 100);

    const currentStep = getStepById(profile.currentStepId);
    const recommendedNextAction =
      weakSteps.length > 0
        ? `「${weakSteps[0].title}」の反復、または「苦手克服プリント（${PROBLEMS_PER_SET}問）」がおすすめです。`
        : `まずは「${currentStep.title}」を目標タイム（${currentStep.targetTimeSec}秒）以内で3回クリアしよう！`;

    return {
      assessorKind: 'rule_based',
      overallMasteryPercent,
      stepAssessments,
      stageSummaries,
      weakSteps,
      weakSkills,
      recommendedNextAction,
    };
  }
}

export const masteryAssessor = new RuleBasedMasteryAssessor();

/**
 * Placeholder adapter for future AI-driven proficiency evaluation.
 * When connecting a Gemini API endpoint or edge function later, implement `evaluateProfileAsync`
 * using `buildAIDiagnosticPayload(profile)` without changing any storage schemas.
 */
export const aiMasteryAssessorStub: AsyncAIMasteryAssessor = {
  async evaluateProfileAsync(payload: AIDiagnosticPayload): Promise<MasteryReport> {
    throw new Error(
      `AI習熟度判定は今後実装予定です（準備済みログ: ステップ数=${payload.stepStats.length}, 誤答サンプル=${payload.recentErrorSamples.length}件）`
    );
  },
};
