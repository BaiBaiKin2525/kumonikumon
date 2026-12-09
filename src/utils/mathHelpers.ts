import { AnswerType, AnswerValue } from '../types/curriculum';

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x === 0 ? 1 : x;
}

export function lcm(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return Math.abs((a * b) / gcd(a, b));
}

export function reduceFrac(num: number, den: number): { num: number; den: number } {
  if (den === 0) throw new Error('Denominator cannot be 0');
  const sign = den < 0 ? -1 : 1;
  const n = num * sign;
  const d = Math.abs(den);
  const g = gcd(n, d);
  return { num: n / g, den: d / g };
}

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Formats an integer scaled by 10^decimals into a normalized decimal string without float drift.
 * E.g. formatScaledDecimal(1250, 2) -> "12.5", formatScaledDecimal(300, 2) -> "3"
 */
export function formatScaledDecimal(intVal: number, decimals: number): string {
  if (decimals <= 0) return String(Math.trunc(intVal));
  const sign = intVal < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(intVal));
  const str = String(abs).padStart(decimals + 1, '0');
  const intPart = str.slice(0, str.length - decimals);
  let fracPart = str.slice(str.length - decimals).replace(/0+$/, '');
  if (!fracPart) return `${sign}${intPart}`;
  return `${sign}${intPart}.${fracPart}`;
}

export function normalizeDecimalString(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned || cleaned === '.' || cleaned === '-') return null;
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
    // Allow leading dot like ".5"
    if (/^\.\d+$/.test(cleaned)) {
      return normalizeDecimalString('0' + cleaned);
    }
    return null;
  }
  const neg = cleaned.startsWith('-');
  const unsigned = neg ? cleaned.slice(1) : cleaned;
  const [rawInt, rawFrac = ''] = unsigned.split('.');
  const intPart = rawInt.replace(/^0+(?=\d)/, '');
  const fracPart = rawFrac.replace(/0+$/, '');
  const body = fracPart ? `${intPart}.${fracPart}` : intPart;
  if (body === '0') return '0';
  return neg ? `-${body}` : body;
}

export interface UserAnswerFields {
  primary: string; // integer, decimal, quotient, or numerator
  secondary: string; // remainder or denominator
}

export interface EvaluationResult {
  status: 'correct' | 'unreduced' | 'wrong' | 'incomplete';
  formattedUserAnswer: string;
}

export function formatExpectedAnswer(answer: AnswerValue): string {
  switch (answer.type) {
    case 'integer':
      return String(answer.value);
    case 'decimal':
      return answer.value;
    case 'division_rem':
      return `${answer.quotient} あまり ${answer.remainder}`;
    case 'fraction':
      return answer.den === 1 ? String(answer.num) : `${answer.num}/${answer.den}`;
  }
}

export function evaluateUserInput(
  answerType: AnswerType,
  fields: UserAnswerFields,
  expected: AnswerValue
): EvaluationResult {
  if (answerType === 'integer' && expected.type === 'integer') {
    const trimmed = fields.primary.trim();
    if (!trimmed || !/^-?\d+$/.test(trimmed)) {
      return { status: 'incomplete', formattedUserAnswer: trimmed };
    }
    const parsed = Number(trimmed);
    return {
      status: parsed === expected.value ? 'correct' : 'wrong',
      formattedUserAnswer: String(parsed),
    };
  }

  if (answerType === 'decimal' && expected.type === 'decimal') {
    const normalized = normalizeDecimalString(fields.primary);
    if (normalized === null) {
      return { status: 'incomplete', formattedUserAnswer: fields.primary.trim() };
    }
    return {
      status: normalized === expected.value ? 'correct' : 'wrong',
      formattedUserAnswer: normalized,
    };
  }

  if (answerType === 'division_rem' && expected.type === 'division_rem') {
    const qRaw = fields.primary.trim();
    const rRaw = fields.secondary.trim();
    if (!qRaw || !rRaw || !/^\d+$/.test(qRaw) || !/^\d+$/.test(rRaw)) {
      return { status: 'incomplete', formattedUserAnswer: `${qRaw} あまり ${rRaw}` };
    }
    const q = Number(qRaw);
    const r = Number(rRaw);
    const ok = q === expected.quotient && r === expected.remainder;
    return {
      status: ok ? 'correct' : 'wrong',
      formattedUserAnswer: `${q} あまり ${r}`,
    };
  }

  if (answerType === 'fraction' && expected.type === 'fraction') {
    const nRaw = fields.primary.trim();
    const dRaw = fields.secondary.trim();
    if (!nRaw || !dRaw || !/^\d+$/.test(nRaw) || !/^\d+$/.test(dRaw)) {
      return { status: 'incomplete', formattedUserAnswer: `${nRaw}/${dRaw}` };
    }
    const uNum = Number(nRaw);
    const uDen = Number(dRaw);
    if (uDen === 0) {
      return { status: 'wrong', formattedUserAnswer: `${uNum}/${uDen}` };
    }
    if (uNum === expected.num && uDen === expected.den) {
      return { status: 'correct', formattedUserAnswer: `${uNum}/${uDen}` };
    }
    // Check if mathematically equivalent but unreduced
    if (uNum * expected.den === expected.num * uDen) {
      return { status: 'unreduced', formattedUserAnswer: `${uNum}/${uDen}` };
    }
    return { status: 'wrong', formattedUserAnswer: `${uNum}/${uDen}` };
  }

  return { status: 'wrong', formattedUserAnswer: fields.primary };
}
