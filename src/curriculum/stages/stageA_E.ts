import { MathToken, Problem, StageDef, StageId } from '../../types/curriculum';
import { randInt } from '../../utils/mathHelpers';

let seq = 0;
function uid(stepId: string): string {
  seq += 1;
  return `${stepId}-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 6)}`;
}

function t(text: string): MathToken {
  return { kind: 'text', text };
}

function box(): MathToken {
  return { kind: 'box' };
}

function makeIntProblem(
  stepId: string,
  stageId: StageId,
  promptText: string,
  value: number,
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
    answerType: 'integer',
    answer: { type: 'integer', value },
    skillTags,
    hint,
  };
}

export const STAGES_A_TO_E: StageDef[] = [
  {
    id: 'A',
    name: 'Stage A：たし算・ひき算の基礎',
    subtitle: '＋1〜くり上がり・くり下がりをスラスラ暗算',
    gradeHint: '小1〜基礎',
    color: '#2563eb',
    steps: [
      {
        id: 'A-1',
        stageId: 'A',
        order: 1,
        title: 'たし算（＋1〜＋3）',
        shortTitle: '＋1〜＋3',
        description: 'まずは ＋1・＋2・＋3 をリズムよくこたえよう',
        exampleText: '7 + 2 = 9',
        answerType: 'integer',
        targetTimeSec: 60,
        requiredClears: 3,
        skillTags: ['add_small'],
        generate: () => {
          const a = randInt(1, 15);
          const b = randInt(1, 3);
          return makeIntProblem('A-1', 'A', `${a} + ${b}`, a + b, ['add_small']);
        },
      },
      {
        id: 'A-2',
        stageId: 'A',
        order: 2,
        title: '10までの たし算',
        shortTitle: '10まで たし算',
        description: 'こたえが 10 までの たし算を 20問',
        exampleText: '4 + 5 = 9',
        answerType: 'integer',
        targetTimeSec: 70,
        requiredClears: 3,
        skillTags: ['add_within_10'],
        generate: () => {
          const a = randInt(1, 9);
          const b = randInt(1, 10 - a);
          return makeIntProblem('A-2', 'A', `${a} + ${b}`, a + b, ['add_within_10']);
        },
      },
      {
        id: 'A-3',
        stageId: 'A',
        order: 3,
        title: 'くり上がりのある たし算',
        shortTitle: 'くり上がり',
        description: '10のまとまりを作って パッと答えよう',
        exampleText: '8 + 7 = 15',
        answerType: 'integer',
        targetTimeSec: 80,
        requiredClears: 3,
        skillTags: ['add_carry_1d'],
        generate: () => {
          const a = randInt(2, 9);
          const minB = 11 - a;
          const b = randInt(minB, 9);
          return makeIntProblem('A-3', 'A', `${a} + ${b}`, a + b, ['add_carry_1d']);
        },
      },
      {
        id: 'A-4',
        stageId: 'A',
        order: 4,
        title: '10までの ひき算',
        shortTitle: '10まで ひき算',
        description: '10までの かずから ひく れんしゅう',
        exampleText: '9 − 4 = 5',
        answerType: 'integer',
        targetTimeSec: 70,
        requiredClears: 3,
        skillTags: ['sub_within_10'],
        generate: () => {
          const a = randInt(3, 10);
          const b = randInt(1, a - 1);
          return makeIntProblem('A-4', 'A', `${a} − ${b}`, a - b, ['sub_within_10']);
        },
      },
      {
        id: 'A-5',
        stageId: 'A',
        order: 5,
        title: 'くり下がりのある ひき算',
        shortTitle: 'くり下がり',
        description: '11〜18 から 1けたを ひく計算',
        exampleText: '13 − 7 = 6',
        answerType: 'integer',
        targetTimeSec: 85,
        requiredClears: 3,
        skillTags: ['sub_borrow_1d'],
        generate: () => {
          const a = randInt(11, 18);
          const minB = a - 9;
          const b = randInt(minB, 9);
          return makeIntProblem('A-5', 'A', `${a} − ${b}`, a - b, ['sub_borrow_1d']);
        },
      },
      {
        id: 'A-6',
        stageId: 'A',
        order: 6,
        title: '20までの たし算・ひき算ミックス',
        shortTitle: '20まで ミックス',
        description: 'たす・ひく の記号をよく見て 20問',
        exampleText: '8 + 6 = 14 / 15 − 8 = 7',
        answerType: 'integer',
        targetTimeSec: 90,
        requiredClears: 3,
        skillTags: ['add_carry_1d', 'sub_borrow_1d'],
        generate: () => {
          if (Math.random() < 0.5) {
            const a = randInt(3, 9);
            const b = randInt(11 - a, 9);
            return makeIntProblem('A-6', 'A', `${a} + ${b}`, a + b, ['add_carry_1d']);
          }
          const a = randInt(11, 18);
          const b = randInt(a - 9, 9);
          return makeIntProblem('A-6', 'A', `${a} − ${b}`, a - b, ['sub_borrow_1d']);
        },
      },
    ],
  },
  {
    id: 'B',
    name: 'Stage B：2けた・3けたの加減',
    subtitle: 'くり上がり・くり下がりの筆算・暗算を定着',
    gradeHint: '小1〜小2',
    color: '#0891b2',
    steps: [
      {
        id: 'B-1',
        stageId: 'B',
        order: 1,
        title: '何十の たし算・ひき算',
        shortTitle: '何十の加減',
        description: '10のまとまりで 考える計算',
        exampleText: '40 + 80 = 120',
        answerType: 'integer',
        targetTimeSec: 80,
        requiredClears: 3,
        skillTags: ['add_tens', 'sub_tens'],
        generate: () => {
          if (Math.random() < 0.5) {
            const a = randInt(1, 9) * 10;
            const b = randInt(1, 9) * 10;
            return makeIntProblem('B-1', 'B', `${a} + ${b}`, a + b, ['add_tens']);
          }
          const a = randInt(4, 15) * 10;
          const b = randInt(1, a / 10 - 1) * 10;
          return makeIntProblem('B-1', 'B', `${a} − ${b}`, a - b, ['sub_tens']);
        },
      },
      {
        id: 'B-2',
        stageId: 'B',
        order: 2,
        title: '2けた ＋ 1けた（くり上がり）',
        shortTitle: '2けた＋1けた',
        description: '一の位のくり上がりを 暗算でパッと',
        exampleText: '47 + 6 = 53',
        answerType: 'integer',
        targetTimeSec: 100,
        requiredClears: 3,
        skillTags: ['add_2d_1d'],
        generate: () => {
          const tens = randInt(1, 8) * 10;
          const ones = randInt(2, 9);
          const a = tens + ones;
          const b = randInt(10 - ones, 9);
          return makeIntProblem('B-2', 'B', `${a} + ${b}`, a + b, ['add_2d_1d']);
        },
      },
      {
        id: 'B-3',
        stageId: 'B',
        order: 3,
        title: '2けた − 1けた（くり下がり）',
        shortTitle: '2けた−1けた',
        description: '十の位から 10 を借りる計算',
        exampleText: '52 − 7 = 45',
        answerType: 'integer',
        targetTimeSec: 110,
        requiredClears: 3,
        skillTags: ['sub_2d_1d'],
        generate: () => {
          const tens = randInt(2, 9) * 10;
          const ones = randInt(0, 8);
          const a = tens + ones;
          const b = randInt(ones + 1, 9);
          return makeIntProblem('B-3', 'B', `${a} − ${b}`, a - b, ['sub_2d_1d']);
        },
      },
      {
        id: 'B-4',
        stageId: 'B',
        order: 4,
        title: '2けた ＋ 2けた',
        shortTitle: '2けた＋2けた',
        description: 'くり上がりを含む 2けた同士のたし算',
        exampleText: '58 + 37 = 95',
        answerType: 'integer',
        targetTimeSec: 140,
        requiredClears: 3,
        skillTags: ['add_2d_2d'],
        generate: () => {
          const a = randInt(15, 89);
          const b = randInt(12, 99);
          return makeIntProblem('B-4', 'B', `${a} + ${b}`, a + b, ['add_2d_2d']);
        },
      },
      {
        id: 'B-5',
        stageId: 'B',
        order: 5,
        title: '2けた − 2けた',
        shortTitle: '2けた−2けた',
        description: 'くり下がりを含む 2けた同士のひき算',
        exampleText: '83 − 47 = 36',
        answerType: 'integer',
        targetTimeSec: 150,
        requiredClears: 3,
        skillTags: ['sub_2d_2d'],
        generate: () => {
          const a = randInt(31, 98);
          const b = randInt(12, a - 11);
          return makeIntProblem('B-5', 'B', `${a} − ${b}`, a - b, ['sub_2d_2d']);
        },
      },
      {
        id: 'B-6',
        stageId: 'B',
        order: 6,
        title: '3けたの たし算・ひき算',
        shortTitle: '3けた加減',
        description: 'メモ欄の筆算もつかって 正確に計算しよう',
        exampleText: '438 + 275 = 713',
        answerType: 'integer',
        targetTimeSec: 200,
        requiredClears: 3,
        skillTags: ['add_3d', 'sub_3d'],
        generate: () => {
          if (Math.random() < 0.5) {
            const a = randInt(120, 799);
            const b = randInt(110, 899);
            return makeIntProblem('B-6', 'B', `${a} + ${b}`, a + b, ['add_3d']);
          }
          const a = randInt(300, 989);
          const b = randInt(112, a - 105);
          return makeIntProblem('B-6', 'B', `${a} − ${b}`, a - b, ['sub_3d']);
        },
      },
    ],
  },
  {
    id: 'C',
    name: 'Stage C：かけ算（九九〜筆算）',
    subtitle: '九九の完全定着から 2けた×2けたまで',
    gradeHint: '小2〜小3',
    color: '#059669',
    steps: [
      {
        id: 'C-1',
        stageId: 'C',
        order: 1,
        title: '九九（2〜5のだん）',
        shortTitle: '九九 2〜5',
        description: '2・3・4・5 のだんを スピード暗算',
        exampleText: '4 × 7 = 28',
        answerType: 'integer',
        targetTimeSec: 60,
        requiredClears: 3,
        skillTags: ['kuku_low'],
        generate: () => {
          const a = randInt(2, 5);
          const b = randInt(1, 9);
          return makeIntProblem('C-1', 'C', `${a} × ${b}`, a * b, ['kuku_low']);
        },
      },
      {
        id: 'C-2',
        stageId: 'C',
        order: 2,
        title: '九九（6〜9のだん）',
        shortTitle: '九九 6〜9',
        description: 'まちがえやすい 6〜9 のだんを徹底反復',
        exampleText: '7 × 8 = 56',
        answerType: 'integer',
        targetTimeSec: 70,
        requiredClears: 3,
        skillTags: ['kuku_high'],
        generate: () => {
          const a = randInt(6, 9);
          const b = randInt(2, 9);
          return makeIntProblem('C-2', 'C', `${a} × ${b}`, a * b, ['kuku_high']);
        },
      },
      {
        id: 'C-3',
        stageId: 'C',
        order: 3,
        title: '九九 ランダム総仕上げ',
        shortTitle: '九九 全だん',
        description: '全だんミックスで 1問3秒をめざそう',
        exampleText: '8 × 6 = 48',
        answerType: 'integer',
        targetTimeSec: 65,
        requiredClears: 3,
        skillTags: ['kuku_all'],
        generate: () => {
          const a = randInt(2, 9);
          const b = randInt(2, 9);
          return makeIntProblem('C-3', 'C', `${a} × ${b}`, a * b, ['kuku_all']);
        },
      },
      {
        id: 'C-4',
        stageId: 'C',
        order: 4,
        title: '何十・何百のかけ算',
        shortTitle: '0のつくかけ算',
        description: '0 の数に気をつけて パッと計算',
        exampleText: '40 × 60 = 2400',
        answerType: 'integer',
        targetTimeSec: 90,
        requiredClears: 3,
        skillTags: ['mul_tens'],
        generate: () => {
          const mode = randInt(0, 2);
          if (mode === 0) {
            const a = randInt(2, 9) * 10;
            const b = randInt(2, 9);
            return makeIntProblem('C-4', 'C', `${a} × ${b}`, a * b, ['mul_tens']);
          }
          if (mode === 1) {
            const a = randInt(2, 9) * 100;
            const b = randInt(2, 9);
            return makeIntProblem('C-4', 'C', `${a} × ${b}`, a * b, ['mul_tens']);
          }
          const a = randInt(2, 9) * 10;
          const b = randInt(2, 9) * 10;
          return makeIntProblem('C-4', 'C', `${a} × ${b}`, a * b, ['mul_tens']);
        },
      },
      {
        id: 'C-5',
        stageId: 'C',
        order: 5,
        title: '2けた × 1けた',
        shortTitle: '2けた×1けた',
        description: '暗算でも筆算でもOK！正確に20問',
        exampleText: '37 × 6 = 222',
        answerType: 'integer',
        targetTimeSec: 150,
        requiredClears: 3,
        skillTags: ['mul_2d_1d'],
        generate: () => {
          const a = randInt(12, 98);
          const b = randInt(2, 9);
          return makeIntProblem('C-5', 'C', `${a} × ${b}`, a * b, ['mul_2d_1d']);
        },
      },
      {
        id: 'C-6',
        stageId: 'C',
        order: 6,
        title: '3けた × 1けた',
        shortTitle: '3けた×1けた',
        description: 'くり上がりに気をつけて 筆算しよう',
        exampleText: '248 × 7 = 1736',
        answerType: 'integer',
        targetTimeSec: 200,
        requiredClears: 3,
        skillTags: ['mul_3d_1d'],
        generate: () => {
          const a = randInt(105, 899);
          const b = randInt(2, 9);
          return makeIntProblem('C-6', 'C', `${a} × ${b}`, a * b, ['mul_3d_1d']);
        },
      },
      {
        id: 'C-7',
        stageId: 'C',
        order: 7,
        title: '2けた × 2けた',
        shortTitle: '2けた×2けた',
        description: '手書きメモを使って 2けた×2けたを完全マスター',
        exampleText: '46 × 28 = 1288',
        answerType: 'integer',
        targetTimeSec: 260,
        requiredClears: 3,
        skillTags: ['mul_2d_2d'],
        generate: () => {
          const a = randInt(12, 89);
          const b = randInt(12, 89);
          return makeIntProblem('C-7', 'C', `${a} × ${b}`, a * b, ['mul_2d_2d']);
        },
      },
    ],
  },
  {
    id: 'D',
    name: 'Stage D：わり算（基礎〜筆算）',
    subtitle: '九九の逆・あまりのあるわり算・2けたでわる筆算',
    gradeHint: '小3〜小4',
    color: '#d97706',
    steps: [
      {
        id: 'D-1',
        stageId: 'D',
        order: 1,
        title: '九九の逆の わり算',
        shortTitle: '九九わり算',
        description: 'わり切れる 基本のわり算',
        exampleText: '56 ÷ 7 = 8',
        answerType: 'integer',
        targetTimeSec: 70,
        requiredClears: 3,
        skillTags: ['div_basic'],
        generate: () => {
          const b = randInt(2, 9);
          const q = randInt(2, 9);
          const a = b * q;
          return makeIntProblem('D-1', 'D', `${a} ÷ ${b}`, q, ['div_basic']);
        },
      },
      {
        id: 'D-2',
        stageId: 'D',
        order: 2,
        title: 'あまりのある わり算',
        shortTitle: 'あまりあり',
        description: '商と あまり（わる数より小さい）を答えよう',
        exampleText: '29 ÷ 4 = 7 あまり 1',
        answerType: 'division_rem',
        targetTimeSec: 120,
        requiredClears: 3,
        skillTags: ['div_remainder'],
        generate: () => {
          const b = randInt(2, 9);
          const q = randInt(2, 9);
          const r = randInt(1, b - 1);
          const a = b * q + r;
          const promptText = `${a} ÷ ${b}`;
          return {
            id: uid('D-2'),
            stepId: 'D-2',
            stageId: 'D',
            signature: promptText,
            tokens: [t(`${promptText} =`)],
            promptText,
            answerType: 'division_rem',
            answer: { type: 'division_rem', quotient: q, remainder: r },
            skillTags: ['div_remainder'],
          };
        },
      },
      {
        id: 'D-3',
        stageId: 'D',
        order: 3,
        title: '2けた ÷ 1けた（わり切れる）',
        shortTitle: '2けた÷1けた',
        description: '商が2けたになる 基本のわり算',
        exampleText: '72 ÷ 3 = 24',
        answerType: 'integer',
        targetTimeSec: 160,
        requiredClears: 3,
        skillTags: ['div_2d_1d'],
        generate: () => {
          const b = randInt(2, 8);
          const maxQ = Math.floor(99 / b);
          const q = randInt(11, maxQ);
          const a = b * q;
          return makeIntProblem('D-3', 'D', `${a} ÷ ${b}`, q, ['div_2d_1d']);
        },
      },
      {
        id: 'D-4',
        stageId: 'D',
        order: 4,
        title: '2けた ÷ 1けた（あまりあり）',
        shortTitle: '2けた÷1けた(余)',
        description: '筆算メモをつかって 商とあまりを求めよう',
        exampleText: '85 ÷ 6 = 14 あまり 1',
        answerType: 'division_rem',
        targetTimeSec: 190,
        requiredClears: 3,
        skillTags: ['div_2d_1d_rem'],
        generate: () => {
          const b = randInt(3, 9);
          const maxQ = Math.floor(98 / b);
          const q = randInt(10, maxQ);
          const r = randInt(1, Math.min(b - 1, 99 - b * q));
          const a = b * q + r;
          const promptText = `${a} ÷ ${b}`;
          return {
            id: uid('D-4'),
            stepId: 'D-4',
            stageId: 'D',
            signature: promptText,
            tokens: [t(`${promptText} =`)],
            promptText,
            answerType: 'division_rem',
            answer: { type: 'division_rem', quotient: q, remainder: r },
            skillTags: ['div_2d_1d_rem'],
          };
        },
      },
      {
        id: 'D-5',
        stageId: 'D',
        order: 5,
        title: '3けた ÷ 1けた（わり切れる）',
        shortTitle: '3けた÷1けた',
        description: '3けたのわり算を 筆算で正確に',
        exampleText: '504 ÷ 6 = 84',
        answerType: 'integer',
        targetTimeSec: 220,
        requiredClears: 3,
        skillTags: ['div_3d_1d'],
        generate: () => {
          const b = randInt(2, 9);
          const minQ = Math.ceil(100 / b);
          const maxQ = Math.floor(999 / b);
          const q = randInt(Math.max(15, minQ), Math.min(180, maxQ));
          const a = b * q;
          return makeIntProblem('D-5', 'D', `${a} ÷ ${b}`, q, ['div_3d_1d']);
        },
      },
      {
        id: 'D-6',
        stageId: 'D',
        order: 6,
        title: '2けた・3けた ÷ 2けた',
        shortTitle: '2けたでわる',
        description: '仮の商を立てて 2けたでわる練習',
        exampleText: '432 ÷ 18 = 24',
        answerType: 'integer',
        targetTimeSec: 250,
        requiredClears: 3,
        skillTags: ['div_by_2d'],
        generate: () => {
          const b = randInt(11, 48);
          const q = randInt(4, Math.min(35, Math.floor(990 / b)));
          const a = b * q;
          return makeIntProblem('D-6', 'D', `${a} ÷ ${b}`, q, ['div_by_2d']);
        },
      },
    ],
  },
  {
    id: 'E',
    name: 'Stage E：四則混合と かっこの計算',
    subtitle: '計算のじゅんじょ（×÷優先・かっこ）をミスなく解く',
    gradeHint: '小4基礎',
    color: '#7c3aed',
    steps: [
      {
        id: 'E-1',
        stageId: 'E',
        order: 1,
        title: '×・÷ を先に計算する式',
        shortTitle: '×÷を先に',
        description: '＋・− より先に ×・÷ を計算しよう',
        exampleText: '12 + 4 × 5 = 32',
        answerType: 'integer',
        targetTimeSec: 150,
        requiredClears: 3,
        skillTags: ['order_mul_div'],
        generate: () => {
          const pattern = randInt(0, 3);
          if (pattern === 0) {
            const b = randInt(2, 9);
            const c = randInt(2, 9);
            const a = randInt(3, 30);
            return makeIntProblem('E-1', 'E', `${a} + ${b} × ${c}`, a + b * c, ['order_mul_div']);
          }
          if (pattern === 1) {
            const b = randInt(2, 9);
            const c = randInt(2, 9);
            const prod = b * c;
            const a = randInt(prod + 2, prod + 30);
            return makeIntProblem('E-1', 'E', `${a} − ${b} × ${c}`, a - prod, ['order_mul_div']);
          }
          if (pattern === 2) {
            const c = randInt(2, 9);
            const q = randInt(2, 12);
            const b = c * q;
            const a = randInt(3, 30);
            return makeIntProblem('E-1', 'E', `${a} + ${b} ÷ ${c}`, a + q, ['order_mul_div']);
          }
          const c = randInt(2, 9);
          const q = randInt(2, 9);
          const b = c * q;
          const a = randInt(q + 2, q + 30);
          return makeIntProblem('E-1', 'E', `${a} − ${b} ÷ ${c}`, a - q, ['order_mul_div']);
        },
      },
      {
        id: 'E-2',
        stageId: 'E',
        order: 2,
        title: 'かっこ（ ）のある計算',
        shortTitle: 'かっこ優先',
        description: '（ ）のなかを 先に計算しよう',
        exampleText: '(8 + 4) × 5 = 60',
        answerType: 'integer',
        targetTimeSec: 160,
        requiredClears: 3,
        skillTags: ['order_parens'],
        generate: () => {
          const pattern = randInt(0, 3);
          if (pattern === 0) {
            const a = randInt(3, 18);
            const b = randInt(2, 15);
            const c = randInt(2, 9);
            return makeIntProblem('E-2', 'E', `(${a} + ${b}) × ${c}`, (a + b) * c, ['order_parens']);
          }
          if (pattern === 1) {
            const b = randInt(2, 12);
            const diff = randInt(2, 15);
            const a = b + diff;
            const c = randInt(2, 9);
            return makeIntProblem('E-2', 'E', `${c} × (${a} − ${b})`, c * diff, ['order_parens']);
          }
          if (pattern === 2) {
            const c = randInt(2, 9);
            const q = randInt(2, 12);
            const sum = c * q;
            const a = randInt(2, sum - 2);
            const b = sum - a;
            return makeIntProblem('E-2', 'E', `(${a} + ${b}) ÷ ${c}`, q, ['order_parens']);
          }
          const q = randInt(2, 9);
          const diff = randInt(2, 9);
          const a = q * diff;
          const c = randInt(2, 12);
          const b = c + diff;
          return makeIntProblem('E-2', 'E', `${a} ÷ (${b} − ${c})`, q, ['order_parens']);
        },
      },
      {
        id: 'E-3',
        stageId: 'E',
        order: 3,
        title: '3〜4項の 四則混合計算',
        shortTitle: '四則混合',
        description: '左から順と ×÷優先を 見きわめよう',
        exampleText: '24 − 3 × 5 + 8 = 17',
        answerType: 'integer',
        targetTimeSec: 210,
        requiredClears: 3,
        skillTags: ['order_mul_div', 'order_multi_term'],
        generate: () => {
          const pattern = randInt(0, 2);
          if (pattern === 0) {
            const b = randInt(2, 9);
            const c = randInt(2, 9);
            const a = randInt(b * c + 2, b * c + 25);
            const d = randInt(2, 20);
            return makeIntProblem(
              'E-3',
              'E',
              `${a} − ${b} × ${c} + ${d}`,
              a - b * c + d,
              ['order_mul_div', 'order_multi_term']
            );
          }
          if (pattern === 1) {
            const a = randInt(2, 9);
            const b = randInt(2, 9);
            const d = randInt(2, 8);
            const q = randInt(2, 9);
            const c = d * q;
            return makeIntProblem(
              'E-3',
              'E',
              `${a} × ${b} + ${c} ÷ ${d}`,
              a * b + q,
              ['order_mul_div', 'order_multi_term']
            );
          }
          const d = randInt(2, 8);
          const q = randInt(2, 8);
          const c = d * q;
          const a = randInt(4, 15);
          const b = randInt(3, 12);
          return makeIntProblem(
            'E-3',
            'E',
            `${a} × ${b} − ${c} ÷ ${d}`,
            a * b - q,
            ['order_mul_div', 'order_multi_term']
          );
        },
      },
      {
        id: 'E-4',
        stageId: 'E',
        order: 4,
        title: 'かっこと四則が混ざる計算',
        shortTitle: 'かっこ＋四則',
        description: '中学受験の 四則混合の土台を仕上げよう',
        exampleText: '40 − (6 + 3 × 4) = 22',
        answerType: 'integer',
        targetTimeSec: 240,
        requiredClears: 3,
        skillTags: ['order_parens', 'order_multi_term'],
        generate: () => {
          const pattern = randInt(0, 2);
          if (pattern === 0) {
            const b = randInt(2, 9);
            const c = randInt(2, 8);
            const d = randInt(2, 8);
            const inner = b + c * d;
            const a = randInt(inner + 3, inner + 35);
            return makeIntProblem(
              'E-4',
              'E',
              `${a} − (${b} + ${c} × ${d})`,
              a - inner,
              ['order_parens', 'order_multi_term']
            );
          }
          if (pattern === 1) {
            const a = randInt(2, 12);
            const b = randInt(2, 10);
            const c = randInt(2, 8);
            const d = randInt(2, 9);
            const inner = (a + b) * c;
            return makeIntProblem(
              'E-4',
              'E',
              `(${a} + ${b}) × ${c} − ${d}`,
              inner - d,
              ['order_parens', 'order_multi_term']
            );
          }
          const c = randInt(2, 7);
          const q = randInt(2, 10);
          const diff = c * q;
          const b = randInt(3, 15);
          const a = b + diff;
          const d = randInt(2, 9);
          return makeIntProblem(
            'E-4',
            'E',
            `(${a} − ${b}) ÷ ${c} × ${d}`,
            q * d,
            ['order_parens', 'order_multi_term']
          );
        },
      },
    ],
  },
];

export { box };
