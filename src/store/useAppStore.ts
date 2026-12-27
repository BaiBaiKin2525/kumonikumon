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
  CloudSyncStatus,
  getDefaultCloudSyncConfig,
  isCloudSyncConfigured,
  mergeAppDataStates,
  pullCloudState,
  pushCloudState,
} from '../utils/cloudSync';
import {
  DecodedTransferCode,
  FIXED_PROFILES_SPEC,
  STORAGE_KEY,
  StorageHealth,
  applyTransferCodeToProfile,
  enforceFixedProfiles,
  hydrateBestAppData,
  saveAppDataMultiLayer,
} from '../utils/persistence';

export { STORAGE_KEY };
const MAX_RECENT_LOGS = 2000;
const MAX_LEDGER_ITEMS = 200;

export const AVATAR_CHOICES = ['🦊', '🐰', '🐻', '🦁', '🐼', '🐨', '🐯', '🐸'];
export const GRADE_CHOICES = ['1歳', '年長', '小1', '小2', '小3', '小4', '小5', '小6'];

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
  const profiles = FIXED_PROFILES_SPEC.map((spec) =>
    createProfile({
      id: spec.id,
      name: spec.name,
      avatar: spec.avatar,
      gradeLabel: spec.gradeLabel,
      currentStepId: spec.defaultStepId,
    })
  );

  return {
    version: 1,
    revision: 1,
    updatedAt: new Date().toISOString(),
    activeProfileId: profiles[0].id,
    profiles,
    settings: {
      stickerRule: 'per_set_up_to_5',
      inputMode: 'numpad',
      showTimerDuringDrill: true,
      soundEnabled: true,
      cloudSync: getDefaultCloudSyncConfig(),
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
    const fixedProfiles = enforceFixedProfiles(parsed.profiles);
    const defaultCloud = getDefaultCloudSyncConfig();
    return {
      ...parsed,
      activeProfileId: fixedProfiles.some((p) => p.id === parsed.activeProfileId)
        ? parsed.activeProfileId
        : fixedProfiles[0].id,
      profiles: fixedProfiles,
      settings: {
        stickerRule: parsed.settings?.stickerRule ?? 'per_set_up_to_5',
        inputMode: parsed.settings?.inputMode ?? 'numpad',
        showTimerDuringDrill: parsed.settings?.showTimerDuringDrill ?? true,
        soundEnabled: parsed.settings?.soundEnabled ?? true,
        cloudSync:
          parsed.settings?.cloudSync?.provider &&
          parsed.settings.cloudSync.provider !== 'none' &&
          parsed.settings.cloudSync.url?.trim()
            ? parsed.settings.cloudSync
            : defaultCloud,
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
    updatedAt: nowIso,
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

const SESSION_ACTIVE_PROFILE_KEY = 'sansu_active_profile_id';

function readSessionProfileId(): string | null {
  try {
    return sessionStorage.getItem(SESSION_ACTIVE_PROFILE_KEY);
  } catch {
    return null;
  }
}

function writeSessionProfileId(profileId: string): void {
  try {
    sessionStorage.setItem(SESSION_ACTIVE_PROFILE_KEY, profileId);
  } catch {
    // Ignore storage restriction
  }
}

export function useAppStore() {
  const [data, setData] = useState<AppData>(() => {
    const loaded = loadAppData();
    const sessionPid = readSessionProfileId();
    if (sessionPid && loaded.profiles.some((p) => p.id === sessionPid)) {
      return { ...loaded, activeProfileId: sessionPid };
    }
    return loaded;
  });
  const [storageHealth, setStorageHealth] = useState<StorageHealth>({
    localStorageOk: true,
    indexedDbOk: typeof indexedDB !== 'undefined',
    cacheStorageOk: typeof caches !== 'undefined',
    persistedGranted: false,
    hydratedFrom: 'localStorage',
  });
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>(() =>
    isCloudSyncConfigured(data.settings.cloudSync) ? 'syncing' : 'disabled'
  );
  const [cloudError, setCloudError] = useState<string | null>(null);
  const dataRef = useRef<AppData>(data);
  const selectedProfileIdRef = useRef<string>(data.activeProfileId);
  const userSelectedInSessionRef = useRef<boolean>(readSessionProfileId() !== null);
  const hydratedRef = useRef(false);
  const syncingRef = useRef(false);
  const pendingPushRef = useRef(false);
  dataRef.current = data;

  const syncWithCloud = useCallback(async (pushAfterMerge: boolean, overrideData?: AppData) => {
    const startData = overrideData ?? dataRef.current;
    const cfg = startData.settings.cloudSync ?? getDefaultCloudSyncConfig();
    if (!isCloudSyncConfigured(cfg)) {
      setCloudStatus('disabled');
      setCloudError(null);
      return;
    }
    if (syncingRef.current) {
      if (pushAfterMerge) pendingPushRef.current = true;
      return;
    }
    syncingRef.current = true;
    setCloudStatus('syncing');
    setCloudError(null);
    try {
      const remote = await pullCloudState(cfg);
      // Always merge against the LATEST local state so in-flight syncs never revert profile switches or new drills
      const latestLocal = overrideData
        ? { ...overrideData, activeProfileId: selectedProfileIdRef.current }
        : { ...dataRef.current, activeProfileId: selectedProfileIdRef.current };
      const mergedRaw = remote ? mergeAppDataStates(latestLocal, remote) : latestLocal;
      const merged: AppData = {
        ...mergedRaw,
        activeProfileId: mergedRaw.profiles.some((p) => p.id === selectedProfileIdRef.current)
          ? selectedProfileIdRef.current
          : mergedRaw.profiles[0].id,
      };
      if (remote) {
        dataRef.current = merged;
        setData(merged);
      }
      if (pushAfterMerge || !remote) {
        await pushCloudState(cfg, merged);
      }
      setCloudStatus('synced');
    } catch (err) {
      setCloudStatus('error');
      setCloudError(err instanceof Error ? err.message : 'クラウド同期に失敗しました');
    } finally {
      syncingRef.current = false;
      if (pendingPushRef.current) {
        pendingPushRef.current = false;
        syncWithCloud(true);
      }
    }
  }, []);

  // Hydrate best snapshot from localStorage / IndexedDB / CacheStorage / URL hash, then cloud
  useEffect(() => {
    let active = true;
    hydrateBestAppData(dataRef.current).then(({ data: bestData, health }) => {
      if (!active) return;
      const defaultCloud = getDefaultCloudSyncConfig();
      const preferredActiveId = userSelectedInSessionRef.current
        ? selectedProfileIdRef.current
        : bestData.activeProfileId;
      const resolvedActiveId = bestData.profiles.some((p) => p.id === preferredActiveId)
        ? preferredActiveId
        : bestData.profiles[0].id;
      selectedProfileIdRef.current = resolvedActiveId;

      const withCloud: AppData = {
        ...bestData,
        activeProfileId: resolvedActiveId,
        settings: {
          ...bestData.settings,
          cloudSync:
            bestData.settings.cloudSync &&
            bestData.settings.cloudSync.provider !== 'none' &&
            bestData.settings.cloudSync.url?.trim()
              ? bestData.settings.cloudSync
              : defaultCloud,
        },
      };
      hydratedRef.current = true;
      dataRef.current = withCloud;
      setData(withCloud);
      setStorageHealth(health);
      if (isCloudSyncConfigured(withCloud.settings.cloudSync)) {
        syncWithCloud(true, withCloud);
      }
    });
    return () => {
      active = false;
    };
  }, [syncWithCloud]);

  // Pull latest progress when returning to the browser tab or every 30s while visible
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && hydratedRef.current) {
        syncWithCloud(false);
      }
    };
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && hydratedRef.current) {
        syncWithCloud(false);
      }
    }, 30000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [syncWithCloud]);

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

  const selectProfile = useCallback(
    (profileId: string) => {
      if (!dataRef.current.profiles.some((p) => p.id === profileId)) return;
      selectedProfileIdRef.current = profileId;
      userSelectedInSessionRef.current = true;
      writeSessionProfileId(profileId);
      const next: AppData = { ...dataRef.current, activeProfileId: profileId };
      dataRef.current = next;
      setData(next);
      if (isCloudSyncConfigured(next.settings.cloudSync)) {
        syncWithCloud(false);
      }
    },
    [syncWithCloud]
  );

  const updateProfile = useCallback(
    (profileId: string, patch: Partial<Pick<ChildProfile, 'currentStepId'>>) => {
      const nowIso = new Date().toISOString();
      const next: AppData = {
        ...dataRef.current,
        revision: (dataRef.current.revision ?? 1) + 1,
        updatedAt: nowIso,
        profiles: dataRef.current.profiles.map((p) =>
          p.id === profileId ? { ...p, ...patch, updatedAt: nowIso } : p
        ),
      };
      dataRef.current = next;
      setData(next);
      if (isCloudSyncConfigured(next.settings.cloudSync)) {
        syncWithCloud(true, next);
      }
    },
    [syncWithCloud]
  );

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

  const completeDrill = useCallback(
    (input: CompleteDrillInput): DrillSessionResult => {
      const current = dataRef.current;
      const { nextData, result } = applyDrillCompletion(current, current.activeProfileId, input);
      dataRef.current = nextData;
      setData(nextData);
      if (isCloudSyncConfigured(nextData.settings.cloudSync)) {
        syncWithCloud(true, nextData);
      }
      return result;
    },
    [syncWithCloud]
  );

  const importBackupData = useCallback((rawJson: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(rawJson) as AppData;
      if (!parsed || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
        return { ok: false, error: '有効なバックアップデータではありません' };
      }
      const fixedProfiles = enforceFixedProfiles(parsed.profiles);
      setData({
        ...parsed,
        activeProfileId: fixedProfiles.some((p) => p.id === parsed.activeProfileId)
          ? parsed.activeProfileId
          : fixedProfiles[0].id,
        profiles: fixedProfiles,
      });
      return { ok: true };
    } catch {
      return { ok: false, error: 'JSONの読み込みに失敗しました' };
    }
  }, []);

  const applyTransferCode = useCallback(
    (decoded: DecodedTransferCode) => {
      const nowIso = new Date().toISOString();
      const prev = dataRef.current;
      const next: AppData = {
        ...prev,
        revision: (prev.revision ?? 1) + 1,
        updatedAt: nowIso,
        profiles: enforceFixedProfiles(
          prev.profiles.map((p) =>
            p.id === prev.activeProfileId
              ? { ...applyTransferCodeToProfile(p, decoded, prev.settings), updatedAt: nowIso }
              : p
          )
        ),
      };
      dataRef.current = next;
      setData(next);
      if (isCloudSyncConfigured(next.settings.cloudSync)) {
        syncWithCloud(true, next);
      }
    },
    [syncWithCloud]
  );

  const resetAllData = useCallback(() => {
    setData(createDefaultAppData());
  }, []);

  return {
    data,
    activeProfile,
    storageHealth,
    cloudStatus,
    cloudError,
    syncNow: () => syncWithCloud(true),
    selectProfile,
    updateProfile,
    updateSettings,
    completeDrill,
    applyTransferCode,
    importBackupData,
    resetAllData,
  };
}
