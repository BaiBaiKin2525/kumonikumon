import { ALL_STEPS } from '../curriculum';
import {
  AppData,
  ChildProfile,
  CloudSyncConfig,
  DailyActivity,
  PointTransaction,
  StepProgress,
  WeakProblemItem,
} from '../types/storage';
import { enforceFixedProfiles } from './persistence';

export type CloudSyncStatus = 'disabled' | 'syncing' | 'synced' | 'error';

export const DEFAULT_SUPABASE_URL = 'https://jqnezczjqkcnierauqjf.supabase.co';
export const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_zVxEBXF-66FnSEp-MbIVbA_OZRWBKPK';
export const DEFAULT_FAMILY_ROOM_ID = 'kmn-fam-8d4e9a2c7b1f6053';

export function getDefaultCloudSyncConfig(): CloudSyncConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const providerRaw = env.VITE_CLOUD_PROVIDER;
  const supabaseUrl = env.VITE_SUPABASE_URL ?? DEFAULT_SUPABASE_URL;
  const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY ?? DEFAULT_SUPABASE_PUBLISHABLE_KEY;
  const firebaseDbUrl = env.VITE_FIREBASE_DB_URL ?? '';
  const roomId = env.VITE_CLOUD_ROOM_ID ?? DEFAULT_FAMILY_ROOM_ID;

  if (providerRaw === 'none') {
    return {
      provider: 'none',
      url: '',
      apiKey: '',
      roomId,
    };
  }
  if (providerRaw === 'firebase' || (!providerRaw && !env.VITE_SUPABASE_URL && firebaseDbUrl)) {
    return {
      provider: 'firebase',
      url: firebaseDbUrl,
      apiKey: '',
      roomId,
    };
  }
  if (supabaseUrl && supabaseAnonKey) {
    return {
      provider: 'supabase',
      url: supabaseUrl,
      apiKey: supabaseAnonKey,
      roomId,
    };
  }
  return {
    provider: 'none',
    url: '',
    apiKey: '',
    roomId,
  };
}

export function isCloudSyncConfigured(config?: CloudSyncConfig): config is CloudSyncConfig {
  if (!config || config.provider === 'none') return false;
  if (!config.url.trim() || !config.roomId.trim()) return false;
  if (config.provider === 'supabase' && !config.apiKey.trim()) return false;
  return true;
}

function stepOrderIndex(stepId: string): number {
  const idx = ALL_STEPS.findIndex((s) => s.id === stepId);
  return idx >= 0 ? idx : 0;
}

function mergeStepProgress(
  local: Record<string, StepProgress>,
  remote: Record<string, StepProgress>
): Record<string, StepProgress> {
  const out: Record<string, StepProgress> = {};
  const keys = new Set([...Object.keys(local || {}), ...Object.keys(remote || {})]);
  for (const k of keys) {
    const a = local?.[k];
    const b = remote?.[k];
    if (a && !b) {
      out[k] = a;
    } else if (!a && b) {
      out[k] = b;
    } else if (a && b) {
      const bestTimeSec =
        a.bestTimeSec === null
          ? b.bestTimeSec
          : b.bestTimeSec === null
          ? a.bestTimeSec
          : Math.min(a.bestTimeSec, b.bestTimeSec);
      const lastPracticedAt =
        !a.lastPracticedAt
          ? b.lastPracticedAt
          : !b.lastPracticedAt
          ? a.lastPracticedAt
          : a.lastPracticedAt >= b.lastPracticedAt
          ? a.lastPracticedAt
          : b.lastPracticedAt;
      out[k] = {
        stepId: k,
        totalSets: Math.max(a.totalSets, b.totalSets),
        qualifiedClears: Math.max(a.qualifiedClears, b.qualifiedClears),
        totalQuestions: Math.max(a.totalQuestions, b.totalQuestions),
        totalFirstTryCorrect: Math.max(a.totalFirstTryCorrect, b.totalFirstTryCorrect),
        totalElapsedSec: Math.max(a.totalElapsedSec, b.totalElapsedSec),
        bestTimeSec,
        bestAccuracy: Math.max(a.bestAccuracy, b.bestAccuracy),
        lastPracticedAt,
      };
    }
  }
  return out;
}

function mergeDailyHistory(
  local: Record<string, DailyActivity>,
  remote: Record<string, DailyActivity>
): Record<string, DailyActivity> {
  const out: Record<string, DailyActivity> = {};
  const keys = new Set([...Object.keys(local || {}), ...Object.keys(remote || {})]);
  for (const dk of keys) {
    const a = local?.[dk];
    const b = remote?.[dk];
    if (a && !b) {
      out[dk] = a;
    } else if (!a && b) {
      out[dk] = b;
    } else if (a && b) {
      out[dk] = {
        dateKey: dk,
        setsCompleted: Math.max(a.setsCompleted, b.setsCompleted),
        problemsSolved: Math.max(a.problemsSolved, b.problemsSolved),
        stickersEarned: Math.max(a.stickersEarned, b.stickersEarned),
      };
    }
  }
  return out;
}

function mergeWeakPool(
  local: Record<string, WeakProblemItem>,
  remote: Record<string, WeakProblemItem>
): Record<string, WeakProblemItem> {
  const out: Record<string, WeakProblemItem> = {};
  const keys = new Set([...Object.keys(local || {}), ...Object.keys(remote || {})]);
  for (const k of keys) {
    const a = local?.[k];
    const b = remote?.[k];
    if (a && !b) {
      out[k] = a;
    } else if (!a && b) {
      out[k] = b;
    } else if (a && b) {
      const newer = a.lastSeenAt >= b.lastSeenAt ? a : b;
      out[k] = {
        ...newer,
        missCount: Math.max(a.missCount, b.missCount),
        slowCount: Math.max(a.slowCount, b.slowCount),
      };
    }
  }
  return out;
}

function mergePointLedgerAndTotals(a: ChildProfile, b: ChildProfile): {
  points: number;
  totalEarnedPoints: number;
  pointLedger: PointTransaction[];
} {
  const byId = new Map<string, PointTransaction>();
  for (const tx of a.pointLedger || []) byId.set(tx.id, tx);
  for (const tx of b.pointLedger || []) {
    if (!byId.has(tx.id)) byId.set(tx.id, tx);
  }
  const mergedLedger = [...byId.values()]
    .sort((x, y) => (y.timestamp > x.timestamp ? 1 : -1))
    .slice(0, 200);

  // Pick profile with higher totalEarnedPoints as base, then add any unseen positive transactions from the other
  const base = a.totalEarnedPoints >= b.totalEarnedPoints ? a : b;
  const other = base === a ? b : a;
  const baseIds = new Set((base.pointLedger || []).map((tx) => tx.id));
  let extraPoints = 0;
  for (const tx of other.pointLedger || []) {
    if (!baseIds.has(tx.id)) {
      extraPoints += tx.amount;
    }
  }

  return {
    points: Math.max(a.points, b.points, base.points + extraPoints),
    totalEarnedPoints: Math.max(
      a.totalEarnedPoints,
      b.totalEarnedPoints,
      base.totalEarnedPoints + extraPoints
    ),
    pointLedger: mergedLedger,
  };
}

function mergeChildProfile(a: ChildProfile, b: ChildProfile): ChildProfile {
  const { points, totalEarnedPoints, pointLedger } = mergePointLedgerAndTotals(a, b);
  const stepProgress = mergeStepProgress(a.stepProgress, b.stepProgress);
  const dailyHistory = mergeDailyHistory(a.dailyHistory, b.dailyHistory);
  const weakPool = mergeWeakPool(a.weakPool, b.weakPool);

  // Deduplicate recentAttemptLogs by id, keep latest 500
  const logMap = new Map(
    [...(a.recentAttemptLogs || []), ...(b.recentAttemptLogs || [])].map((l) => [l.id, l])
  );
  const recentAttemptLogs = [...logMap.values()]
    .sort((x, y) => (x.timestamp > y.timestamp ? 1 : -1))
    .slice(-500);

  // Choose currentStepId: prefer newer updatedAt if available, else higher step index
  let currentStepId = a.currentStepId;
  if (a.updatedAt && b.updatedAt && a.updatedAt !== b.updatedAt) {
    currentStepId = a.updatedAt > b.updatedAt ? a.currentStepId : b.currentStepId;
  } else {
    currentStepId =
      stepOrderIndex(b.currentStepId) > stepOrderIndex(a.currentStepId)
        ? b.currentStepId
        : a.currentStepId;
  }

  const updatedAt =
    !a.updatedAt
      ? b.updatedAt
      : !b.updatedAt
      ? a.updatedAt
      : a.updatedAt >= b.updatedAt
      ? a.updatedAt
      : b.updatedAt;

  return {
    ...a,
    currentStepId,
    points,
    totalEarnedPoints,
    pointLedger,
    stepProgress,
    dailyHistory,
    weakPool,
    recentAttemptLogs,
    updatedAt,
  };
}

/**
 * Conflict-free per-sibling merger so concurrent drills across different tablets
 * (e.g. 光希 on Tablet A, 将生 on Tablet B) combine without overwriting each other.
 */
export function mergeAppDataStates(local: AppData, remote: AppData): AppData {
  const fixedLocal = enforceFixedProfiles(local.profiles);
  const fixedRemote = enforceFixedProfiles(remote.profiles);
  const remoteMap = new Map(fixedRemote.map((p) => [p.id, p]));

  const mergedProfiles = fixedLocal.map((lp) => {
    const rp = remoteMap.get(lp.id);
    return rp ? mergeChildProfile(lp, rp) : lp;
  });

  return {
    ...local,
    version: 1,
    revision: Math.max(local.revision ?? 1, remote.revision ?? 1) + 1,
    updatedAt: new Date().toISOString(),
    profiles: mergedProfiles,
    settings: {
      ...remote.settings,
      ...local.settings,
      cloudSync: local.settings.cloudSync ?? remote.settings.cloudSync,
    },
  };
}

function stripHeavyLogsForCloud(data: AppData): AppData {
  return {
    ...data,
    profiles: data.profiles.map((p) => ({
      ...p,
      recentAttemptLogs: (p.recentAttemptLogs || []).slice(-60),
      pointLedger: (p.pointLedger || []).slice(0, 80),
    })),
  };
}

export async function pullCloudState(config: CloudSyncConfig): Promise<AppData | null> {
  if (!isCloudSyncConfigured(config)) return null;
  const cleanUrl = config.url.trim().replace(/\/+$/, '');
  const room = encodeURIComponent(config.roomId.trim());

  if (config.provider === 'firebase') {
    const res = await fetch(`${cleanUrl}/rooms/${room}.json`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Firebase GET failed (${res.status})`);
    const json = (await res.json()) as AppData | null;
    if (!json || !Array.isArray(json.profiles)) return null;
    return json;
  }

  if (config.provider === 'supabase') {
    const res = await fetch(`${cleanUrl}/rest/v1/family_sync?room_id=eq.${room}&select=payload`, {
      method: 'GET',
      headers: {
        apikey: config.apiKey.trim(),
        Authorization: `Bearer ${config.apiKey.trim()}`,
        'x-room-id': config.roomId.trim(),
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Supabase GET failed (${res.status})`);
    const rows = (await res.json()) as { payload?: AppData }[];
    const payload = rows?.[0]?.payload;
    if (!payload || !Array.isArray(payload.profiles)) return null;
    return payload;
  }

  return null;
}

export async function pushCloudState(config: CloudSyncConfig, data: AppData): Promise<void> {
  if (!isCloudSyncConfigured(config)) return;
  const cleanUrl = config.url.trim().replace(/\/+$/, '');
  const room = encodeURIComponent(config.roomId.trim());
  const lightPayload = stripHeavyLogsForCloud(data);

  if (config.provider === 'firebase') {
    const res = await fetch(`${cleanUrl}/rooms/${room}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(lightPayload),
    });
    if (!res.ok) throw new Error(`Firebase PUT failed (${res.status})`);
    return;
  }

  if (config.provider === 'supabase') {
    const res = await fetch(`${cleanUrl}/rest/v1/family_sync?on_conflict=room_id`, {
      method: 'POST',
      headers: {
        apikey: config.apiKey.trim(),
        Authorization: `Bearer ${config.apiKey.trim()}`,
        'x-room-id': config.roomId.trim(),
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        room_id: config.roomId.trim(),
        payload: lightPayload,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!res.ok) throw new Error(`Supabase UPSERT failed (${res.status})`);
  }
}
