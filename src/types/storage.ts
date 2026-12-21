import { AnswerType, StageId } from './curriculum';

export interface QuestionAttemptLog {
  id: string;
  timestamp: string;
  stepId: string;
  stageId: StageId;
  skillTags: string[];
  promptText: string;
  answerType: AnswerType;
  expectedFormatted: string;
  userFirstAnswer: string;
  isCorrectFirstTry: boolean;
  isUnreducedFraction: boolean;
  elapsedMs: number;
  targetPerQuestionMs: number;
  usedScratchpad: boolean;
}

export interface WeakProblemItem {
  key: string; // `${stepId}:${signature}` or `${stepId}:${skillTag}`
  stepId: string;
  stageId: StageId;
  skillTags: string[];
  missCount: number;
  slowCount: number;
  consecutiveCorrect: number;
  lastSeenAt: string;
  samplePrompt: string;
}

export interface StepProgress {
  stepId: string;
  totalSets: number;
  qualifiedClears: number; // >=90% first-try & <= targetTimeSec
  totalQuestions: number;
  totalFirstTryCorrect: number;
  totalElapsedSec: number;
  bestTimeSec: number | null;
  bestAccuracy: number; // 0..100
  lastPracticedAt: string | null;
}

export interface DailyActivity {
  dateKey: string; // YYYY-MM-DD (local)
  setsCompleted: number;
  problemsSolved: number;
  stickersEarned: number; // 0..5
}

export interface PointTransaction {
  id: string;
  timestamp: string;
  amount: number;
  reason: string;
}

export interface ChildProfile {
  id: string;
  name: string;
  avatar: string;
  gradeLabel: string;
  currentStepId: string;
  points: number;
  totalEarnedPoints: number;
  pointLedger: PointTransaction[];
  stepProgress: Record<string, StepProgress>;
  weakPool: Record<string, WeakProblemItem>;
  dailyHistory: Record<string, DailyActivity>;
  recentAttemptLogs: QuestionAttemptLog[];
  createdAt: string;
  updatedAt?: string;
}

export type StickerRule = 'per_set_up_to_5' | 'all_5_required';
export type InputMode = 'numpad' | 'handwriting';

export interface CloudSyncConfig {
  provider: 'none' | 'supabase' | 'firebase';
  url: string;
  apiKey: string;
  roomId: string;
}

export interface AppSettings {
  stickerRule: StickerRule;
  inputMode: InputMode;
  showTimerDuringDrill: boolean;
  soundEnabled: boolean;
  cloudSync?: CloudSyncConfig;
}

export interface AppData {
  version: number;
  revision?: number;
  updatedAt?: string;
  activeProfileId: string;
  profiles: ChildProfile[];
  settings: AppSettings;
}

export type DrillMode = 'standard' | 'weakness' | 'free';

export interface DrillSessionResult {
  mode: DrillSessionMode;
  stepId: string;
  stepTitle: string;
  totalQuestions: number;
  firstTryCorrect: number;
  accuracyPercent: number;
  elapsedSec: number;
  targetTimeSec: number;
  isQualifiedClear: boolean;
  leveledUpFrom?: string;
  leveledUpTo?: string;
  newStickersAwarded: number;
  todayStickersTotal: number;
  todaySetsCount: number;
  pointsEarned: { reason: string; amount: number }[];
  totalPointsAwarded: number;
  weakStepIds: string[];
}

export type DrillSessionMode = DrillMode;
