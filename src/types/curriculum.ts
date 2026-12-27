export type StageId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';

export type AnswerType = 'integer' | 'decimal' | 'division_rem' | 'fraction';

export type AnswerValue =
  | { type: 'integer'; value: number }
  | { type: 'decimal'; value: string }
  | { type: 'division_rem'; quotient: number; remainder: number }
  | { type: 'fraction'; num: number; den: number };

export type MathToken =
  | { kind: 'text'; text: string }
  | { kind: 'frac'; whole?: number; num: number | string; den: number | string }
  | { kind: 'fracBar'; total: number; shaded: number }
  | { kind: 'box' };

export interface Problem {
  id: string;
  stepId: string;
  stageId: StageId;
  signature: string;
  tokens: MathToken[];
  promptText: string;
  answerType: AnswerType;
  answer: AnswerValue;
  skillTags: string[];
  hint?: string;
  autoShowHint?: boolean;
}

export interface StepDef {
  id: string;
  stageId: StageId;
  order: number;
  title: string;
  shortTitle: string;
  description: string;
  exampleText: string;
  answerType: AnswerType;
  targetTimeSec: number;
  requiredClears: number;
  skillTags: string[];
  generate: () => Problem;
}

export interface StageDef {
  id: StageId;
  name: string;
  subtitle: string;
  gradeHint: string;
  color: string;
  steps: StepDef[];
}

export const PROBLEMS_PER_SET = 20;
export const DAILY_DRILL_GOAL = 5;
export const STICKERS_PER_DAY_GOAL = 5;
