import { ALL_STEPS } from '../curriculum';
import { DAILY_DRILL_GOAL, PROBLEMS_PER_SET } from '../types/curriculum';
import { AppData, AppSettings, ChildProfile, DailyActivity, StepProgress } from '../types/storage';
import {
  addDays,
  getDateKey,
  getWeekDateKeys,
  getWeekKey,
  parseDateKey,
} from './dateHelpers';

export const STORAGE_KEY = 'sansu_step_app_v1';
const IDB_NAME = 'sansu_step_idb';
const IDB_STORE = 'kv';
const IDB_KEY = 'app_data';
const CACHE_NAME = 'sansu-step-cache-v1';
const CACHE_URL = '/__sansu_app_data__.json';

const AVATAR_LIST = ['🦊', '🐰', '🐻', '🦁', '🐼', '🐨', '🐯', '🐸'];
const GRADE_LIST = ['年長', '小1', '小2', '小3', '小4', '小5', '小6', '1歳'];
const EPOCH_DATE = new Date(2026, 0, 1, 0, 0, 0, 0);

export interface FixedProfileSpec {
  id: string;
  name: string;
  avatar: string;
  gradeLabel: string;
  defaultStepId: string;
  legacyDefaultStepId: string;
}

export const FIXED_PROFILES_SPEC: readonly FixedProfileSpec[] = [
  {
    id: 'child-1',
    name: '光希',
    avatar: '🦊',
    gradeLabel: '小2',
    defaultStepId: 'B-1',
    legacyDefaultStepId: 'C-1',
  },
  {
    id: 'child-2',
    name: '将生',
    avatar: '🐰',
    gradeLabel: '年長',
    defaultStepId: 'A-1',
    legacyDefaultStepId: 'A-1',
  },
  {
    id: 'child-3',
    name: '環',
    avatar: '🐻',
    gradeLabel: '1歳',
    defaultStepId: 'A-1',
    legacyDefaultStepId: 'G-1',
  },
];

export function enforceFixedProfiles(profiles: ChildProfile[] | undefined): ChildProfile[] {
  const byId = new Map<string, ChildProfile>();
  for (const p of profiles ?? []) {
    byId.set(p.id, p);
  }
  const nowIso = new Date().toISOString();

  return FIXED_PROFILES_SPEC.map((spec) => {
    const existing = byId.get(spec.id);
    if (!existing) {
      return {
        id: spec.id,
        name: spec.name,
        avatar: spec.avatar,
        gradeLabel: spec.gradeLabel,
        currentStepId: spec.defaultStepId,
        points: 0,
        totalEarnedPoints: 0,
        pointLedger: [],
        stepProgress: {},
        weakPool: {},
        dailyHistory: {},
        recentAttemptLogs: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    }

    const totalSets = Object.values(existing.stepProgress || {}).reduce(
      (sum, sp) => sum + (sp.totalSets || 0),
      0
    );
    const shouldMigrateStep =
      totalSets === 0 && existing.currentStepId === spec.legacyDefaultStepId;

    return {
      ...existing,
      id: spec.id,
      name: spec.name,
      avatar: spec.avatar,
      gradeLabel: spec.gradeLabel,
      currentStepId: shouldMigrateStep ? spec.defaultStepId : existing.currentStepId || spec.defaultStepId,
    };
  });
}

export interface StorageHealth {
  localStorageOk: boolean;
  indexedDbOk: boolean;
  cacheStorageOk: boolean;
  persistedGranted: boolean;
  hydratedFrom: 'localStorage' | 'indexedDB' | 'cacheStorage' | 'urlHash' | 'default';
}

export function scoreAppData(data: AppData | null): number {
  if (!data || !Array.isArray(data.profiles) || data.profiles.length === 0) return -1;
  let totalProblems = 0;
  let totalPoints = 0;
  let totalSets = 0;
  for (const p of data.profiles) {
    totalPoints += p.totalEarnedPoints || p.points || 0;
    for (const d of Object.values(p.dailyHistory || {})) {
      totalProblems += d.problemsSolved || 0;
      totalSets += d.setsCompleted || 0;
    }
    for (const sp of Object.values(p.stepProgress || {})) {
      totalSets += sp.totalSets || 0;
    }
  }
  return totalProblems * 100000 + totalSets * 5000 + totalPoints * 100 + (data.revision ?? 0);
}

// ---------- IndexedDB helpers ----------
function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readFromIdb(): Promise<AppData | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val && typeof val === 'object' ? (val as AppData) : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeToIdb(data: AppData): Promise<boolean> {
  const db = await openIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(data, IDB_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

// ---------- CacheStorage helpers ----------
async function readFromCache(): Promise<AppData | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(CACHE_NAME);
    const res = await cache.match(CACHE_URL);
    if (!res) return null;
    const parsed = (await res.json()) as AppData;
    return parsed && Array.isArray(parsed.profiles) ? parsed : null;
  } catch {
    return null;
  }
}

async function writeToCache(data: AppData): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(
      CACHE_URL,
      new Response(JSON.stringify(data), {
        headers: { 'Content-Type': 'application/json' },
      })
    );
    return true;
  } catch {
    return false;
  }
}

// ---------- Compact URL Hash Snapshot (#s=...) ----------
interface CompactProfileSnapshot {
  i: string; // id
  n: string; // name
  a: number; // avatarIdx
  g: number; // gradeIdx
  s: number; // currentStepIdx
  p: number; // points
  c: number; // clears on current step
  d: Record<string, [number, number]>; // recent 14 days dateKey -> [sets, stickers]
  m: number[]; // mastered step indices
}

interface CompactUrlSnapshot {
  v: 1;
  r: number;
  ap: string; // activeProfileId
  sr: 0 | 1; // stickerRule
  im: 0 | 1; // inputMode
  pr: CompactProfileSnapshot[];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeCompactUrlSnapshot(data: AppData): string {
  const snap: CompactUrlSnapshot = {
    v: 1,
    r: data.revision ?? 1,
    ap: data.activeProfileId,
    sr: data.settings.stickerRule === 'all_5_required' ? 1 : 0,
    im: data.settings.inputMode === 'handwriting' ? 1 : 0,
    pr: data.profiles.map((prof) => {
      const stepIdx = Math.max(0, ALL_STEPS.findIndex((st) => st.id === prof.currentStepId));
      const curProg = prof.stepProgress[prof.currentStepId];
      const recentDaily: Record<string, [number, number]> = {};
      const sortedDates = Object.keys(prof.dailyHistory).sort().slice(-14);
      for (const dk of sortedDates) {
        const act = prof.dailyHistory[dk];
        if (act.setsCompleted > 0 || act.stickersEarned > 0) {
          recentDaily[dk] = [act.setsCompleted, act.stickersEarned];
        }
      }
      const mastered: number[] = [];
      for (let idx = 0; idx < ALL_STEPS.length; idx++) {
        const st = ALL_STEPS[idx];
        const sp = prof.stepProgress[st.id];
        if (sp && sp.qualifiedClears >= st.requiredClears) {
          mastered.push(idx);
        }
      }
      return {
        i: prof.id,
        n: prof.name,
        a: Math.max(0, AVATAR_LIST.indexOf(prof.avatar)),
        g: Math.max(0, GRADE_LIST.indexOf(prof.gradeLabel)),
        s: stepIdx,
        p: prof.points,
        c: curProg?.qualifiedClears ?? 0,
        d: recentDaily,
        m: mastered,
      };
    }),
  };
  return toBase64Url(JSON.stringify(snap));
}

export function decodeCompactUrlSnapshot(encoded: string): AppData | null {
  try {
    const raw = fromBase64Url(encoded.trim());
    const snap = JSON.parse(raw) as CompactUrlSnapshot;
    if (!snap || snap.v !== 1 || !Array.isArray(snap.pr) || snap.pr.length === 0) return null;

    const profiles: ChildProfile[] = snap.pr.map((cp) => {
      const currentStep = ALL_STEPS[cp.s] ?? ALL_STEPS[0];
      const stepProgress: Record<string, StepProgress> = {};
      for (const mIdx of cp.m || []) {
        const st = ALL_STEPS[mIdx];
        if (!st) continue;
        stepProgress[st.id] = {
          stepId: st.id,
          totalSets: st.requiredClears,
          qualifiedClears: st.requiredClears,
          totalQuestions: st.requiredClears * PROBLEMS_PER_SET,
          totalFirstTryCorrect: st.requiredClears * PROBLEMS_PER_SET,
          totalElapsedSec: st.requiredClears * st.targetTimeSec,
          bestTimeSec: st.targetTimeSec,
          bestAccuracy: 100,
          lastPracticedAt: new Date().toISOString(),
        };
      }
      if (cp.c > 0) {
        stepProgress[currentStep.id] = {
          stepId: currentStep.id,
          totalSets: Math.max(cp.c, stepProgress[currentStep.id]?.totalSets ?? 0),
          qualifiedClears: cp.c,
          totalQuestions: cp.c * PROBLEMS_PER_SET,
          totalFirstTryCorrect: cp.c * PROBLEMS_PER_SET,
          totalElapsedSec: cp.c * currentStep.targetTimeSec,
          bestTimeSec: currentStep.targetTimeSec,
          bestAccuracy: 100,
          lastPracticedAt: new Date().toISOString(),
        };
      }

      const dailyHistory: Record<string, DailyActivity> = {};
      for (const [dk, pair] of Object.entries(cp.d || {})) {
        dailyHistory[dk] = {
          dateKey: dk,
          setsCompleted: pair[0] ?? 0,
          problemsSolved: (pair[0] ?? 0) * PROBLEMS_PER_SET,
          stickersEarned: pair[1] ?? 0,
        };
      }

      return {
        id: cp.i,
        name: cp.n,
        avatar: AVATAR_LIST[cp.a] ?? AVATAR_LIST[0],
        gradeLabel: GRADE_LIST[cp.g] ?? GRADE_LIST[2],
        currentStepId: currentStep.id,
        points: cp.p ?? 0,
        totalEarnedPoints: cp.p ?? 0,
        pointLedger: [],
        stepProgress,
        weakPool: {},
        dailyHistory,
        recentAttemptLogs: [],
        createdAt: new Date().toISOString(),
      };
    });

    const fixedProfiles = enforceFixedProfiles(profiles);
    return {
      version: 1,
      revision: snap.r ?? 1,
      updatedAt: new Date().toISOString(),
      activeProfileId: fixedProfiles.some((p) => p.id === snap.ap) ? snap.ap : fixedProfiles[0].id,
      profiles: fixedProfiles,
      settings: {
        stickerRule: snap.sr === 1 ? 'all_5_required' : 'per_set_up_to_5',
        inputMode: snap.im === 1 ? 'handwriting' : 'numpad',
        showTimerDuringDrill: true,
        soundEnabled: true,
      },
    };
  } catch {
    return null;
  }
}

function readFromUrl(): AppData | null {
  if (typeof window === 'undefined') return null;
  try {
    const hash = window.location.hash || '';
    const mHash = hash.match(/[#&]s=([A-Za-z0-9_-]+)/);
    if (mHash?.[1]) return decodeCompactUrlSnapshot(mHash[1]);
    const params = new URLSearchParams(window.location.search);
    const q = params.get('s');
    if (q) return decodeCompactUrlSnapshot(q);
    return null;
  } catch {
    return null;
  }
}

export function buildBookmarkUrl(data: AppData): string {
  const encoded = encodeCompactUrlSnapshot(data);
  if (typeof window === 'undefined') return `#s=${encoded}`;
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#s=${encoded}`;
}

export function syncUrlHash(data: AppData): void {
  if (typeof window === 'undefined') return;
  try {
    const encoded = encodeCompactUrlSnapshot(data);
    window.history.replaceState(null, '', `#s=${encoded}`);
  } catch {
    // Ignore history API restriction
  }
}

export async function saveAppDataMultiLayer(data: AppData): Promise<Partial<StorageHealth>> {
  let localStorageOk = false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    localStorageOk = true;
  } catch {
    localStorageOk = false;
  }

  syncUrlHash(data);

  const [indexedDbOk, cacheStorageOk] = await Promise.all([
    writeToIdb(data),
    writeToCache(data),
  ]);

  return { localStorageOk, indexedDbOk, cacheStorageOk };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function hydrateBestAppData(fallback: AppData): Promise<{
  data: AppData;
  health: StorageHealth;
}> {
  let lsData: AppData | null = null;
  let localStorageOk = false;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    localStorageOk = true;
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
        lsData = parsed;
      }
    }
  } catch {
    localStorageOk = false;
  }

  const [idbData, cacheData, persistedGranted] = await Promise.all([
    readFromIdb(),
    readFromCache(),
    requestPersistentStorage(),
  ]);
  const urlData = readFromUrl();

  const candidates: { source: StorageHealth['hydratedFrom']; data: AppData | null }[] = [
    { source: 'localStorage', data: lsData },
    { source: 'indexedDB', data: idbData },
    { source: 'cacheStorage', data: cacheData },
    { source: 'urlHash', data: urlData },
  ];

  let best: { source: StorageHealth['hydratedFrom']; data: AppData } = {
    source: 'default',
    data: fallback,
  };
  let bestScore = -1;

  for (const c of candidates) {
    const s = scoreAppData(c.data);
    if (c.data && s > bestScore) {
      bestScore = s;
      best = { source: c.source, data: c.data };
    }
  }

  // Ensure fixed 3 sibling profiles and settings defaults exist on migrated saves
  const fixedProfiles = enforceFixedProfiles(best.data.profiles);
  const normalizedData: AppData = {
    ...best.data,
    activeProfileId: fixedProfiles.some((p) => p.id === best.data.activeProfileId)
      ? best.data.activeProfileId
      : fixedProfiles[0].id,
    profiles: fixedProfiles,
    settings: {
      stickerRule: best.data.settings?.stickerRule ?? 'per_set_up_to_5',
      inputMode: best.data.settings?.inputMode ?? 'numpad',
      showTimerDuringDrill: best.data.settings?.showTimerDuringDrill ?? true,
      soundEnabled: best.data.settings?.soundEnabled ?? true,
      cloudSync: best.data.settings?.cloudSync,
    },
  };

  // Re-heal all storage engines if we recovered from one
  if (best.source !== 'default') {
    const saveStatus = await saveAppDataMultiLayer(normalizedData);
    return {
      data: normalizedData,
      health: {
        localStorageOk: saveStatus.localStorageOk ?? localStorageOk,
        indexedDbOk: saveStatus.indexedDbOk ?? idbData !== null,
        cacheStorageOk: saveStatus.cacheStorageOk ?? cacheData !== null,
        persistedGranted,
        hydratedFrom: best.source,
      },
    };
  }

  return {
    data: normalizedData,
    health: {
      localStorageOk,
      indexedDbOk: typeof indexedDB !== 'undefined',
      cacheStorageOk: typeof caches !== 'undefined',
      persistedGranted,
      hydratedFrom: 'default',
    },
  };
}

// ---------- 20-Digit Numeric Transfer Code (64-bit BigInt + CRC6) ----------
function crc6(val58: bigint): bigint {
  // Polynomial x^6 + x + 1 (0x43)
  let rem = 0n;
  for (let i = 57; i >= 0; i--) {
    const bit = (val58 >> BigInt(i)) & 1n;
    const msb = (rem >> 5n) & 1n;
    rem = ((rem << 1n) & 0x3fn) | bit;
    if (msb === 1n) rem ^= 0x03n;
  }
  return rem & 0x3fn;
}

function dayOffsetFromDateKey(dateKey: string): number {
  const dt = parseDateKey(dateKey);
  const diffMs = dt.getTime() - EPOCH_DATE.getTime();
  return Math.max(0, Math.min(2047, Math.floor(diffMs / 86400000)));
}

function dateKeyFromDayOffset(offset: number): string {
  const dt = new Date(EPOCH_DATE.getTime());
  dt.setDate(dt.getDate() + offset);
  return getDateKey(dt);
}

export interface DecodedTransferCode {
  avatar: string;
  gradeLabel: string;
  stepId: string;
  stepIdx: number;
  clears: number;
  points: number;
  dateKey: string;
  todaySets: number;
  priorWeekStickers: number;
  streakDays: number;
}

export function formatTransferCode(rawDigits: string): string {
  const clean = rawDigits.replace(/\D/g, '').slice(0, 20).padStart(20, '0');
  return `${clean.slice(0, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 16)}-${clean.slice(16, 20)}`;
}

export function encodeTransferCode(
  profile: ChildProfile,
  todayKey: string = getDateKey(),
  streakDays: number = 0
): string {
  const version = 2n;
  const avatarIdx = BigInt(Math.max(0, AVATAR_LIST.indexOf(profile.avatar)) & 0x7);
  const gradeIdx = BigInt(Math.max(0, GRADE_LIST.indexOf(profile.gradeLabel)) & 0x7);
  const stepIdxNum = Math.max(0, ALL_STEPS.findIndex((s) => s.id === profile.currentStepId));
  const stepIdx = BigInt(Math.min(127, stepIdxNum));
  const clears = BigInt(Math.min(3, profile.stepProgress[profile.currentStepId]?.qualifiedClears ?? 0));
  const points = BigInt(Math.min(16383, Math.max(0, profile.points)));
  const dayOffset = BigInt(Math.min(1023, dayOffsetFromDateKey(todayKey)));
  const todaySets = BigInt(Math.min(7, profile.dailyHistory[todayKey]?.setsCompleted ?? 0));

  // Compute stickers earned earlier in the same Mon-Sun week (excluding today)
  const weekKey = getWeekKey(parseDateKey(todayKey));
  const weekDays = getWeekDateKeys(weekKey);
  let priorSum = 0;
  for (const dk of weekDays) {
    if (dk < todayKey) {
      priorSum += profile.dailyHistory[dk]?.stickersEarned ?? 0;
    }
  }
  const priorWeekStickers = BigInt(Math.min(35, priorSum));
  const streak = BigInt(Math.min(255, Math.max(0, streakDays)));

  // Pack 58 payload bits (v2: 7-bit stepIdx supports up to 128 steps, 10-bit dayOffset)
  let payload = 0n;
  payload = (payload << 2n) | version;
  payload = (payload << 3n) | avatarIdx;
  payload = (payload << 3n) | gradeIdx;
  payload = (payload << 7n) | stepIdx;
  payload = (payload << 2n) | clears;
  payload = (payload << 14n) | points;
  payload = (payload << 10n) | dayOffset;
  payload = (payload << 3n) | todaySets;
  payload = (payload << 6n) | priorWeekStickers;
  payload = (payload << 8n) | streak;

  const check = crc6(payload);
  const full64 = (payload << 6n) | check;
  const digits = full64.toString(10).padStart(20, '0');
  return formatTransferCode(digits);
}

export function decodeTransferCode(rawCode: string): DecodedTransferCode | null {
  const clean = rawCode.replace(/\D/g, '');
  if (clean.length !== 20) return null;
  try {
    const full64 = BigInt(clean);
    if (full64 < 0n || full64 > 0xffffffffffffffffn) return null;

    const check = full64 & 0x3fn;
    const payload = full64 >> 6n;
    if (crc6(payload) !== check) return null;

    const version = Number((payload >> 56n) & 0x3n);
    const avatarIdx = Number((payload >> 53n) & 0x7n);
    const gradeIdx = Number((payload >> 50n) & 0x7n);
    const streak = Number(payload & 0xffn);
    const priorWeekStickers = Number((payload >> 8n) & 0x3fn);
    const todaySets = Number((payload >> 14n) & 0x7n);

    let dayOffset: number;
    let points: number;
    let clears: number;
    let stepIdx: number;

    if (version === 2) {
      dayOffset = Number((payload >> 17n) & 0x3ffn);
      points = Number((payload >> 27n) & 0x3fffn);
      clears = Number((payload >> 41n) & 0x3n);
      stepIdx = Number((payload >> 43n) & 0x7fn);
    } else if (version === 1) {
      dayOffset = Number((payload >> 17n) & 0x7ffn);
      points = Number((payload >> 28n) & 0x3fffn);
      clears = Number((payload >> 42n) & 0x3n);
      stepIdx = Number((payload >> 44n) & 0x3fn);
    } else {
      return null;
    }

    if (stepIdx >= ALL_STEPS.length || gradeIdx >= GRADE_LIST.length) {
      return null;
    }

    return {
      avatar: AVATAR_LIST[avatarIdx] ?? AVATAR_LIST[0],
      gradeLabel: GRADE_LIST[gradeIdx] ?? GRADE_LIST[2],
      stepId: ALL_STEPS[stepIdx].id,
      stepIdx,
      clears,
      points,
      dateKey: dateKeyFromDayOffset(dayOffset),
      todaySets,
      priorWeekStickers,
      streakDays: streak,
    };
  } catch {
    return null;
  }
}

export function applyTransferCodeToProfile(
  profile: ChildProfile,
  decoded: DecodedTransferCode,
  settings: AppSettings
): ChildProfile {
  const nextStepProgress: Record<string, StepProgress> = { ...profile.stepProgress };
  const nowIso = new Date().toISOString();

  // Mark steps prior to currentStepIdx as mastered
  for (let i = 0; i < decoded.stepIdx; i++) {
    const st = ALL_STEPS[i];
    if (!nextStepProgress[st.id] || nextStepProgress[st.id].qualifiedClears < st.requiredClears) {
      nextStepProgress[st.id] = {
        stepId: st.id,
        totalSets: Math.max(st.requiredClears, nextStepProgress[st.id]?.totalSets ?? 0),
        qualifiedClears: st.requiredClears,
        totalQuestions: st.requiredClears * PROBLEMS_PER_SET,
        totalFirstTryCorrect: st.requiredClears * PROBLEMS_PER_SET,
        totalElapsedSec: st.requiredClears * st.targetTimeSec,
        bestTimeSec: nextStepProgress[st.id]?.bestTimeSec ?? st.targetTimeSec,
        bestAccuracy: 100,
        lastPracticedAt: nowIso,
      };
    }
  }

  // Set clears on current step
  const curStep = ALL_STEPS[decoded.stepIdx] ?? ALL_STEPS[0];
  if (decoded.clears > 0) {
    nextStepProgress[curStep.id] = {
      stepId: curStep.id,
      totalSets: Math.max(decoded.clears, nextStepProgress[curStep.id]?.totalSets ?? 0),
      qualifiedClears: decoded.clears,
      totalQuestions: Math.max(decoded.clears * PROBLEMS_PER_SET, nextStepProgress[curStep.id]?.totalQuestions ?? 0),
      totalFirstTryCorrect: Math.max(
        decoded.clears * PROBLEMS_PER_SET,
        nextStepProgress[curStep.id]?.totalFirstTryCorrect ?? 0
      ),
      totalElapsedSec: Math.max(
        decoded.clears * curStep.targetTimeSec,
        nextStepProgress[curStep.id]?.totalElapsedSec ?? 0
      ),
      bestTimeSec: nextStepProgress[curStep.id]?.bestTimeSec ?? curStep.targetTimeSec,
      bestAccuracy: Math.max(95, nextStepProgress[curStep.id]?.bestAccuracy ?? 0),
      lastPracticedAt: nowIso,
    };
  }

  // Restore dailyHistory for decoded date, earlier days in same week, and streak continuity
  const nextDaily: Record<string, DailyActivity> = { ...profile.dailyHistory };
  const todayStickers =
    settings.stickerRule === 'all_5_required'
      ? decoded.todaySets >= DAILY_DRILL_GOAL
        ? 5
        : 0
      : Math.min(5, decoded.todaySets);

  if (decoded.todaySets > 0) {
    nextDaily[decoded.dateKey] = {
      dateKey: decoded.dateKey,
      setsCompleted: decoded.todaySets,
      problemsSolved: decoded.todaySets * PROBLEMS_PER_SET,
      stickersEarned: todayStickers,
    };
  }

  // Distribute priorWeekStickers across earlier days of the same week
  const weekKey = getWeekKey(parseDateKey(decoded.dateKey));
  const priorWeekDays = getWeekDateKeys(weekKey).filter((dk) => dk < decoded.dateKey).reverse();
  let remainingStickers = decoded.priorWeekStickers;
  for (const dk of priorWeekDays) {
    if (remainingStickers <= 0) break;
    const give = Math.min(5, remainingStickers);
    nextDaily[dk] = {
      dateKey: dk,
      setsCompleted: Math.max(give, nextDaily[dk]?.setsCompleted ?? 0),
      problemsSolved: Math.max(give * PROBLEMS_PER_SET, nextDaily[dk]?.problemsSolved ?? 0),
      stickersEarned: give,
    };
    remainingStickers -= give;
  }

  // Ensure streakDays is reflected
  const streakStart = decoded.todaySets > 0 ? decoded.dateKey : addDays(decoded.dateKey, -1);
  for (let i = 0; i < decoded.streakDays; i++) {
    const dk = addDays(streakStart, -i);
    if (!nextDaily[dk] || nextDaily[dk].setsCompleted === 0) {
      nextDaily[dk] = {
        dateKey: dk,
        setsCompleted: 1,
        problemsSolved: PROBLEMS_PER_SET,
        stickersEarned: nextDaily[dk]?.stickersEarned ?? 0,
      };
    }
  }

  return {
    ...profile,
    avatar: decoded.avatar,
    gradeLabel: decoded.gradeLabel,
    currentStepId: decoded.stepId,
    points: decoded.points,
    totalEarnedPoints: Math.max(profile.totalEarnedPoints, decoded.points),
    stepProgress: nextStepProgress,
    dailyHistory: nextDaily,
  };
}
