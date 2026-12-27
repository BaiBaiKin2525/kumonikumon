import { MathToken, Problem, StageDef, StageId } from '../../types/curriculum';
import { formatScaledDecimal, gcd, lcm, pick, randInt, reduceFrac } from '../../utils/mathHelpers';

let seq = 0;
function uid(stepId: string): string {
  seq += 1;
  return `${stepId}-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 6)}`;
}

function t(text: string): MathToken {
  return { kind: 'text', text };
}

function frac(num: number, den: number, whole?: number): MathToken {
  return whole !== undefined ? { kind: 'frac', whole, num, den } : { kind: 'frac', num, den };
}

function box(): MathToken {
  return { kind: 'box' };
}

function makeDecimalProblem(
  stepId: string,
  stageId: StageId,
  promptText: string,
  valueStr: string,
  skillTags: string[],
  tokens?: MathToken[],
  hint?: string
): Problem {
  return {
    id: uid(stepId),
    stepId,
    stageId,
    signature: promptText,
    tokens: tokens ?? [t(`${promptText} =`)],
    promptText,
    answerType: 'decimal',
    answer: { type: 'decimal', value: valueStr },
    skillTags,
    hint,
  };
}

function makeIntProblem(
  stepId: string,
  stageId: StageId,
  promptText: string,
  value: number,
  skillTags: string[],
  tokens?: MathToken[],
  hint?: string,
  autoShowHint?: boolean
): Problem {
  return {
    id: uid(stepId),
    stepId,
    stageId,
    signature: promptText,
    tokens: tokens ?? [t(`${promptText} =`)],
    promptText,
    answerType: 'integer',
    answer: { type: 'integer', value },
    skillTags,
    hint,
    autoShowHint,
  };
}

function makeFracProblem(
  stepId: string,
  stageId: StageId,
  signature: string,
  tokens: MathToken[],
  promptText: string,
  num: number,
  den: number,
  skillTags: string[],
  hint?: string,
  autoShowHint?: boolean
): Problem {
  const r = reduceFrac(num, den);
  return {
    id: uid(stepId),
    stepId,
    stageId,
    signature,
    tokens,
    promptText,
    answerType: 'fraction',
    answer: { type: 'fraction', num: r.num, den: r.den },
    skillTags,
    hint,
    autoShowHint,
  };
}

export const STAGES_F_TO_J: StageDef[] = [
  {
    id: 'F',
    name: 'Stage F：小数の計算',
    subtitle: '小数点の位置に気をつけて 四則計算をマスター',
    gradeHint: '小4〜小5',
    color: '#0284c7',
    steps: [
      {
        id: 'F-1',
        stageId: 'F',
        order: 1,
        title: '小数のたし算・ひき算（第1位）',
        shortTitle: '小数±小数①',
        description: '小数点をそろえて 計算しよう',
        exampleText: '2.7 + 1.8 = 4.5',
        answerType: 'decimal',
        targetTimeSec: 140,
        requiredClears: 3,
        skillTags: ['dec_add_1', 'dec_sub_1'],
        generate: () => {
          const nonMult10 = () => {
            let n = randInt(11, 98);
            if (n % 10 === 0) n += randInt(1, 9);
            return n;
          };
          if (Math.random() < 0.5) {
            const a = nonMult10();
            const b = nonMult10();
            const aS = formatScaledDecimal(a, 1);
            const bS = formatScaledDecimal(b, 1);
            return makeDecimalProblem('F-1', 'F', `${aS} + ${bS}`, formatScaledDecimal(a + b, 1), ['dec_add_1']);
          }
          let a = nonMult10();
          let b = nonMult10();
          if (a <= b) {
            a = randInt(45, 99);
            if (a % 10 === 0) a += 1;
            b = randInt(11, a - 5);
            if (b % 10 === 0) b -= 1;
          }
          return makeDecimalProblem(
            'F-1',
            'F',
            `${formatScaledDecimal(a, 1)} − ${formatScaledDecimal(b, 1)}`,
            formatScaledDecimal(a - b, 1),
            ['dec_sub_1']
          );
        },
      },
      {
        id: 'F-2',
        stageId: 'F',
        order: 2,
        title: '小数のたし算・ひき算（桁ちがい）',
        shortTitle: '小数±小数②',
        description: '0.1の位と 0.01の位を 正しくそろえよう',
        exampleText: '4.2 − 1.75 = 2.45',
        answerType: 'decimal',
        targetTimeSec: 190,
        requiredClears: 3,
        skillTags: ['dec_add_2', 'dec_sub_2'],
        generate: () => {
          const twoDec = () => {
            let n = randInt(105, 895);
            if (n % 10 === 0) n += randInt(1, 9);
            return n;
          };
          const oneDec = () => {
            let n = randInt(11, 79);
            if (n % 10 === 0) n += 3;
            return n * 10;
          };
          if (Math.random() < 0.5) {
            const a = Math.random() < 0.5 ? twoDec() : oneDec();
            const b = a % 10 === 0 ? twoDec() : oneDec();
            return makeDecimalProblem(
              'F-2',
              'F',
              `${formatScaledDecimal(a, 2)} + ${formatScaledDecimal(b, 2)}`,
              formatScaledDecimal(a + b, 2),
              ['dec_add_2']
            );
          }
          let a = Math.random() < 0.5 ? oneDec() : twoDec();
          let b = a % 10 === 0 ? twoDec() : oneDec();
          if (a <= b) {
            a = Math.max(a, b) + 120;
          }
          return makeDecimalProblem(
            'F-2',
            'F',
            `${formatScaledDecimal(a, 2)} − ${formatScaledDecimal(b, 2)}`,
            formatScaledDecimal(a - b, 2),
            ['dec_sub_2']
          );
        },
      },
      {
        id: 'F-3',
        stageId: 'F',
        order: 3,
        title: '小数 × 整数',
        shortTitle: '小数×整数',
        description: 'かけたあとの 小数点の位置に注意しよう',
        exampleText: '2.4 × 7 = 16.8',
        answerType: 'decimal',
        targetTimeSec: 180,
        requiredClears: 3,
        skillTags: ['dec_mul_int'],
        generate: () => {
          const useTwoDec = Math.random() < 0.35;
          if (useTwoDec) {
            let a = randInt(105, 495);
            if (a % 10 === 0) a += 4;
            const b = randInt(2, 9);
            return makeDecimalProblem(
              'F-3',
              'F',
              `${formatScaledDecimal(a, 2)} × ${b}`,
              formatScaledDecimal(a * b, 2),
              ['dec_mul_int']
            );
          }
          let a = randInt(11, 89);
          if (a % 10 === 0) a += 3;
          const b = randInt(2, 16);
          return makeDecimalProblem(
            'F-3',
            'F',
            `${formatScaledDecimal(a, 1)} × ${b}`,
            formatScaledDecimal(a * b, 1),
            ['dec_mul_int']
          );
        },
      },
      {
        id: 'F-4',
        stageId: 'F',
        order: 4,
        title: '小数 × 小数',
        shortTitle: '小数×小数',
        description: '小数点より下の けた数を合わせてずらそう',
        exampleText: '1.6 × 0.4 = 0.64',
        answerType: 'decimal',
        targetTimeSec: 230,
        requiredClears: 3,
        skillTags: ['dec_mul_dec'],
        generate: () => {
          let a = randInt(11, 79);
          if (a % 10 === 0) a += 2;
          let b = randInt(2, 39);
          if (b % 10 === 0) b += 4;
          return makeDecimalProblem(
            'F-4',
            'F',
            `${formatScaledDecimal(a, 1)} × ${formatScaledDecimal(b, 1)}`,
            formatScaledDecimal(a * b, 2),
            ['dec_mul_dec']
          );
        },
      },
      {
        id: 'F-5',
        stageId: 'F',
        order: 5,
        title: '小数 ÷ 整数',
        shortTitle: '小数÷整数',
        description: '商の小数点を わられる数にそろえよう',
        exampleText: '8.4 ÷ 6 = 1.4',
        answerType: 'decimal',
        targetTimeSec: 210,
        requiredClears: 3,
        skillTags: ['dec_div_int'],
        generate: () => {
          const b = randInt(2, 9);
          let q = randInt(11, 69);
          if (q % 10 === 0) q += 3;
          const a = q * b;
          return makeDecimalProblem(
            'F-5',
            'F',
            `${formatScaledDecimal(a, 1)} ÷ ${b}`,
            formatScaledDecimal(q, 1),
            ['dec_div_int']
          );
        },
      },
      {
        id: 'F-6',
        stageId: 'F',
        order: 6,
        title: '小数 ÷ 小数',
        shortTitle: '小数÷小数',
        description: 'わる数を整数になおして 小数点をずらそう',
        exampleText: '4.8 ÷ 1.2 = 4 / 2.25 ÷ 1.5 = 1.5',
        answerType: 'decimal',
        targetTimeSec: 240,
        requiredClears: 3,
        skillTags: ['dec_div_dec'],
        generate: () => {
          let b = randInt(2, 24);
          if (b % 10 === 0) b += 3;
          const q = randInt(4, 65);
          const a = q * b; // scaled by 100
          return makeDecimalProblem(
            'F-6',
            'F',
            `${formatScaledDecimal(a, 2)} ÷ ${formatScaledDecimal(b, 1)}`,
            formatScaledDecimal(q, 1),
            ['dec_div_dec']
          );
        },
      },
    ],
  },
  {
    id: 'G',
    name: 'Stage G：分数の計算（きほん〜通分マスター全20ステップ）',
    subtitle: '図でわかる分数の意味・同分母加減・等しい分数・約分・段階別の通分を徹底反復',
    gradeHint: '小2〜小5',
    color: '#16a34a',
    steps: [
      {
        id: 'G-1',
        stageId: 'G',
        order: 1,
        title: '分数のきほん（図を見て分数にしよう）',
        shortTitle: '分数のきほん',
        description: 'いくつに分けたか（分母）と いくつ分か（分子）を答えよう',
        exampleText: '5こに分けたうちの 2こ分 ＝ 2/5',
        answerType: 'fraction',
        targetTimeSec: 120,
        requiredClears: 3,
        skillTags: ['frac_meaning'],
        generate: () => {
          const pairs: [number, number][] = [];
          for (let d = 3; d <= 10; d++) {
            for (let n = 1; n < d; n++) {
              if (gcd(n, d) === 1) pairs.push([n, d]);
            }
          }
          const [n, d] = pick(pairs);
          return makeFracProblem(
            'G-1',
            'G',
            `bar:${n}/${d}`,
            [{ kind: 'fracBar', total: d, shaded: n }, t('=')],
            `${d}こに分けたうちの${n}こ分`,
            n,
            d,
            ['frac_meaning'],
            `下（分母）に「ぜんぶで ${d}こ」、上（分子）に「いろのついた ${n}こ」を入れよう`,
            true
          );
        },
      },
      {
        id: 'G-2',
        stageId: 'G',
        order: 2,
        title: '同分母の たし算①（約分なし・真分数）',
        shortTitle: '同分母＋①',
        description: '分母はそのままで、上の分子だけたそう（約分はいらないよ）',
        exampleText: '1/5 + 2/5 = 3/5',
        answerType: 'fraction',
        targetTimeSec: 130,
        requiredClears: 3,
        skillTags: ['frac_same_add_basic'],
        generate: () => {
          const dens = [3, 5, 7, 8, 9, 10, 11];
          for (let attempt = 0; attempt < 80; attempt++) {
            const d = pick(dens);
            const a = randInt(1, d - 2);
            const b = randInt(1, d - 1 - a);
            if (gcd(a + b, d) === 1) {
              return makeFracProblem(
                'G-2',
                'G',
                `add-basic:${a}/${d}+${b}/${d}`,
                [frac(a, d), t('+'), frac(b, d), t('=')],
                `${a}/${d} + ${b}/${d}`,
                a + b,
                d,
                ['frac_same_add_basic'],
                `分母の ${d} はそのままで、分子の ${a} ＋ ${b} を計算しよう`,
                true
              );
            }
          }
          return makeFracProblem('G-2', 'G', 'add-basic:1/5+2/5', [frac(1, 5), t('+'), frac(2, 5), t('=')], '1/5 + 2/5', 3, 5, ['frac_same_add_basic'], undefined, true);
        },
      },
      {
        id: 'G-3',
        stageId: 'G',
        order: 3,
        title: '同分母の たし算②（仮分数・約分なし）',
        shortTitle: '同分母＋②',
        description: '分子が分母より大きくなっても、仮分数のままでOK！',
        exampleText: '3/5 + 4/5 = 7/5',
        answerType: 'fraction',
        targetTimeSec: 140,
        requiredClears: 3,
        skillTags: ['frac_same_add_imp'],
        generate: () => {
          const dens = [3, 4, 5, 6, 7, 8, 9];
          for (let attempt = 0; attempt < 80; attempt++) {
            const d = pick(dens);
            const a = randInt(2, d - 1);
            const b = randInt(d - a + 1, d - 1);
            if (gcd(a + b, d) === 1) {
              return makeFracProblem(
                'G-3',
                'G',
                `add-imp:${a}/${d}+${b}/${d}`,
                [frac(a, d), t('+'), frac(b, d), t('=')],
                `${a}/${d} + ${b}/${d}`,
                a + b,
                d,
                ['frac_same_add_imp'],
                `分母は ${d} のまま、分子を ${a} ＋ ${b} で計算しよう（仮分数のままでOK）`
              );
            }
          }
          return makeFracProblem('G-3', 'G', 'add-imp:3/5+4/5', [frac(3, 5), t('+'), frac(4, 5), t('=')], '3/5 + 4/5', 7, 5, ['frac_same_add_imp']);
        },
      },
      {
        id: 'G-4',
        stageId: 'G',
        order: 4,
        title: '同分母の ひき算①（約分なし）',
        shortTitle: '同分母−①',
        description: '分母はそのままで、上の分子だけひこう',
        exampleText: '4/5 − 1/5 = 3/5',
        answerType: 'fraction',
        targetTimeSec: 130,
        requiredClears: 3,
        skillTags: ['frac_same_sub_basic'],
        generate: () => {
          const dens = [3, 5, 7, 8, 9, 10, 11];
          for (let attempt = 0; attempt < 80; attempt++) {
            const d = pick(dens);
            const a = randInt(2, d + 3);
            const b = randInt(1, a - 1);
            if (gcd(a - b, d) === 1) {
              return makeFracProblem(
                'G-4',
                'G',
                `sub-basic:${a}/${d}-${b}/${d}`,
                [frac(a, d), t('−'), frac(b, d), t('=')],
                `${a}/${d} − ${b}/${d}`,
                a - b,
                d,
                ['frac_same_sub_basic'],
                `分母の ${d} はそのままで、分子の ${a} − ${b} を計算しよう`,
                true
              );
            }
          }
          return makeFracProblem('G-4', 'G', 'sub-basic:4/5-1/5', [frac(4, 5), t('−'), frac(1, 5), t('=')], '4/5 − 1/5', 3, 5, ['frac_same_sub_basic'], undefined, true);
        },
      },
      {
        id: 'G-5',
        stageId: 'G',
        order: 5,
        title: '1 − 分数・整数 − 分数 の計算',
        shortTitle: '1−分数',
        description: '1 を 3/3 や 5/5 のように同じ分母になおしてひこう',
        exampleText: '1 − 2/5 = 3/5 / 2 − 3/4 = 5/4',
        answerType: 'fraction',
        targetTimeSec: 150,
        requiredClears: 3,
        skillTags: ['frac_one_minus'],
        generate: () => {
          const dens = [3, 4, 5, 6, 7, 8, 9, 10];
          for (let attempt = 0; attempt < 80; attempt++) {
            const d = pick(dens);
            const w = Math.random() < 0.7 ? 1 : 2;
            const a = randInt(1, d - 1);
            if (gcd(a, d) === 1) {
              const num = w * d - a;
              return makeFracProblem(
                'G-5',
                'G',
                `int-sub:${w}-${a}/${d}`,
                [t(`${w} −`), frac(a, d), t('=')],
                `${w} − ${a}/${d}`,
                num,
                d,
                ['frac_one_minus'],
                `${w} は ${w * d}/${d} と同じだよ！ ${w * d}/${d} − ${a}/${d} で考えよう`,
                true
              );
            }
          }
          return makeFracProblem('G-5', 'G', 'int-sub:1-2/5', [t('1 −'), frac(2, 5), t('=')], '1 − 2/5', 3, 5, ['frac_one_minus'], undefined, true);
        },
      },
      {
        id: 'G-6',
        stageId: 'G',
        order: 6,
        title: '等しい分数をつくる（通分のじゅんび）',
        shortTitle: '等しい分数',
        description: '分母が何倍になったか見て、分子の □ にあてはまる数を求めよう',
        exampleText: '2/3 = □/12 → □ = 8',
        answerType: 'integer',
        targetTimeSec: 140,
        requiredClears: 3,
        skillTags: ['frac_equiv_prep'],
        generate: () => {
          const dens = [2, 3, 4, 5, 6, 7, 8, 9];
          const d = pick(dens);
          const n = randInt(1, d - 1);
          const k = randInt(2, 6);
          const targetD = d * k;
          const ans = n * k;
          return makeIntProblem(
            'G-6',
            'G',
            `${n}/${d} = □/${targetD}`,
            ans,
            ['frac_equiv_prep'],
            [frac(n, d), t('='), { kind: 'frac', num: '□', den: targetD }, t('→ □ =')],
            `分母が ${d} → ${targetD}（${k}倍）になったから、分子の ${n} も ${k}倍しよう`,
            true
          );
        },
      },
      {
        id: 'G-7',
        stageId: 'G',
        order: 7,
        title: '約分のきほん①（2・3・5 でわる）',
        shortTitle: '約分①',
        description: '分子と分母を 2・3・5 でわってかんたんにしよう',
        exampleText: '4/6 = 2/3 / 5/15 = 1/3',
        answerType: 'fraction',
        targetTimeSec: 130,
        requiredClears: 3,
        skillTags: ['frac_reduce_easy'],
        generate: () => {
          const den = pick([2, 3, 4, 5, 6]);
          const candidates: number[] = [];
          for (let n = 1; n < den; n++) {
            if (gcd(n, den) === 1) candidates.push(n);
          }
          const num = pick(candidates);
          const mult = pick([2, 3, 5]);
          const rawN = num * mult;
          const rawD = den * mult;
          return makeFracProblem(
            'G-7',
            'G',
            `reduce-easy:${rawN}/${rawD}`,
            [frac(rawN, rawD), t('=')],
            `${rawN}/${rawD} を約分`,
            num,
            den,
            ['frac_reduce_easy'],
            `分子も分母も ${mult} でわってみよう`
          );
        },
      },
      {
        id: 'G-8',
        stageId: 'G',
        order: 8,
        title: '約分のきほん②（いろいろな数でわる）',
        shortTitle: '約分②',
        description: 'これ以上われない 既約分数にしよう',
        exampleText: '12/18 = 2/3 / 16/24 = 2/3',
        answerType: 'fraction',
        targetTimeSec: 140,
        requiredClears: 3,
        skillTags: ['frac_reduce'],
        generate: () => {
          const den = pick([2, 3, 4, 5, 6, 7, 8, 9, 10, 12]);
          const candidates: number[] = [];
          for (let n = 1; n < den; n++) {
            if (gcd(n, den) === 1) candidates.push(n);
          }
          const num = pick(candidates);
          const mult = randInt(2, 9);
          const rawN = num * mult;
          const rawD = den * mult;
          return makeFracProblem(
            'G-8',
            'G',
            `reduce:${rawN}/${rawD}`,
            [frac(rawN, rawD), t('=')],
            `${rawN}/${rawD} を約分`,
            num,
            den,
            ['frac_reduce'],
            `最大公約数の ${mult} で分子と分母をわろう`
          );
        },
      },
      {
        id: 'G-9',
        stageId: 'G',
        order: 9,
        title: '同分母の たし算（約分あり）',
        shortTitle: '同分母＋(約分)',
        description: '分子をたしたあと、かならず約分しよう',
        exampleText: '5/12 + 3/12 = 2/3',
        answerType: 'fraction',
        targetTimeSec: 160,
        requiredClears: 3,
        skillTags: ['frac_same_den'],
        generate: () => {
          const dens = [4, 6, 8, 9, 10, 12, 15, 16];
          for (let attempt = 0; attempt < 90; attempt++) {
            const d = pick(dens);
            const a = randInt(1, d - 1);
            const b = randInt(1, d - 1);
            const g = gcd(a + b, d);
            const r = reduceFrac(a + b, d);
            if (g > 1 && r.den > 1) {
              return makeFracProblem(
                'G-9',
                'G',
                `same-add-red:${a}/${d}+${b}/${d}`,
                [frac(a, d), t('+'), frac(b, d), t('=')],
                `${a}/${d} + ${b}/${d}`,
                r.num,
                r.den,
                ['frac_same_den'],
                `たすと ${a + b}/${d} になるよ。分子と分母を ${g} でわって約分しよう`
              );
            }
          }
          return makeFracProblem('G-9', 'G', 'same-add-red:5/12+3/12', [frac(5, 12), t('+'), frac(3, 12), t('=')], '5/12 + 3/12', 2, 3, ['frac_same_den']);
        },
      },
      {
        id: 'G-10',
        stageId: 'G',
        order: 10,
        title: '同分母の ひき算（約分あり）',
        shortTitle: '同分母−(約分)',
        description: '分子をひいたあと、かならず約分しよう',
        exampleText: '7/8 − 3/8 = 1/2',
        answerType: 'fraction',
        targetTimeSec: 160,
        requiredClears: 3,
        skillTags: ['frac_same_den'],
        generate: () => {
          const dens = [4, 6, 8, 9, 10, 12, 15, 16];
          for (let attempt = 0; attempt < 90; attempt++) {
            const d = pick(dens);
            const a = randInt(3, d + 4);
            const b = randInt(1, a - 1);
            const diff = a - b;
            const g = gcd(diff, d);
            const r = reduceFrac(diff, d);
            if (g > 1 && r.den > 1) {
              return makeFracProblem(
                'G-10',
                'G',
                `same-sub-red:${a}/${d}-${b}/${d}`,
                [frac(a, d), t('−'), frac(b, d), t('=')],
                `${a}/${d} − ${b}/${d}`,
                r.num,
                r.den,
                ['frac_same_den'],
                `ひくと ${diff}/${d} になるよ。分子と分母を ${g} でわって約分しよう`
              );
            }
          }
          return makeFracProblem('G-10', 'G', 'same-sub-red:7/8-3/8', [frac(7, 8), t('−'), frac(3, 8), t('=')], '7/8 − 3/8', 1, 2, ['frac_same_den']);
        },
      },
      {
        id: 'G-11',
        stageId: 'G',
        order: 11,
        title: '通分の分母さがし（最小公倍数）',
        shortTitle: '通分の分母',
        description: '2つの分数をそろえる「いちばん小さい分母」を答えよう',
        exampleText: '1/4 と 1/6 を通分する分母 ＝ 12',
        answerType: 'integer',
        targetTimeSec: 140,
        requiredClears: 3,
        skillTags: ['frac_lcm_prep'],
        generate: () => {
          const pairs: [number, number][] = [
            [2, 3], [2, 4], [2, 5], [2, 6], [2, 7], [2, 8], [2, 9],
            [3, 4], [3, 5], [3, 6], [3, 8], [3, 9], [3, 12],
            [4, 5], [4, 6], [4, 8], [4, 10], [4, 12],
            [5, 6], [5, 10], [5, 15],
            [6, 8], [6, 9], [6, 10], [6, 12],
            [8, 12], [9, 12], [10, 15],
          ];
          const [raw1, raw2] = pick(pairs);
          const [d1, d2] = Math.random() < 0.5 ? [raw1, raw2] : [raw2, raw1];
          const L = lcm(d1, d2);
          return makeIntProblem(
            'G-11',
            'G',
            `1/${d1} と 1/${d2} を通分する分母`,
            L,
            ['frac_lcm_prep'],
            [frac(1, d1), t('と'), frac(1, d2), t('を通分する分母 =')],
            `${d1} の倍数と ${d2} の倍数で、いちばん小さい共通の数（最小公倍数）を見つけよう`,
            true
          );
        },
      },
      {
        id: 'G-12',
        stageId: 'G',
        order: 12,
        title: '通分のたし算①（片方の分母だけ変える）',
        shortTitle: '通分＋①(片方)',
        description: '大きいほうの分母にそろえて たし算しよう',
        exampleText: '1/2 + 1/4 = 3/4 / 1/3 + 1/6 = 1/2',
        answerType: 'fraction',
        targetTimeSec: 180,
        requiredClears: 3,
        skillTags: ['frac_diff_one_add'],
        generate: () => {
          const pairs: [number, number][] = [
            [2, 4], [2, 6], [2, 8], [2, 10], [2, 12],
            [3, 6], [3, 9], [3, 12],
            [4, 8], [4, 12], [5, 10], [5, 15], [6, 12],
          ];
          for (let attempt = 0; attempt < 90; attempt++) {
            const [small, big] = pick(pairs);
            const [d1, d2] = Math.random() < 0.5 ? [small, big] : [big, small];
            const n1 = randInt(1, d1 - 1);
            const n2 = randInt(1, d2 - 1);
            if (gcd(n1, d1) !== 1 || gcd(n2, d2) !== 1) continue;
            const L = lcm(d1, d2);
            const a1 = n1 * (L / d1);
            const a2 = n2 * (L / d2);
            const r = reduceFrac(a1 + a2, L);
            if (r.den > 1) {
              return makeFracProblem(
                'G-12',
                'G',
                `one-add:${n1}/${d1}+${n2}/${d2}`,
                [frac(n1, d1), t('+'), frac(n2, d2), t('=')],
                `${n1}/${d1} + ${n2}/${d2}`,
                r.num,
                r.den,
                ['frac_diff_one_add'],
                `分母を ${L} にそろえよう → ${a1}/${L} ＋ ${a2}/${L}`
              );
            }
          }
          return makeFracProblem('G-12', 'G', 'one-add:1/2+1/4', [frac(1, 2), t('+'), frac(1, 4), t('=')], '1/2 + 1/4', 3, 4, ['frac_diff_one_add']);
        },
      },
      {
        id: 'G-13',
        stageId: 'G',
        order: 13,
        title: '通分のひき算①（片方の分母だけ変える）',
        shortTitle: '通分−①(片方)',
        description: '大きいほうの分母にそろえて ひき算しよう',
        exampleText: '3/4 − 1/2 = 1/4 / 5/6 − 1/3 = 1/2',
        answerType: 'fraction',
        targetTimeSec: 180,
        requiredClears: 3,
        skillTags: ['frac_diff_one_sub'],
        generate: () => {
          const pairs: [number, number][] = [
            [2, 4], [2, 6], [2, 8], [2, 10], [2, 12],
            [3, 6], [3, 9], [3, 12],
            [4, 8], [4, 12], [5, 10], [5, 15], [6, 12],
          ];
          for (let attempt = 0; attempt < 90; attempt++) {
            const [small, big] = pick(pairs);
            const [d1, d2] = Math.random() < 0.5 ? [small, big] : [big, small];
            const n1 = randInt(1, d1 - 1);
            const n2 = randInt(1, d2 - 1);
            if (gcd(n1, d1) !== 1 || gcd(n2, d2) !== 1) continue;
            const L = lcm(d1, d2);
            const a1 = n1 * (L / d1);
            const a2 = n2 * (L / d2);
            if (a1 <= a2) continue;
            const r = reduceFrac(a1 - a2, L);
            if (r.den > 1) {
              return makeFracProblem(
                'G-13',
                'G',
                `one-sub:${n1}/${d1}-${n2}/${d2}`,
                [frac(n1, d1), t('−'), frac(n2, d2), t('=')],
                `${n1}/${d1} − ${n2}/${d2}`,
                r.num,
                r.den,
                ['frac_diff_one_sub'],
                `分母を ${L} にそろえよう → ${a1}/${L} − ${a2}/${L}`
              );
            }
          }
          return makeFracProblem('G-13', 'G', 'one-sub:3/4-1/2', [frac(3, 4), t('−'), frac(1, 2), t('=')], '3/4 − 1/2', 1, 4, ['frac_diff_one_sub']);
        },
      },
      {
        id: 'G-14',
        stageId: 'G',
        order: 14,
        title: '通分のたし算②（分母どうしをかける通分）',
        shortTitle: '通分＋②',
        description: '2と3→6、3と4→12 のように通分してたそう',
        exampleText: '1/2 + 1/3 = 5/6 / 1/3 + 1/4 = 7/12',
        answerType: 'fraction',
        targetTimeSec: 210,
        requiredClears: 3,
        skillTags: ['frac_diff_coprime_add', 'frac_diff_den'],
        generate: () => {
          const pairs: [number, number][] = [
            [2, 3], [2, 5], [2, 7], [3, 4], [3, 5], [3, 7], [4, 5],
          ];
          for (let attempt = 0; attempt < 90; attempt++) {
            const [raw1, raw2] = pick(pairs);
            const [d1, d2] = Math.random() < 0.5 ? [raw1, raw2] : [raw2, raw1];
            const n1 = randInt(1, d1 - 1);
            const n2 = randInt(1, d2 - 1);
            if (gcd(n1, d1) !== 1 || gcd(n2, d2) !== 1) continue;
            const L = d1 * d2;
            const a1 = n1 * d2;
            const a2 = n2 * d1;
            const r = reduceFrac(a1 + a2, L);
            if (r.den > 1) {
              return makeFracProblem(
                'G-14',
                'G',
                `cop-add:${n1}/${d1}+${n2}/${d2}`,
                [frac(n1, d1), t('+'), frac(n2, d2), t('=')],
                `${n1}/${d1} + ${n2}/${d2}`,
                r.num,
                r.den,
                ['frac_diff_coprime_add', 'frac_diff_den'],
                `分母を ${L} に通分しよう → ${a1}/${L} ＋ ${a2}/${L}`
              );
            }
          }
          return makeFracProblem('G-14', 'G', 'cop-add:1/3+1/4', [frac(1, 3), t('+'), frac(1, 4), t('=')], '1/3 + 1/4', 7, 12, ['frac_diff_coprime_add', 'frac_diff_den']);
        },
      },
      {
        id: 'G-15',
        stageId: 'G',
        order: 15,
        title: '通分のひき算②（分母どうしをかける通分）',
        shortTitle: '通分−②',
        description: '分母をそろえてから 分子をひこう',
        exampleText: '1/2 − 1/3 = 1/6 / 3/4 − 2/3 = 1/12',
        answerType: 'fraction',
        targetTimeSec: 210,
        requiredClears: 3,
        skillTags: ['frac_diff_coprime_sub', 'frac_diff_den'],
        generate: () => {
          const pairs: [number, number][] = [
            [2, 3], [2, 5], [2, 7], [3, 4], [3, 5], [3, 7], [4, 5],
          ];
          for (let attempt = 0; attempt < 90; attempt++) {
            const [raw1, raw2] = pick(pairs);
            const [d1, d2] = Math.random() < 0.5 ? [raw1, raw2] : [raw2, raw1];
            const n1 = randInt(1, d1 - 1);
            const n2 = randInt(1, d2 - 1);
            if (gcd(n1, d1) !== 1 || gcd(n2, d2) !== 1) continue;
            const L = d1 * d2;
            const a1 = n1 * d2;
            const a2 = n2 * d1;
            if (a1 <= a2) continue;
            const r = reduceFrac(a1 - a2, L);
            if (r.den > 1) {
              return makeFracProblem(
                'G-15',
                'G',
                `cop-sub:${n1}/${d1}-${n2}/${d2}`,
                [frac(n1, d1), t('−'), frac(n2, d2), t('=')],
                `${n1}/${d1} − ${n2}/${d2}`,
                r.num,
                r.den,
                ['frac_diff_coprime_sub', 'frac_diff_den'],
                `分母を ${L} に通分しよう → ${a1}/${L} − ${a2}/${L}`
              );
            }
          }
          return makeFracProblem('G-15', 'G', 'cop-sub:1/2-1/3', [frac(1, 2), t('−'), frac(1, 3), t('=')], '1/2 − 1/3', 1, 6, ['frac_diff_coprime_sub', 'frac_diff_den']);
        },
      },
      {
        id: 'G-16',
        stageId: 'G',
        order: 16,
        title: '通分のたし算③（最小公倍数で通分）',
        shortTitle: '通分＋③(LCM)',
        description: '4と6→12、6と8→24 のように最小公倍数で通分しよう',
        exampleText: '1/4 + 1/6 = 5/12 / 3/8 + 5/12 = 19/24',
        answerType: 'fraction',
        targetTimeSec: 230,
        requiredClears: 3,
        skillTags: ['frac_diff_lcm_add', 'frac_diff_den'],
        generate: () => {
          const pairs: [number, number][] = [
            [4, 6], [6, 8], [6, 9], [4, 10], [6, 10], [8, 12], [9, 12], [10, 15],
          ];
          for (let attempt = 0; attempt < 90; attempt++) {
            const [raw1, raw2] = pick(pairs);
            const [d1, d2] = Math.random() < 0.5 ? [raw1, raw2] : [raw2, raw1];
            const n1 = randInt(1, d1 - 1);
            const n2 = randInt(1, d2 - 1);
            if (gcd(n1, d1) !== 1 || gcd(n2, d2) !== 1) continue;
            const L = lcm(d1, d2);
            const a1 = n1 * (L / d1);
            const a2 = n2 * (L / d2);
            const r = reduceFrac(a1 + a2, L);
            if (r.den > 1) {
              return makeFracProblem(
                'G-16',
                'G',
                `lcm-add:${n1}/${d1}+${n2}/${d2}`,
                [frac(n1, d1), t('+'), frac(n2, d2), t('=')],
                `${n1}/${d1} + ${n2}/${d2}`,
                r.num,
                r.den,
                ['frac_diff_lcm_add', 'frac_diff_den'],
                `${d1}と${d2}の最小公倍数は ${L}！ → ${a1}/${L} ＋ ${a2}/${L}（最後に約分も確認！）`
              );
            }
          }
          return makeFracProblem('G-16', 'G', 'lcm-add:1/4+1/6', [frac(1, 4), t('+'), frac(1, 6), t('=')], '1/4 + 1/6', 5, 12, ['frac_diff_lcm_add', 'frac_diff_den']);
        },
      },
      {
        id: 'G-17',
        stageId: 'G',
        order: 17,
        title: '通分のひき算③（最小公倍数で通分）',
        shortTitle: '通分−③(LCM)',
        description: '最小公倍数で通分してひき算・約分まで仕上げよう',
        exampleText: '5/6 − 3/4 = 1/12 / 7/8 − 5/6 = 1/24',
        answerType: 'fraction',
        targetTimeSec: 230,
        requiredClears: 3,
        skillTags: ['frac_diff_lcm_sub', 'frac_diff_den'],
        generate: () => {
          const pairs: [number, number][] = [
            [4, 6], [6, 8], [6, 9], [4, 10], [6, 10], [8, 12], [9, 12], [10, 15],
          ];
          for (let attempt = 0; attempt < 90; attempt++) {
            const [raw1, raw2] = pick(pairs);
            const [d1, d2] = Math.random() < 0.5 ? [raw1, raw2] : [raw2, raw1];
            const n1 = randInt(1, d1 - 1);
            const n2 = randInt(1, d2 - 1);
            if (gcd(n1, d1) !== 1 || gcd(n2, d2) !== 1) continue;
            const L = lcm(d1, d2);
            const a1 = n1 * (L / d1);
            const a2 = n2 * (L / d2);
            if (a1 <= a2) continue;
            const r = reduceFrac(a1 - a2, L);
            if (r.den > 1) {
              return makeFracProblem(
                'G-17',
                'G',
                `lcm-sub:${n1}/${d1}-${n2}/${d2}`,
                [frac(n1, d1), t('−'), frac(n2, d2), t('=')],
                `${n1}/${d1} − ${n2}/${d2}`,
                r.num,
                r.den,
                ['frac_diff_lcm_sub', 'frac_diff_den'],
                `${d1}と${d2}の最小公倍数は ${L}！ → ${a1}/${L} − ${a2}/${L}（最後に約分も確認！）`
              );
            }
          }
          return makeFracProblem('G-17', 'G', 'lcm-sub:5/6-3/4', [frac(5, 6), t('−'), frac(3, 4), t('=')], '5/6 − 3/4', 1, 12, ['frac_diff_lcm_sub', 'frac_diff_den']);
        },
      },
      {
        id: 'G-18',
        stageId: 'G',
        order: 18,
        title: '帯分数と 3つの分数の たし算・ひき算',
        shortTitle: '帯分数・3項±',
        description: 'こたえは 仮分数（約分ずみ）で答えよう',
        exampleText: '1と1/2 + 2/3 = 13/6 / 1/2 + 1/3 − 1/4 = 7/12',
        answerType: 'fraction',
        targetTimeSec: 260,
        requiredClears: 3,
        skillTags: ['frac_mixed', 'frac_diff_den'],
        generate: () => {
          if (Math.random() < 0.45) {
            // 3-fraction add/sub with small denominators (LCM <= 24)
            const triples: [number, number, number][] = [
              [2, 3, 4], [2, 3, 6], [2, 4, 8], [3, 4, 6], [2, 5, 10], [3, 6, 12],
            ];
            for (let attempt = 0; attempt < 60; attempt++) {
              const [d1, d2, d3] = pick(triples);
              const n1 = randInt(1, d1 - 1);
              const n2 = randInt(1, d2 - 1);
              const n3 = randInt(1, d3 - 1);
              if (gcd(n1, d1) !== 1 || gcd(n2, d2) !== 1 || gcd(n3, d3) !== 1) continue;
              const L = lcm(lcm(d1, d2), d3);
              const a1 = n1 * (L / d1);
              const a2 = n2 * (L / d2);
              const a3 = n3 * (L / d3);
              const subLast = Math.random() < 0.6;
              const total = subLast ? a1 + a2 - a3 : a1 + a2 + a3;
              if (total <= 0) continue;
              const r = reduceFrac(total, L);
              if (r.den > 1) {
                const op2 = subLast ? '−' : '+';
                return makeFracProblem(
                  'G-18',
                  'G',
                  `tri:${n1}/${d1}+${n2}/${d2}${op2}${n3}/${d3}`,
                  [frac(n1, d1), t('+'), frac(n2, d2), t(op2), frac(n3, d3), t('=')],
                  `${n1}/${d1} + ${n2}/${d2} ${op2} ${n3}/${d3}`,
                  r.num,
                  r.den,
                  ['frac_diff_den'],
                  `3つの分母を ${L} に通分しよう → ${a1}/${L} ＋ ${a2}/${L} ${op2} ${a3}/${L}`
                );
              }
            }
          }
          const dens = [2, 3, 4, 5, 6, 8];
          for (let attempt = 0; attempt < 80; attempt++) {
            const d1 = pick(dens);
            const d2 = pick(dens);
            const w1 = randInt(1, 3);
            const w2 = randInt(1, 2);
            const n1 = randInt(1, d1 - 1);
            const n2 = randInt(1, d2 - 1);
            if (gcd(n1, d1) !== 1 || gcd(n2, d2) !== 1) continue;
            const imp1 = w1 * d1 + n1;
            const imp2 = w2 * d2 + n2;
            const isAdd = Math.random() < 0.5;
            if (isAdd) {
              const r = reduceFrac(imp1 * d2 + imp2 * d1, d1 * d2);
              if (r.den > 1) {
                return makeFracProblem(
                  'G-18',
                  'G',
                  `${w1}_${n1}/${d1}+${w2}_${n2}/${d2}`,
                  [frac(n1, d1, w1), t('+'), frac(n2, d2, w2), t('=')],
                  `${w1}と${n1}/${d1} + ${w2}と${n2}/${d2}`,
                  r.num,
                  r.den,
                  ['frac_mixed', 'frac_diff_den'],
                  `仮分数（${imp1}/${d1} と ${imp2}/${d2}）になおして通分しよう`
                );
              }
            } else {
              const diff = imp1 * d2 - imp2 * d1;
              if (diff > 0) {
                const r = reduceFrac(diff, d1 * d2);
                if (r.den > 1) {
                  return makeFracProblem(
                    'G-18',
                    'G',
                    `${w1}_${n1}/${d1}-${w2}_${n2}/${d2}`,
                    [frac(n1, d1, w1), t('−'), frac(n2, d2, w2), t('=')],
                    `${w1}と${n1}/${d1} − ${w2}と${n2}/${d2}`,
                    r.num,
                    r.den,
                    ['frac_mixed', 'frac_diff_den'],
                    `仮分数（${imp1}/${d1} と ${imp2}/${d2}）になおして通分しよう`
                  );
                }
              }
            }
          }
          return makeFracProblem(
            'G-18',
            'G',
            '2_1/3-1_1/2',
            [frac(1, 3, 2), t('−'), frac(1, 2, 1), t('=')],
            '2と1/3 − 1と1/2',
            5,
            6,
            ['frac_mixed', 'frac_diff_den']
          );
        },
      },
      {
        id: 'G-19',
        stageId: 'G',
        order: 19,
        title: '分数の かけ算・わり算（途中約分・逆数）',
        shortTitle: '分数×÷分数',
        description: 'ななめに約分したり、わり算は逆数にしてかけよう',
        exampleText: '4/9 × 3/8 = 1/6 / 3/4 ÷ 9/8 = 2/3',
        answerType: 'fraction',
        targetTimeSec: 220,
        requiredClears: 3,
        skillTags: ['frac_mul', 'frac_div'],
        generate: () => {
          const dens = [2, 3, 4, 5, 6, 8, 9, 10, 12];
          const isMul = Math.random() < 0.5;
          for (let attempt = 0; attempt < 80; attempt++) {
            const d1 = pick(dens);
            const d2 = pick(dens);
            const n1 = randInt(1, d1 + 2);
            const n2 = randInt(1, d2 + 2);
            if (gcd(n1, d1) !== 1 || gcd(n2, d2) !== 1) continue;
            if (isMul) {
              const r = reduceFrac(n1 * n2, d1 * d2);
              if (r.den > 1 && r.den <= 45) {
                return makeFracProblem(
                  'G-19',
                  'G',
                  `${n1}/${d1}*${n2}/${d2}`,
                  [frac(n1, d1), t('×'), frac(n2, d2), t('=')],
                  `${n1}/${d1} × ${n2}/${d2}`,
                  r.num,
                  r.den,
                  ['frac_mul'],
                  'かける前に ななめに約分できるところを探そう'
                );
              }
            } else {
              const r = reduceFrac(n1 * d2, d1 * n2);
              if (r.den > 1 && r.den <= 45) {
                return makeFracProblem(
                  'G-19',
                  'G',
                  `${n1}/${d1}/${n2}/${d2}`,
                  [frac(n1, d1), t('÷'), frac(n2, d2), t('=')],
                  `${n1}/${d1} ÷ ${n2}/${d2}`,
                  r.num,
                  r.den,
                  ['frac_div'],
                  `わる数をひっくり返して ${n1}/${d1} × ${d2}/${n2} になおそう`
                );
              }
            }
          }
          return makeFracProblem('G-19', 'G', '4/9*3/8', [frac(4, 9), t('×'), frac(3, 8), t('=')], '4/9 × 3/8', 1, 6, ['frac_mul']);
        },
      },
      {
        id: 'G-20',
        stageId: 'G',
        order: 20,
        title: '小数と分数の 混合計算',
        shortTitle: '小数×÷分数',
        description: '小数を分数になおして 計算しよう（こたえは分数）',
        exampleText: '0.25 + 1/3 = 7/12',
        answerType: 'fraction',
        targetTimeSec: 270,
        requiredClears: 3,
        skillTags: ['frac_dec_mix'],
        generate: () => {
          const decPairs: { label: string; n: number; d: number }[] = [
            { label: '0.25', n: 1, d: 4 },
            { label: '0.5', n: 1, d: 2 },
            { label: '0.75', n: 3, d: 4 },
            { label: '0.2', n: 1, d: 5 },
            { label: '0.4', n: 2, d: 5 },
            { label: '0.6', n: 3, d: 5 },
            { label: '0.8', n: 4, d: 5 },
            { label: '0.125', n: 1, d: 8 },
            { label: '0.375', n: 3, d: 8 },
            { label: '1.5', n: 3, d: 2 },
            { label: '1.25', n: 5, d: 4 },
          ];
          const fracs = [
            { n: 1, d: 3 },
            { n: 2, d: 3 },
            { n: 1, d: 6 },
            { n: 5, d: 6 },
            { n: 3, d: 4 },
            { n: 2, d: 5 },
            { n: 3, d: 8 },
            { n: 5, d: 12 },
          ];
          for (let attempt = 0; attempt < 80; attempt++) {
            const dec = pick(decPairs);
            const f = pick(fracs);
            const op = pick(['+', '−', '×', '÷'] as const);
            let num = 1;
            let den = 1;
            if (op === '+') {
              num = dec.n * f.d + f.n * dec.d;
              den = dec.d * f.d;
            } else if (op === '−') {
              num = dec.n * f.d - f.n * dec.d;
              den = dec.d * f.d;
            } else if (op === '×') {
              num = dec.n * f.n;
              den = dec.d * f.d;
            } else {
              num = dec.n * f.d;
              den = dec.d * f.n;
            }
            if (num <= 0) continue;
            const r = reduceFrac(num, den);
            if (r.den > 1 && r.den <= 60) {
              return makeFracProblem(
                'G-20',
                'G',
                `${dec.label}${op}${f.n}/${f.d}`,
                [t(dec.label), t(op), frac(f.n, f.d), t('=')],
                `${dec.label} ${op} ${f.n}/${f.d}`,
                r.num,
                r.den,
                ['frac_dec_mix'],
                `${dec.label} を分数 ${dec.n}/${dec.d} になおして計算しよう`
              );
            }
          }
          return makeFracProblem('G-20', 'G', '0.25+1/3', [t('0.25'), t('+'), frac(1, 3), t('=')], '0.25 + 1/3', 7, 12, ['frac_dec_mix']);
        },
      },
    ],
  },
  {
    id: 'H',
    name: 'Stage H：逆算（□を求める計算）',
    subtitle: '中学受験の得点源！ひく□・わる□の罠を完全攻略',
    gradeHint: '小4〜小6受験',
    color: '#db2777',
    steps: [
      {
        id: 'H-1',
        stageId: 'H',
        order: 1,
        title: '基本の逆算（＋・×）',
        shortTitle: '基本の逆算',
        description: '□にあてはまる数を 求めよう',
        exampleText: '□ × 7 = 56 → □ = 8',
        answerType: 'integer',
        targetTimeSec: 140,
        requiredClears: 3,
        skillTags: ['inv_basic'],
        generate: () => {
          const pattern = randInt(0, 3);
          if (pattern === 0) {
            const x = randInt(5, 45);
            const a = randInt(7, 45);
            return makeIntProblem(
              'H-1',
              'H',
              `□ + ${a} = ${x + a}`,
              x,
              ['inv_basic'],
              [box(), t(`+ ${a} = ${x + a}`)]
            );
          }
          if (pattern === 1) {
            const a = randInt(7, 45);
            const x = randInt(5, 45);
            return makeIntProblem(
              'H-1',
              'H',
              `${a} + □ = ${a + x}`,
              x,
              ['inv_basic'],
              [t(`${a} +`), box(), t(`= ${a + x}`)]
            );
          }
          if (pattern === 2) {
            const x = randInt(3, 18);
            const a = randInt(3, 12);
            return makeIntProblem(
              'H-1',
              'H',
              `□ × ${a} = ${x * a}`,
              x,
              ['inv_basic'],
              [box(), t(`× ${a} = ${x * a}`)]
            );
          }
          const a = randInt(3, 12);
          const x = randInt(3, 18);
          return makeIntProblem(
            'H-1',
            'H',
            `${a} × □ = ${a * x}`,
            x,
            ['inv_basic'],
            [t(`${a} ×`), box(), t(`= ${a * x}`)]
          );
        },
      },
      {
        id: 'H-2',
        stageId: 'H',
        order: 2,
        title: 'ひき算・わり算の逆算（要注意！）',
        shortTitle: 'ひく□・わる□',
        description: 'A − □ = B や A ÷ □ = B の向きに気をつけよう',
        exampleText: '42 − □ = 17 → □ = 25',
        answerType: 'integer',
        targetTimeSec: 180,
        requiredClears: 3,
        skillTags: ['inv_sub_div_trap'],
        generate: () => {
          const pattern = randInt(0, 4);
          // Heavily weight A - □ = B and A ÷ □ = B (the classic exam traps)
          if (pattern === 0 || pattern === 1) {
            const x = randInt(6, 45);
            const b = randInt(6, 40);
            const a = x + b;
            return makeIntProblem(
              'H-2',
              'H',
              `${a} − □ = ${b}`,
              x,
              ['inv_sub_div_trap'],
              [t(`${a} −`), box(), t(`= ${b}`)]
            );
          }
          if (pattern === 2 || pattern === 3) {
            const x = randInt(2, 12);
            const b = randInt(3, 15);
            const a = x * b;
            return makeIntProblem(
              'H-2',
              'H',
              `${a} ÷ □ = ${b}`,
              x,
              ['inv_sub_div_trap'],
              [t(`${a} ÷`), box(), t(`= ${b}`)]
            );
          }
          if (Math.random() < 0.5) {
            const a = randInt(7, 35);
            const b = randInt(6, 35);
            const x = a + b;
            return makeIntProblem(
              'H-2',
              'H',
              `□ − ${a} = ${b}`,
              x,
              ['inv_sub_div_trap'],
              [box(), t(`− ${a} = ${b}`)]
            );
          }
          const a = randInt(3, 12);
          const b = randInt(3, 14);
          const x = a * b;
          return makeIntProblem(
            'H-2',
            'H',
            `□ ÷ ${a} = ${b}`,
            x,
            ['inv_sub_div_trap'],
            [box(), t(`÷ ${a} = ${b}`)]
          );
        },
      },
      {
        id: 'H-3',
        stageId: 'H',
        order: 3,
        title: '2段階の逆算',
        shortTitle: '2段階の逆算',
        description: '計算のじゅんじょと逆の順に ときほぐそう',
        exampleText: '□ × 4 + 7 = 35 → □ = 7',
        answerType: 'integer',
        targetTimeSec: 240,
        requiredClears: 3,
        skillTags: ['inv_two_step'],
        generate: () => {
          const pattern = randInt(0, 3);
          if (pattern === 0) {
            const x = randInt(2, 15);
            const a = randInt(3, 9);
            const b = randInt(4, 25);
            const c = x * a + b;
            return makeIntProblem(
              'H-3',
              'H',
              `□ × ${a} + ${b} = ${c}`,
              x,
              ['inv_two_step'],
              [box(), t(`× ${a} + ${b} = ${c}`)]
            );
          }
          if (pattern === 1) {
            const x = randInt(4, 15);
            const a = randInt(3, 9);
            const b = randInt(2, x * a - 3);
            const c = x * a - b;
            return makeIntProblem(
              'H-3',
              'H',
              `□ × ${a} − ${b} = ${c}`,
              x,
              ['inv_two_step'],
              [box(), t(`× ${a} − ${b} = ${c}`)]
            );
          }
          if (pattern === 2) {
            const x = randInt(2, 12);
            const b = randInt(3, 9);
            const prod = x * b;
            const a = randInt(prod + 4, prod + 35);
            const c = a - prod;
            return makeIntProblem(
              'H-3',
              'H',
              `${a} − □ × ${b} = ${c}`,
              x,
              ['inv_two_step', 'inv_sub_div_trap'],
              [t(`${a} −`), box(), t(`× ${b} = ${c}`)]
            );
          }
          const b = randInt(2, 9);
          const q = randInt(3, 12);
          const x = b * q;
          const a = randInt(3, 25);
          const c = a + q;
          return makeIntProblem(
            'H-3',
            'H',
            `${a} + □ ÷ ${b} = ${c}`,
            x,
            ['inv_two_step'],
            [t(`${a} +`), box(), t(`÷ ${b} = ${c}`)]
          );
        },
      },
      {
        id: 'H-4',
        stageId: 'H',
        order: 4,
        title: 'かっこを含む 受験の逆算',
        shortTitle: 'かっこ逆算',
        description: '入試頻出！かっこを1つのかたまりと見て解こう',
        exampleText: '48 ÷ (12 − □) = 8 → □ = 6',
        answerType: 'integer',
        targetTimeSec: 300,
        requiredClears: 3,
        skillTags: ['inv_parens', 'inv_sub_div_trap'],
        generate: () => {
          const pattern = randInt(0, 3);
          if (pattern === 0) {
            const a = randInt(3, 15);
            const x = randInt(a + 2, a + 20);
            const b = randInt(2, 9);
            const c = (x - a) * b;
            return makeIntProblem(
              'H-4',
              'H',
              `(□ − ${a}) × ${b} = ${c}`,
              x,
              ['inv_parens'],
              [t('('), box(), t(`− ${a}) × ${b} = ${c}`)]
            );
          }
          if (pattern === 1) {
            const x = randInt(2, 12);
            const inner = randInt(3, 11);
            const b = x + inner;
            const c = randInt(2, 9);
            const a = c * inner;
            return makeIntProblem(
              'H-4',
              'H',
              `${a} ÷ (${b} − □) = ${c}`,
              x,
              ['inv_parens', 'inv_sub_div_trap'],
              [t(`${a} ÷ (${b} −`), box(), t(`) = ${c}`)]
            );
          }
          if (pattern === 2) {
            const x = randInt(3, 18);
            const b = randInt(x + 2, x + 15);
            const inner = b - x;
            const a = randInt(inner + 5, inner + 35);
            const c = a - inner;
            return makeIntProblem(
              'H-4',
              'H',
              `${a} − (${b} − □) = ${c}`,
              x,
              ['inv_parens', 'inv_sub_div_trap'],
              [t(`${a} − (${b} −`), box(), t(`) = ${c}`)]
            );
          }
          const a = randInt(2, 12);
          const x = randInt(2, 15);
          const inner = a + x;
          const b = randInt(2, 8);
          const c = inner * b;
          return makeIntProblem(
            'H-4',
            'H',
            `(${a} + □) × ${b} = ${c}`,
            x,
            ['inv_parens'],
            [t(`(${a} +`), box(), t(`) × ${b} = ${c}`)]
          );
        },
      },
    ],
  },
  {
    id: 'I',
    name: 'Stage I：計算の工夫（受験必須）',
    subtitle: '25×4・125×8・分配法則・1/8の小数変換で圧倒的な速さへ',
    gradeHint: '小4〜小6受験',
    color: '#ea580c',
    steps: [
      {
        id: 'I-1',
        stageId: 'I',
        order: 1,
        title: '25×4=100・125×8=1000 の工夫',
        shortTitle: '25×4・125×8',
        description: 'かけ算のじゅんじょや分解で 100・1000 をつくろう',
        exampleText: '25 × 17 × 4 = 1700 / 125 × 24 = 3000',
        answerType: 'integer',
        targetTimeSec: 150,
        requiredClears: 3,
        skillTags: ['trick_25_125'],
        generate: () => {
          const pattern = randInt(0, 3);
          if (pattern === 0) {
            const k = randInt(7, 39);
            return makeIntProblem('I-1', 'I', `25 × ${k} × 4`, k * 100, ['trick_25_125']);
          }
          if (pattern === 1) {
            const k = randInt(3, 19);
            return makeIntProblem('I-1', 'I', `125 × ${k} × 8`, k * 1000, ['trick_25_125']);
          }
          if (pattern === 2) {
            const k = randInt(2, 9);
            const m = k * 4;
            return makeIntProblem('I-1', 'I', `25 × ${m}`, k * 100, ['trick_25_125']);
          }
          const k = randInt(2, 9);
          const m = k * 8;
          return makeIntProblem('I-1', 'I', `125 × ${m}`, k * 1000, ['trick_25_125']);
        },
      },
      {
        id: 'I-2',
        stageId: 'I',
        order: 2,
        title: '分配法則の工夫',
        shortTitle: '分配法則',
        description: '同じ数をまとめて かけてから計算しよう',
        exampleText: '37 × 6 + 37 × 4 = 370',
        answerType: 'integer',
        targetTimeSec: 180,
        requiredClears: 3,
        skillTags: ['trick_distributive'],
        generate: () => {
          const pattern = randInt(0, 3);
          if (pattern === 0) {
            const a = randInt(12, 89);
            const target = pick([10, 100]);
            const b = target === 10 ? randInt(2, 8) : randInt(15, 85);
            const c = target - b;
            return makeIntProblem('I-2', 'I', `${a} × ${b} + ${a} × ${c}`, a * target, ['trick_distributive']);
          }
          if (pattern === 1) {
            const a = randInt(12, 79);
            const diff = pick([10, 100]);
            const c = randInt(3, 25);
            const b = c + diff;
            return makeIntProblem('I-2', 'I', `${a} × ${b} − ${a} × ${c}`, a * diff, ['trick_distributive']);
          }
          if (pattern === 2) {
            const a = randInt(12, 65);
            return makeIntProblem('I-2', 'I', `${a} × 99`, a * 99, ['trick_distributive']);
          }
          const a = randInt(12, 65);
          return makeIntProblem('I-2', 'I', `${a} × 101`, a * 101, ['trick_distributive']);
        },
      },
      {
        id: 'I-3',
        stageId: 'I',
        order: 3,
        title: '0.125＝1/8 を使った小数計算',
        shortTitle: '0.125＝1/8',
        description: '0.125, 0.375, 0.625, 0.875 は 8分のいくつか思い出そう',
        exampleText: '24 × 0.375 = 9',
        answerType: 'integer',
        targetTimeSec: 160,
        requiredClears: 3,
        skillTags: ['trick_eighth_dec'],
        generate: () => {
          const table = [
            { dec: '0.125', num: 1, den: 8 },
            { dec: '0.375', num: 3, den: 8 },
            { dec: '0.625', num: 5, den: 8 },
            { dec: '0.875', num: 7, den: 8 },
            { dec: '0.25', num: 1, den: 4 },
            { dec: '0.75', num: 3, den: 4 },
          ];
          const item = pick(table);
          const mult = randInt(2, 12);
          const a = item.den * mult;
          return makeIntProblem('I-3', 'I', `${a} × ${item.dec}`, item.num * mult, ['trick_eighth_dec']);
        },
      },
      {
        id: 'I-4',
        stageId: 'I',
        order: 4,
        title: '等差数列・連続する数の和',
        shortTitle: '数列の和',
        description: '（はじめ＋おわり）× 個数 ÷ 2 で求めよう',
        exampleText: '1 + 2 + 3 + … + 20 = 210',
        answerType: 'integer',
        targetTimeSec: 220,
        requiredClears: 3,
        skillTags: ['trick_sequence_sum'],
        generate: () => {
          const pattern = randInt(0, 2);
          if (pattern === 0) {
            const n = pick([10, 12, 15, 16, 18, 20, 24, 25, 30]);
            return makeIntProblem(
              'I-4',
              'I',
              `1 + 2 + 3 + … + ${n}`,
              (n * (n + 1)) / 2,
              ['trick_sequence_sum']
            );
          }
          if (pattern === 1) {
            const count = randInt(5, 12);
            const first = randInt(2, 10) * 2;
            const last = first + (count - 1) * 2;
            return makeIntProblem(
              'I-4',
              'I',
              `${first} + ${first + 2} + … + ${last}`,
              ((first + last) * count) / 2,
              ['trick_sequence_sum']
            );
          }
          const mid = randInt(12, 45);
          const half = pick([2, 3]);
          const count = half * 2 + 1;
          const nums = Array.from({ length: count }, (_, i) => mid - half + i);
          const expr = nums.join(' + ');
          return makeIntProblem('I-4', 'I', expr, mid * count, ['trick_sequence_sum']);
        },
      },
    ],
  },
  {
    id: 'J',
    name: 'Stage J：単位換算（受験頻出）',
    subtitle: '面積（a・ha）・体積（L・cm³）・時間の小数変換を完璧に',
    gradeHint: '小4〜小6受験',
    color: '#0d9488',
    steps: [
      {
        id: 'J-1',
        stageId: 'J',
        order: 1,
        title: '長さの単位（mm・cm・m・km）',
        shortTitle: '長さの単位',
        description: '1m = 100cm, 1km = 1000m を使いこなそう',
        exampleText: '1.4 km = 1400 m / 350 m = 0.35 km',
        answerType: 'decimal',
        targetTimeSec: 150,
        requiredClears: 3,
        skillTags: ['unit_length'],
        generate: () => {
          const rules = [
            { from: 'cm', to: 'mm', mult: 10 },
            { from: 'm', to: 'cm', mult: 100 },
            { from: 'km', to: 'm', mult: 1000 },
          ];
          const r = pick(rules);
          const toSmaller = Math.random() < 0.5;
          if (toSmaller) {
            const base = randInt(11, 85); // scaled by 10 -> 1.1..8.5
            const ansScaled = base * r.mult;
            const fromStr = formatScaledDecimal(base, 1);
            const ansStr = formatScaledDecimal(ansScaled, 1);
            return makeDecimalProblem(
              'J-1',
              'J',
              `${fromStr}${r.from}→${r.to}`,
              ansStr,
              ['unit_length'],
              [t(`${fromStr} ${r.from} =`), box(), t(r.to)]
            );
          }
          const val = randInt(2, 95) * (r.mult === 1000 ? 10 : r.mult === 100 ? 5 : 1);
          // val in `to`, convert to `from`
          const decPlaces = r.mult === 1000 ? 3 : r.mult === 100 ? 2 : 1;
          const ansStr = formatScaledDecimal(val, decPlaces);
          return makeDecimalProblem(
            'J-1',
            'J',
            `${val}${r.to}→${r.from}`,
            ansStr,
            ['unit_length'],
            [t(`${val} ${r.to} =`), box(), t(r.from)]
          );
        },
      },
      {
        id: 'J-2',
        stageId: 'J',
        order: 2,
        title: '重さ・かさの単位（g・kg・t・mL・dL・L）',
        shortTitle: '重さ・かさ',
        description: '1kg = 1000g, 1t = 1000kg, 1L = 10dL = 1000mL',
        exampleText: '2.5 kg = 2500 g / 35 dL = 3.5 L',
        answerType: 'decimal',
        targetTimeSec: 160,
        requiredClears: 3,
        skillTags: ['unit_weight_vol'],
        generate: () => {
          const rules = [
            { from: 'kg', to: 'g', mult: 1000, dec: 3 },
            { from: 't', to: 'kg', mult: 1000, dec: 3 },
            { from: 'L', to: 'dL', mult: 10, dec: 1 },
            { from: 'dL', to: 'mL', mult: 100, dec: 2 },
            { from: 'L', to: 'mL', mult: 1000, dec: 3 },
          ];
          const r = pick(rules);
          if (Math.random() < 0.5) {
            const base = randInt(12, 78);
            const fromStr = formatScaledDecimal(base, 1);
            const ansStr = formatScaledDecimal(base * r.mult, 1);
            return makeDecimalProblem(
              'J-2',
              'J',
              `${fromStr}${r.from}→${r.to}`,
              ansStr,
              ['unit_weight_vol'],
              [t(`${fromStr} ${r.from} =`), box(), t(r.to)]
            );
          }
          const val = randInt(2, 65) * (r.mult === 1000 ? 10 : r.mult === 100 ? 5 : 1);
          const ansStr = formatScaledDecimal(val, r.dec);
          return makeDecimalProblem(
            'J-2',
            'J',
            `${val}${r.to}→${r.from}`,
            ansStr,
            ['unit_weight_vol'],
            [t(`${val} ${r.to} =`), box(), t(r.from)]
          );
        },
      },
      {
        id: 'J-3',
        stageId: 'J',
        order: 3,
        title: '面積の単位（cm²・m²・a・ha・km²）',
        shortTitle: '面積の単位',
        description: '1a = 100m², 1ha = 10000m², 1km² = 100ha を定着させよう',
        exampleText: '2.5 ha = 25000 m² / 3 a = 300 m²',
        answerType: 'decimal',
        targetTimeSec: 210,
        requiredClears: 3,
        skillTags: ['unit_area'],
        generate: () => {
          const rules = [
            { from: 'm²', to: 'cm²', mult: 10000, dec: 4 },
            { from: 'a', to: 'm²', mult: 100, dec: 2 },
            { from: 'ha', to: 'a', mult: 100, dec: 2 },
            { from: 'ha', to: 'm²', mult: 10000, dec: 4 },
            { from: 'km²', to: 'ha', mult: 100, dec: 2 },
            { from: 'km²', to: 'm²', mult: 1000000, dec: 6 },
          ];
          const r = pick(rules);
          if (Math.random() < 0.55) {
            const base = randInt(11, 45);
            const fromStr = formatScaledDecimal(base, 1);
            const ansStr = formatScaledDecimal(base * r.mult, 1);
            return makeDecimalProblem(
              'J-3',
              'J',
              `${fromStr}${r.from}→${r.to}`,
              ansStr,
              ['unit_area'],
              [t(`${fromStr} ${r.from} =`), box(), t(r.to)]
            );
          }
          const stepMult = r.mult >= 10000 ? 100 : 5;
          const val = randInt(2, 80) * stepMult;
          const ansStr = formatScaledDecimal(val, r.dec);
          return makeDecimalProblem(
            'J-3',
            'J',
            `${val}${r.to}→${r.from}`,
            ansStr,
            ['unit_area'],
            [t(`${val} ${r.to} =`), box(), t(r.from)]
          );
        },
      },
      {
        id: 'J-4',
        stageId: 'J',
        order: 4,
        title: '体積の単位（cm³・L・m³）',
        shortTitle: '体積の単位',
        description: '1L = 1000cm³, 1m³ = 1000L = 1000000cm³',
        exampleText: '2.4 L = 2400 cm³ / 3500 L = 3.5 m³',
        answerType: 'decimal',
        targetTimeSec: 210,
        requiredClears: 3,
        skillTags: ['unit_volume'],
        generate: () => {
          const rules = [
            { from: 'L', to: 'cm³', mult: 1000, dec: 3 },
            { from: 'm³', to: 'L', mult: 1000, dec: 3 },
            { from: 'dL', to: 'cm³', mult: 100, dec: 2 },
            { from: 'm³', to: 'cm³', mult: 1000000, dec: 6 },
          ];
          const r = pick(rules);
          if (Math.random() < 0.55) {
            const base = randInt(12, 65);
            const fromStr = formatScaledDecimal(base, 1);
            const ansStr = formatScaledDecimal(base * r.mult, 1);
            return makeDecimalProblem(
              'J-4',
              'J',
              `${fromStr}${r.from}→${r.to}`,
              ansStr,
              ['unit_volume'],
              [t(`${fromStr} ${r.from} =`), box(), t(r.to)]
            );
          }
          const stepMult = r.mult === 1000000 ? 10000 : r.mult === 1000 ? 50 : 10;
          const val = randInt(2, 75) * stepMult;
          const ansStr = formatScaledDecimal(val, r.dec);
          return makeDecimalProblem(
            'J-4',
            'J',
            `${val}${r.to}→${r.from}`,
            ansStr,
            ['unit_volume'],
            [t(`${val} ${r.to} =`), box(), t(r.from)]
          );
        },
      },
      {
        id: 'J-5',
        stageId: 'J',
        order: 5,
        title: '時間と小数（秒・分・時間）',
        shortTitle: '時間の単位',
        description: '60進法！ 15分＝0.25時間、0.4時間＝24分 をすぐ出そう',
        exampleText: '15分 = 0.25時間 / 0.3時間 = 18分',
        answerType: 'decimal',
        targetTimeSec: 210,
        requiredClears: 3,
        skillTags: ['unit_time'],
        generate: () => {
          const pattern = randInt(0, 3);
          if (pattern === 0) {
            // minutes -> hours (clean decimal: multiple of 3 or 15 mins)
            const mins = pick([3, 6, 9, 12, 15, 18, 24, 27, 30, 36, 42, 45, 48, 54, 75, 90]);
            const hundredths = Math.round((mins * 100) / 60);
            const ansStr = formatScaledDecimal(hundredths, 2);
            return makeDecimalProblem(
              'J-5',
              'J',
              `${mins}分→時間`,
              ansStr,
              ['unit_time'],
              [t(`${mins} 分 =`), box(), t('時間')]
            );
          }
          if (pattern === 1) {
            // hours (decimal) -> minutes
            const tenths = pick([2, 3, 4, 5, 6, 7, 8, 9, 12, 15, 25]);
            // if 25 -> 0.25? Let's stick to 1-decimal or 0.25/0.75
            if (tenths === 25) {
              return makeDecimalProblem(
                'J-5',
                'J',
                '0.25時間→分',
                '15',
                ['unit_time'],
                [t('0.25 時間 ='), box(), t('分')]
              );
            }
            const fromStr = formatScaledDecimal(tenths, 1);
            const ans = tenths * 6;
            return makeDecimalProblem(
              'J-5',
              'J',
              `${fromStr}時間→分`,
              String(ans),
              ['unit_time'],
              [t(`${fromStr} 時間 =`), box(), t('分')]
            );
          }
          if (pattern === 2) {
            // X時間Y分 -> Z分
            const h = randInt(1, 3);
            const m = randInt(5, 55);
            return makeDecimalProblem(
              'J-5',
              'J',
              `${h}時間${m}分→分`,
              String(h * 60 + m),
              ['unit_time'],
              [t(`${h} 時間 ${m} 分 =`), box(), t('分')]
            );
          }
          // seconds <-> minutes
          if (Math.random() < 0.5) {
            const tenths = randInt(2, 25);
            const fromStr = formatScaledDecimal(tenths, 1);
            return makeDecimalProblem(
              'J-5',
              'J',
              `${fromStr}分→秒`,
              String(tenths * 6),
              ['unit_time'],
              [t(`${fromStr} 分 =`), box(), t('秒')]
            );
          }
          const secs = pick([15, 30, 45, 75, 90, 120, 150, 180, 210]);
          const hundredths = Math.round((secs * 100) / 60);
          return makeDecimalProblem(
            'J-5',
            'J',
            `${secs}秒→分`,
            formatScaledDecimal(hundredths, 2),
            ['unit_time'],
            [t(`${secs} 秒 =`), box(), t('分')]
          );
        },
      },
    ],
  },
];
