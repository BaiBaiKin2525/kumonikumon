import { PROBLEMS_PER_SET, Problem, StageDef, StageId, StepDef } from '../types/curriculum';
import { ChildProfile } from '../types/storage';
import { STAGES_A_TO_E } from './stages/stageA_E';
import { STAGES_F_TO_J } from './stages/stageF_J';
import { shuffle } from '../utils/mathHelpers';

export const STAGES: StageDef[] = [...STAGES_A_TO_E, ...STAGES_F_TO_J];

export const ALL_STEPS: StepDef[] = STAGES.flatMap((stage) => stage.steps);

const STEP_MAP = new Map<string, StepDef>(ALL_STEPS.map((s) => [s.id, s]));
const STAGE_MAP = new Map<StageId, StageDef>(STAGES.map((s) => [s.id, s]));

export function getStepById(stepId: string): StepDef {
  return STEP_MAP.get(stepId) ?? ALL_STEPS[0];
}

export function getStageById(stageId: StageId): StageDef {
  return STAGE_MAP.get(stageId) ?? STAGES[0];
}

export function getNextStepId(stepId: string): string | null {
  const idx = ALL_STEPS.findIndex((s) => s.id === stepId);
  if (idx === -1 || idx + 1 >= ALL_STEPS.length) return null;
  return ALL_STEPS[idx + 1].id;
}

export const SKILL_TAG_LABELS: Record<string, string> = {
  add_small: '1けたのたし算（＋1〜3）',
  add_within_10: '10までのたし算',
  add_carry_1d: 'くり上がりのあるたし算',
  sub_within_10: '10までのひき算',
  sub_borrow_1d: 'くり下がりのあるひき算',
  add_tens: '何十のたし算',
  sub_tens: '何十のひき算',
  add_2d_1d: '2けた＋1けた',
  sub_2d_1d: '2けた−1けた',
  add_2d_2d: '2けた＋2けた',
  sub_2d_2d: '2けた−2けた',
  add_3d: '3けたのたし算',
  sub_3d: '3けたのひき算',
  kuku_low: '九九（2〜5のだん）',
  kuku_high: '九九（6〜9のだん）',
  kuku_all: '九九（全だん）',
  mul_tens: '何十・何百のかけ算',
  mul_2d_1d: '2けた×1けた',
  mul_3d_1d: '3けた×1けた',
  mul_2d_2d: '2けた×2けた',
  div_basic: '九九の逆のわり算',
  div_remainder: 'あまりのあるわり算',
  div_2d_1d: '2けた÷1けた',
  div_2d_1d_rem: '2けた÷1けた（あまりあり）',
  div_3d_1d: '3けた÷1けた',
  div_by_2d: '2けたでわるわり算',
  order_mul_div: '×・÷優先のじゅんじょ',
  order_parens: 'かっこ（ ）のある計算',
  order_multi_term: '3〜4項の四則混合',
  dec_add_1: '小数のたし算（第1位）',
  dec_sub_1: '小数のひき算（第1位）',
  dec_add_2: '小数のたし算（桁ちがい）',
  dec_sub_2: '小数のひき算（桁ちがい）',
  dec_mul_int: '小数×整数',
  dec_mul_dec: '小数×小数',
  dec_div_int: '小数÷整数',
  dec_div_dec: '小数÷小数',
  frac_meaning: '分数のきほん（図と分数）',
  frac_same_add_basic: '同分母のたし算（約分なし）',
  frac_same_add_imp: '同分母のたし算（仮分数）',
  frac_same_sub_basic: '同分母のひき算（約分なし）',
  frac_one_minus: '1−分数の計算',
  frac_equiv_prep: '等しい分数（通分の準備）',
  frac_reduce_easy: '基本の約分（2・3・5）',
  frac_reduce: '約分',
  frac_same_den: '同分母の分数加減（約分あり）',
  frac_lcm_prep: '通分の分母さがし（最小公倍数）',
  frac_diff_one_add: '通分のたし算（片方だけ変える）',
  frac_diff_one_sub: '通分のひき算（片方だけ変える）',
  frac_diff_coprime_add: '通分のたし算（分母をかける）',
  frac_diff_coprime_sub: '通分のひき算（分母をかける）',
  frac_diff_lcm_add: '通分のたし算（最小公倍数）',
  frac_diff_lcm_sub: '通分のひき算（最小公倍数）',
  frac_diff_den: '異分母の分数加減（通分）',
  frac_mixed: '帯分数の計算',
  frac_mul: '分数のかけ算',
  frac_div: '分数のわり算',
  frac_dec_mix: '小数と分数の混合',
  inv_basic: '基本の逆算（＋・×）',
  inv_sub_div_trap: 'ひく□・わる□の逆算',
  inv_two_step: '2段階の逆算',
  inv_parens: 'かっこを含む逆算',
  trick_25_125: '25×4・125×8の工夫',
  trick_distributive: '分配法則の工夫',
  trick_eighth_dec: '0.125＝1/8の変換',
  trick_sequence_sum: '等差数列の和',
  unit_length: '長さの単位換算',
  unit_weight_vol: '重さ・かさの単位換算',
  unit_area: '面積の単位換算（a・ha）',
  unit_volume: '体積の単位換算（L・cm³）',
  unit_time: '時間と小数の換算',
};

/**
 * Generates `count` (default 20) auto-generated problems for a given step,
 * avoiding duplicate signatures wherever the pool permits, and avoiding back-to-back repeats.
 */
export function generateStepProblemSet(stepId: string, count: number = PROBLEMS_PER_SET): Problem[] {
  const step = getStepById(stepId);
  const result: Problem[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < count; i++) {
    let chosen: Problem | null = null;
    for (let attempt = 0; attempt < 40; attempt++) {
      const candidate = step.generate();
      if (!seen.has(candidate.signature)) {
        chosen = candidate;
        seen.add(candidate.signature);
        break;
      }
      if (!chosen && result[i - 1]?.signature !== candidate.signature) {
        chosen = candidate;
      }
    }
    if (!chosen) {
      chosen = step.generate();
    }
    result.push(chosen);
  }

  return result;
}

/**
 * Auto-generates a 20-problem weakness-focused set from the profile's weakPool & low-score steps.
 * Returns both the mixed problems and the ordered list of targeted step IDs.
 */
export function generateWeaknessProblemSet(
  profile: ChildProfile,
  count: number = PROBLEMS_PER_SET
): { problems: Problem[]; targetStepIds: string[] } {
  const scoresByStep = new Map<string, number>();

  // Weight from active weakPool items
  for (const item of Object.values(profile.weakPool)) {
    const weight = item.missCount * 3 + item.slowCount * 1.5 - item.consecutiveCorrect;
    if (weight > 0) {
      scoresByStep.set(item.stepId, (scoresByStep.get(item.stepId) ?? 0) + weight);
    }
  }

  // Weight from stepProgress with accuracy < 90% or slower than target
  for (const prog of Object.values(profile.stepProgress)) {
    if (prog.totalQuestions === 0) continue;
    const step = STEP_MAP.get(prog.stepId);
    if (!step) continue;
    const acc = prog.totalFirstTryCorrect / prog.totalQuestions;
    const avgSec = prog.totalElapsedSec / prog.totalSets;
    if (acc < 0.9) {
      scoresByStep.set(prog.stepId, (scoresByStep.get(prog.stepId) ?? 0) + (0.95 - acc) * 20);
    }
    if (avgSec > step.targetTimeSec * 1.15) {
      scoresByStep.set(prog.stepId, (scoresByStep.get(prog.stepId) ?? 0) + 3);
    }
  }

  let rankedStepIds = [...scoresByStep.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id)
    .slice(0, 5);

  // Fallback if no weaknesses yet: review current step and up to 2 preceding steps
  if (rankedStepIds.length === 0) {
    const curIdx = ALL_STEPS.findIndex((s) => s.id === profile.currentStepId);
    const startIdx = Math.max(0, curIdx - 2);
    rankedStepIds = ALL_STEPS.slice(startIdx, Math.max(startIdx + 1, curIdx + 1)).map((s) => s.id);
  }

  // Allocate 20 problems proportionally (more to highest-priority weak steps)
  const allocations: string[] = [];
  for (let i = 0; i < count; i++) {
    // Bias toward earlier (weaker) steps
    const idx = i < Math.ceil(count * 0.45) ? 0 : i % rankedStepIds.length;
    allocations.push(rankedStepIds[idx] ?? rankedStepIds[0]);
  }

  // Group counts per step so generateStepProblemSet deduplicates nicely
  const countPerStep = new Map<string, number>();
  for (const sid of allocations) {
    countPerStep.set(sid, (countPerStep.get(sid) ?? 0) + 1);
  }

  const combined: Problem[] = [];
  for (const [sid, c] of countPerStep.entries()) {
    combined.push(...generateStepProblemSet(sid, c));
  }

  return {
    problems: shuffle(combined).slice(0, count),
    targetStepIds: rankedStepIds,
  };
}
