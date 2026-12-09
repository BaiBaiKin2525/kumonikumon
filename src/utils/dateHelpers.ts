const WEEKDAYS_JA = ['月', '火', '水', '木', '金', '土', '日'] as const;

export function getDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function addDays(dateKey: string, days: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + days);
  return getDateKey(dt);
}

/**
 * Returns the YYYY-MM-DD key of the Monday starting the ISO-style Mon..Sun week containing `date`.
 */
export function getWeekKey(date: Date = new Date()): string {
  const dt = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = dt.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMonday);
  return getDateKey(dt);
}

export function getWeekKeyFromDateKey(dateKey: string): string {
  return getWeekKey(parseDateKey(dateKey));
}

export function shiftWeekKey(mondayKey: string, deltaWeeks: number): string {
  return addDays(mondayKey, deltaWeeks * 7);
}

export function getWeekDateKeys(mondayKey: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(mondayKey, i));
}

export function formatShortMonthDay(dateKey: string): string {
  const [, m, d] = dateKey.split('-').map(Number);
  return `${m}/${d}`;
}

export function formatWeekRangeLabel(mondayKey: string): string {
  const sundayKey = addDays(mondayKey, 6);
  const [y] = mondayKey.split('-');
  return `${y}年 ${formatShortMonthDay(mondayKey)}(月) 〜 ${formatShortMonthDay(sundayKey)}(日)`;
}

export function getWeekdayLabelJa(indexFromMonday: number): string {
  return WEEKDAYS_JA[indexFromMonday] ?? '';
}

export function formatTimeMmSs(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const min = Math.floor(s / 60);
  const sec = s % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}
