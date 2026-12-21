import { useCallback, useEffect, useRef, useState } from 'react';
import { getNextStepId, getStepById } from '../curriculum';
import {
  DAILY_DRILL_GOAL,
  PROBLEMS_PER_SET,
  Problem,
  STICKERS_PER_DAY_GOAL,
} from '../types/curriculum';
import {
  AppData,
  AppSettings,
  ChildProfile,
  DailyActivity,
  DrillSessionMode,
  DrillSessionResult,
  PointTransaction,
  QuestionAttemptLog,
  StepProgress,
  StickerRule,
} from '../types/storage';
import {
  addDays,
  formatWeekRangeLabel,
  getDateKey,
  getWeekDateKeys,
  getWeekKey,
  getWeekKeyFromDateKey,
  shiftWeekKey,
} from '../utils/dateHelpers';
import { formatExpectedAnswer } from '../utils/mathHelpers';

import {
  DecodedTransferCode,
  STORAGE_KEY,
  StorageHealth,
  applyTransferCodeToProfile,
  hydrateBestAppData,
  saveAppDataMultiLayer,
} from '../utils/persistence';

export { STORAGE_KEY };
const MAX_RECENT_LOGS = 2000;
const MAX_LEDGER_ITEMS = 200;

export const AVATAR_CHOICES = ['🦊', '🐰', '🐻', '🦁', '🐼', '🐨', '🐯', '🐸'];
export const GRADE_CHOICES = ['年長', '小1', '小2', '小3', '小4', '小5', '小6'];

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createProfile(params: {
  id?: string;
  name: string;
  avatar: string;
  gradeLabel: string;
  currentStepId: string;
}): ChildProfile {
  return {
    id: params.id ?? makeId('prof'),
    name: params.name.trim() || 'こども',
    avatar: params.avatar,
    gradeLabel: params.gradeLabel,
    currentStepId: params.currentStepId,
    points: 0,
    totalEarnedPoints: 0,
    pointLedger: [],
    stepProgress: {},
    weakPool: {},
    dailyHistory: {},
    recentAttemptLogs: [],
    createdAt: new Date().toISOString(),
  };
}

export function createDefaultAppData(): AppData {
  const p1 = createProfile({
    id: 'child-1',
    name: 'こども 1',
    avatar: '🦊',
    gradeLabel: '小3',
    currentStepId: 'C-1',
  });
  const p2 = createProfile({
    id: 'child-2',
    name: 'こども 2',
    avatar: '🐰',
    gradeLabel: '小1',
    currentStepId: 'A-1',
  });
  const p3 = createProfile({
    id: 'child-3',
    name: 'こども 3',
    avatar: '🐻',
    gradeLabel: '小5',
    currentStepId: 'G-1',
  });

  return {
    version: 1,
    revision: 1,
    updatedAt: new Date().toISOString(),
    activeProfileId: p1.id,
    profiles: [p1, p2, p3],
    settings: {
      stickerRule: 'per_set_up_to_5',
      inputMode: 'numpad',
      showTimerDuringDrill: true,
      soundEnabled: true,
    },
  };
}

export function loadAppData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultAppData();
    const parsed = JSON.parse(raw) as AppData;
    if (!parsed || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
      return createDefaultAppData();
    }
    return {
      ...parsed,
      settings: {
        stickerRule: parsed.settings?.stickerRule ?? 'per_set_up_to_5',
        inputMode: parsed.settings?.inputMode ?? 'numpad',
        showTimerDuringDrill: parsed.settings?.showTimerDuringDrill ?? true,
        soundEnabled: parsed.settings?.soundEnabled ?? true,
      },
    };
  } catch {
    return createDefaultAppData();
  }
}

export function computeStickersForDay(setsCompleted: number, rule: StickerRule): number {
  if (rule === 'all_5_required') {
    return setsCompleted >= DAILY_DRILL_GOAL ? STICKERS_PER_DAY_GOAL : 0;
  }
  return Math.min(STICKERS_PER_DAY_GOAL, Math.max(0, setsCompleted));
}

export interface AttemptRecordInput {
  problem: Problem;
  userFirstAnswer: string;
  isCorrectFirstTry: boolean;
  isUnreducedFraction: boolean;
  elapsedMs: number;
  usedScratchpad: boolean;
}

export interface CompleteDrillInput {
  mode: DrillSessionMode;
  stepId: string;
  elapsedSec: number;
  attempts: AttemptRecordInput[];
  dateKey?: string;
}

/**
 * Pure state transition for completing a 20-problem drill set.
 * Exported directly so unit tests can verify sticker counting, weakPool updates, and level-up logic.
 */
export function applyDrillCompletion(
  data: AppData,
  profileId: string,
  input: CompleteDrillInput
): { nextData: AppData; result: DrillSessionResult } {
  const todayKey = input.dateKey ?? getDateKey();
  const profile = data.profiles.find((p) => p.id === profileId) ?? data.profiles[0];
  const step = getStepById(input.stepId);
  const totalQuestions = input.attempts.length || PROBLEMS_PER_SET;
  const firstTryCorrect = input.attempts.filter((a) => a.isCorrectFirstTry).length;
  const accuracyPercent = Math.round((firstTryCorrect / totalQuestions) * 100);
  const isQualifiedClear =
    input.mode !== 'weakness' &&
    firstTryCorrect >= Math.ceil(totalQuestions * 0.9) &&
    input.elapsedSec <= step.targetTimeSec;

  const nowIso = new Date().toISOString();

  // 1. Update stepProgress (only for standard / free single-step sets, or also log per-problem)
  const nextStepProgress = { ...profile.stepProgress };
  let leveledUpFrom: string | undefined;
  let leveledUpTo: string | undefined;
  let nextCurrentStepId = profile.currentStepId;

  if (input.mode !== 'weakness') {
    const prevProg: StepProgress = nextStepProgress[step.id] ?? {
      stepId: step.id,
      totalSets: 0,
      qualifiedClears: 0,
      totalQuestions: 0,
      totalFirstTryCorrect: 0,
      totalElapsedSec: 0,
      bestTimeSec: null,
      bestAccuracy: 0,
      lastPracticedAt: null,
    };

    const nextClears = prevProg.qualifiedClears + (isQualifiedClear ? 1 : 0);
    const updatedProg: StepProgress = {
      ...prevProg,
      totalSets: prevProg.totalSets + 1,
      qualifiedClears: nextClears,
      totalQuestions: prevProg.totalQuestions + totalQuestions,
      totalFirstTryCorrect: prevProg.totalFirstTryCorrect + firstTryCorrect,
      totalElapsedSec: prevProg.totalElapsedSec + input.elapsedSec,
      bestTimeSec:
        prevProg.bestTimeSec === null ? input.elapsedSec : Math.min(prevProg.bestTimeSec, input.elapsedSec),
      bestAccuracy: Math.max(prevProg.bestAccuracy, accuracyPercent),
      lastPracticedAt: nowIso,
    };
    nextStepProgress[step.id] = updatedProg;

    // Auto-advance when drilling currentStepId and qualifiedClears reaches requiredClears
    if (profile.currentStepId === step.id && nextClears >= step.requiredClears) {
      const candidateNext = getNextStepId(step.id);
      if (candidateNext) {
        leveledUpFrom = step.id;
        leveledUpTo = candidateNext;
        nextCurrentStepId = candidateNext;
      }
    }
  }

  // 2. Update weakPool & recentAttemptLogs (AI-ready telemetry)
  const nextWeakPool = { ...profile.weakPool };
  const newLogs: QuestionAttemptLog[] = [];
  const weakStepSet = new Set<string>();
  const failedKeysInSession = new Set<string>();

  for (const att of input.attempts) {
    const pStep = getStepById(att.problem.stepId);
    const targetPerQMs = Math.round((pStep.targetTimeSec * 1000) / PROBLEMS_PER_SET);
    const isSlow = att.elapsedMs > targetPerQMs * 1.6;
    const poolKey = `${att.problem.stepId}:${att.problem.skillTags[0] ?? att.problem.signature}`;
    if (!att.isCorrectFirstTry || isSlow) {
      failedKeysInSession.add(poolKey);
    }
  }

  for (const att of input.attempts) {
    const pStep = getStepById(att.problem.stepId);
    const targetPerQMs = Math.round((pStep.targetTimeSec * 1000) / PROBLEMS_PER_SET);
    const isSlow = att.elapsedMs > targetPerQMs * 1.6;
    const poolKey = `${att.problem.stepId}:${att.problem.skillTags[0] ?? att.problem.signature}`;

    newLogs.push({
      id: makeId('log'),
      timestamp: nowIso,
      stepId: att.problem.stepId,
      stageId: att.problem.stageId,
      skillTags: att.problem.skillTags,
      promptText: att.problem.promptText,
      answerType: att.problem.answerType,
      expectedFormatted: formatExpectedAnswer(att.problem.answer),
      userFirstAnswer: att.userFirstAnswer,
      isCorrectFirstTry: att.isCorrectFirstTry,
      isUnreducedFraction: att.isUnreducedFraction,
      elapsedMs: att.elapsedMs,
      targetPerQuestionMs: targetPerQMs,
      usedScratchpad: att.usedScratchpad,
    });

    if (!att.isCorrectFirstTry || isSlow) {
      weakStepSet.add(att.problem.stepId);
      const existing = nextWeakPool[poolKey];
      nextWeakPool[poolKey] = {
        key: poolKey,
        stepId: att.problem.stepId,
        stageId: att.problem.stageId,
        skillTags: att.problem.skillTags,
        missCount: (existing?.missCount ?? 0) + (att.isCorrectFirstTry ? 0 : 1),
        slowCount: (existing?.slowCount ?? 0) + (isSlow ? 1 : 0),
        consecutiveCorrect: 0,
        lastSeenAt: nowIso,
        samplePrompt: att.problem.promptText,
      };
    } else if (nextWeakPool[poolKey] && !failedKeysInSession.has(poolKey)) {
      const existing = nextWeakPool[poolKey];
      const nextConsec = existing.consecutiveCorrect + 1;
      if (nextConsec >= 3) {
        delete nextWeakPool[poolKey];
      } else {
        nextWeakPool[poolKey] = {
          ...existing,
          consecutiveCorrect: nextConsec,
          lastSeenAt: nowIso,
        };
      }
    }
  }

  const nextLogs = [...profile.recentAttemptLogs, ...newLogs].slice(-MAX_RECENT_LOGS);

  // 3. Daily 5-drill Sticker Update
  const nextDailyHistory = { ...profile.dailyHistory };
  const prevDaily: DailyActivity = nextDailyHistory[todayKey] ?? {
    dateKey: todayKey,
    setsCompleted: 0,
    problemsSolved: 0,
    stickersEarned: 0,
  };
  const nextSetsCompleted = prevDaily.setsCompleted + 1;
  const nextStickersEarned = computeStickersForDay(nextSetsCompleted, data.settings.stickerRule);
  const newStickersAwarded = Math.max(0, nextStickersEarned - prevDaily.stickersEarned);

  nextDailyHistory[todayKey] = {
    dateKey: todayKey,
    setsCompleted: nextSetsCompleted,
    problemsSolved: prevDaily.problemsSolved + totalQuestions,
    stickersEarned: nextStickersEarned,
  };

  // 4. Points Calculation
  const pointsEarned: { reason: string; amount: number }[] = [
    { reason: 'プリント20問 かんりょう', amount: 10 },
  ];
  if (firstTryCorrect === totalQuestions) {
    pointsEarned.push({ reason: '1発ぜんもんせいかい！', amount: 10 });
  } else if (accuracyPercent >= 90) {
    pointsEarned.push({ reason: 'せいかいりつ 90%以上', amount: 5 });
  }
  if (input.mode !== 'weakness' && input.elapsedSec <= step.targetTimeSec) {
    pointsEarned.push({ reason: '目標タイム クリア', amount: 5 });
  }
  if (prevDaily.setsCompleted === 0) {
    pointsEarned.push({ reason: 'きょうのはじめの1回', amount: 10 });
  }
  if (prevDaily.setsCompleted < DAILY_DRILL_GOAL && nextSetsCompleted >= DAILY_DRILL_GOAL) {
    pointsEarned.push({ reason: 'きょうの5回クリア（シール5まい！）', amount: 20 });
  }
  if (leveledUpTo) {
    pointsEarned.push({ reason: `ステップ進級（${leveledUpFrom} → ${leveledUpTo}）`, amount: 30 });
  }

  const totalPointsAwarded = pointsEarned.reduce((sum, item) => sum + item.amount, 0);
  const newLedgerEntries: PointTransaction[] = pointsEarned.map((item) => ({
    id: makeId('pt'),
    timestamp: nowIso,
    amount: item.amount,
    reason: item.reason,
  }));

  const updatedProfile: ChildProfile = {
    ...profile,
    currentStepId: nextCurrentStepId,
    points: profile.points + totalPointsAwarded,
    totalEarnedPoints: profile.totalEarnedPoints + totalPointsAwarded,
    pointLedger: [...newLedgerEntries, ...profile.pointLedger].slice(0, MAX_LEDGER_ITEMS),
    stepProgress: nextStepProgress,
    weakPool: nextWeakPool,
    dailyHistory: nextDailyHistory,
    recentAttemptLogs: nextLogs,
  };

  const nextData: AppData = {
    ...data,
    revision: (data.revision ?? 1) + 1,
    updatedAt: nowIso,
    profiles: data.profiles.map((p) => (p.id === profile.id ? updatedProfile : p)),
  };

  const result: DrillSessionResult = {
    mode: input.mode,
    stepId: step.id,
    stepTitle: input.mode === 'weakness' ? '苦手克服プリント（自動作成）' : step.title,
    totalQuestions,
    firstTryCorrect,
    accuracyPercent,
    elapsedSec: input.elapsedSec,
    targetTimeSec: step.targetTimeSec,
    isQualifiedClear,
    leveledUpFrom,
    leveledUpTo,
    newStickersAwarded,
    todayStickersTotal: nextStickersEarned,
    todaySetsCount: nextSetsCompleted,
    pointsEarned,
    totalPointsAwarded,
    weakStepIds: [...weakStepSet],
  };

  return { nextData, result };
}

export interface WeeklyStickerDay {
  dateKey: string;
  setsCompleted: number;
  stickersEarned: number;
}

export interface WeeklyStickerSummary {
  weekKey: string; // Monday YYYY-MM-DD
  label: string;
  days: WeeklyStickerDay[];
  totalStickers: number;
  totalSets: number;
}

export function getWeeklyStickerSummary(
  profile: ChildProfile,
  weekMondayKey: string = getWeekKey()
): WeeklyStickerSummary {
  const dateKeys = getWeekDateKeys(weekMondayKey);
  const days: WeeklyStickerDay[] = dateKeys.map((dk) => {
    const act = profile.dailyHistory[dk];
    return {
      dateKey: dk,
      setsCompleted: act?.setsCompleted ?? 0,
      stickersEarned: act?.stickersEarned ?? 0,
    };
  });
  return {
    weekKey: weekMondayKey,
    label: formatWeekRangeLabel(weekMondayKey),
    days,
    totalStickers: days.reduce((s, d) => s + d.stickersEarned, 0),
    totalSets: days.reduce((s, d) => s + d.setsCompleted, 0),
  };
}

export function getAllWeeklySummaries(profile: ChildProfile): WeeklyStickerSummary[] {
  const currentWeek = getWeekKey();
  const weekKeys = new Set<string>([currentWeek, shiftWeekKey(currentWeek, -1)]);
  for (const dk of Object.keys(profile.dailyHistory)) {
    weekKeys.add(getWeekKeyFromDateKey(dk));
  }
  return [...weekKeys]
    .sort((a, b) => (a > b ? -1 : 1))
    .map((wk) => getWeeklyStickerSummary(profile, wk));
}

export function getStreakDays(profile: ChildProfile, todayKey: string = getDateKey()): number {
  let streak = 0;
  let cursor = todayKey;
  if ((profile.dailyHistory[cursor]?.setsCompleted ?? 0) === 0) {
    cursor = addDays(todayKey, -1);
  }
  while ((profile.dailyHistory[cursor]?.setsCompleted ?? 0) > 0) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function useAppStore() {
  const [data, setData] = useState<AppData>(() => loadAppData());
  const [storageHealth, setStorageHealth] = useState<StorageHealth>({
    localStorageOk: true,
    indexedDbOk: typeof indexedDB !== 'undefined',
    cacheStorageOk: typeof caches !== 'undefined',
    persistedGranted: false,
    hydratedFrom: 'localStorage',
  });
  const dataRef = useRef<AppData>(data);
  const hydratedRef = useRef(false);
  dataRef.current = data;

  // Hydrate best snapshot from localStorage / IndexedDB / CacheStorage / URL hash
  useEffect(() => {
    let active = true;
    hydrateBestAppData(dataRef.current).then(({ data: bestData, health }) => {
      if (!active) return;
      hydratedRef.current = true;
      dataRef.current = bestData;
      setData(bestData);
      setStorageHealth(health);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist across all storage engines + URL hash whenever data changes
  useEffect(() => {
    if (!hydratedRef.current) return;
    saveAppDataMultiLayer(data).then((partial) => {
      setStorageHealth((prev) => ({
        ...prev,
        localStorageOk: partial.localStorageOk ?? prev.localStorageOk,
        indexedDbOk: partial.indexedDbOk ?? prev.indexedDbOk,
        cacheStorageOk: partial.cacheStorageOk ?? prev.cacheStorageOk,
      }));
    });
  }, [data]);

  const activeProfile =
    data.profiles.find((p) => p.id === data.activeProfileId) ?? data.profiles[0];

  const selectProfile = useCallback((profileId: string) => {
    setData((prev) => ({ ...prev, activeProfileId: profileId }));
  }, []);

  const addProfile = useCallback(
    (params: { name: string; avatar: string; gradeLabel: string; currentStepId: string }) => {
      const created = createProfile(params);
      setData((prev) => ({
        ...prev,
        activeProfileId: created.id,
        profiles: [...prev.profiles, created],
      }));
    },
    []
  );

  const updateProfile = useCallback(
    (profileId: string, patch: Partial<Pick<ChildProfile, 'name' | 'avatar' | 'gradeLabel' | 'currentStepId'>>) => {
      setData((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) => (p.id === profileId ? { ...p, ...patch } : p)),
      }));
    },
    []
  );

  const deleteProfile = useCallback((profileId: string) => {
    setData((prev) => {
      if (prev.profiles.length <= 1) return prev;
      const filtered = prev.profiles.filter((p) => p.id !== profileId);
      const nextActive =
        prev.activeProfileId === profileId ? filtered[0].id : prev.activeProfileId;
      return {
        ...prev,
        activeProfileId: nextActive,
        profiles: filtered,
      };
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setData((prev) => {
      const nextSettings = { ...prev.settings, ...patch };
      // If sticker rule changed, recalculate sticker counts on existing dailyHistory cleanly
      const nextProfiles =
        patch.stickerRule && patch.stickerRule !== prev.settings.stickerRule
          ? prev.profiles.map((p) => {
              const updatedDaily: Record<string, DailyActivity> = {};
              for (const [dk, act] of Object.entries(p.dailyHistory)) {
                updatedDaily[dk] = {
                  ...act,
                  stickersEarned: computeStickersForDay(act.setsCompleted, nextSettings.stickerRule),
                };
              }
              return { ...p, dailyHistory: updatedDaily };
            })
          : prev.profiles;

      return {
        ...prev,
        settings: nextSettings,
        profiles: nextProfiles,
      };
    });
  }, []);

  const completeDrill = useCallback((input: CompleteDrillInput): DrillSessionResult => {
    const current = dataRef.current;
    const { nextData, result } = applyDrillCompletion(current, current.activeProfileId, input);
    dataRef.current = nextData;
    setData(nextData);
    return result;
  }, []);

  const importBackupData = useCallback((rawJson: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(rawJson) as AppData;
      if (!parsed || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
        return { ok: false, error: '有効なバックアップデータではありません' };
      }
      setData(parsed);
      return { ok: true };
    } catch {
      return { ok: false, error: 'JSONの読み込みに失敗しました' };
    }
  }, []);

  const applyTransferCode = useCallback((decoded: DecodedTransferCode) => {
    setData((prev) => ({
      ...prev,
      revision: (prev.revision ?? 1) + 1,
      updatedAt: new Date().toISOString(),
      profiles: prev.profiles.map((p) =>
        p.id === prev.activeProfileId ? applyTransferCodeToProfile(p, decoded, prev.settings) : p
      ),
    }));
  }, []);

  const resetAllData = useCallback(() => {
    setData(createDefaultAppData());
  }, []);

  return {
    data,
    activeProfile,
    storageHealth,
    selectProfile,
    addProfile,
    updateProfile,
    deleteProfile,
    updateSettings,
    completeDrill,
    applyTransferCode,
    importBackupData,
    resetAllData,
  };
}
