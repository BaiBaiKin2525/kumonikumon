import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, RotateCcw, X } from 'lucide-react';
import { AttemptRecordInput } from '../../store/useAppStore';
import { Problem } from '../../types/curriculum';
import { DrillSessionMode } from '../../types/storage';
import { formatTimeMmSs } from '../../utils/dateHelpers';
import { UserAnswerFields, evaluateUserInput, formatExpectedAnswer } from '../../utils/mathHelpers';
import { MathExpression } from '../drill/MathExpression';
import { Scratchpad } from '../drill/Scratchpad';
import { SmartNumpad } from '../drill/SmartNumpad';

interface DrillScreenProps {
  mode: DrillSessionMode;
  stepTitle: string;
  targetTimeSec: number;
  problems: Problem[];
  showTimer: boolean;
  soundEnabled: boolean;
  onComplete: (elapsedSec: number, attempts: AttemptRecordInput[]) => void;
  onCancel: () => void;
}

function playBeep(kind: 'ok' | 'ng', enabled: boolean) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (kind === 'ok') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, ctx.currentTime);
      gain.gain.setValueAtTime(0.07, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
    }
  } catch {
    // Ignore audio context restriction
  }
}

export const DrillScreen: React.FC<DrillScreenProps> = ({
  mode,
  stepTitle,
  targetTimeSec,
  problems,
  showTimer,
  soundEnabled,
  onComplete,
  onCancel,
}) => {
  const [phase, setPhase] = useState<'main' | 'correction'>('main');
  const [mainIndex, setMainIndex] = useState(0);
  const [correctionQueue, setCorrectionQueue] = useState<Problem[]>([]);
  const [correctionIndex, setCorrectionIndex] = useState(0);

  const [fields, setFields] = useState<UserAnswerFields>({ primary: '', secondary: '' });
  const [activeSlot, setActiveSlot] = useState<'primary' | 'secondary'>('primary');
  const [banner, setBanner] = useState<{ kind: 'warn' | 'danger'; text: string } | null>(null);
  const [overlayMark, setOverlayMark] = useState<'ok' | 'ng' | null>(null);
  const [showQuitConfirm, setShowQuitConfirm] = useState(false);

  const [elapsedSec, setElapsedSec] = useState(0);
  const sessionStartRef = useRef(Date.now());
  const questionStartRef = useRef(Date.now());
  const usedScratchpadRef = useRef(false);
  const unreducedFlagRef = useRef(false);
  const attemptsRef = useRef<AttemptRecordInput[]>([]);
  const advancingRef = useRef(false);

  const currentProblem =
    phase === 'main' ? problems[mainIndex] : correctionQueue[correctionIndex];

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - sessionStartRef.current) / 1000));
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  const resetForNextProblem = useCallback(() => {
    setFields({ primary: '', secondary: '' });
    setActiveSlot('primary');
    setBanner(null);
    setOverlayMark(null);
    questionStartRef.current = Date.now();
    usedScratchpadRef.current = false;
    unreducedFlagRef.current = false;
    advancingRef.current = false;
  }, []);

  const handleDigit = useCallback(
    (char: string) => {
      if (advancingRef.current) return;
      setBanner(null);
      setFields((prev) => {
        const cur = prev[activeSlot];
        if (char === '.') {
          if (cur.includes('.')) return prev;
          return { ...prev, [activeSlot]: cur === '' ? '0.' : cur + '.' };
        }
        if (cur.length >= 9) return prev;
        return { ...prev, [activeSlot]: cur + char };
      });
    },
    [activeSlot]
  );

  const handleBackspace = useCallback(() => {
    if (advancingRef.current) return;
    setBanner(null);
    setFields((prev) => ({
      ...prev,
      [activeSlot]: prev[activeSlot].slice(0, -1),
    }));
  }, [activeSlot]);

  const handleClear = useCallback(() => {
    if (advancingRef.current) return;
    setBanner(null);
    setFields({ primary: '', secondary: '' });
    setActiveSlot('primary');
  }, []);

  const advanceFlow = useCallback(
    (newCorrectionQueue: Problem[]) => {
      if (phase === 'main') {
        if (mainIndex + 1 < problems.length) {
          setMainIndex((i) => i + 1);
          resetForNextProblem();
        } else if (newCorrectionQueue.length > 0) {
          setPhase('correction');
          setCorrectionIndex(0);
          resetForNextProblem();
        } else {
          const finalElapsed = Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000));
          onComplete(finalElapsed, attemptsRef.current);
        }
      } else {
        if (correctionIndex + 1 < newCorrectionQueue.length) {
          setCorrectionIndex((i) => i + 1);
          resetForNextProblem();
        } else {
          const finalElapsed = Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000));
          onComplete(finalElapsed, attemptsRef.current);
        }
      }
    },
    [phase, mainIndex, problems.length, correctionIndex, resetForNextProblem, onComplete]
  );

  const handleSubmit = useCallback(() => {
    if (!currentProblem || advancingRef.current) return;
    const evaluation = evaluateUserInput(
      currentProblem.answerType,
      fields,
      currentProblem.answer
    );

    if (evaluation.status === 'incomplete') {
      setBanner({
        kind: 'warn',
        text:
          currentProblem.answerType === 'fraction'
            ? '分子（うえ）と 分母（した）を 両方入れてね'
            : currentProblem.answerType === 'division_rem'
            ? '「商」と「あまり」を 両方入れてね'
            : 'こたえの数字を入れてね',
      });
      return;
    }

    if (evaluation.status === 'unreduced') {
      unreducedFlagRef.current = true;
      playBeep('ng', soundEnabled);
      setBanner({
        kind: 'warn',
        text: '数はあっているよ！まだ 約分（やくぶん）できるよ！',
      });
      return;
    }

    advancingRef.current = true;
    const isCorrect = evaluation.status === 'correct';
    const qElapsedMs = Date.now() - questionStartRef.current;

    if (phase === 'main') {
      attemptsRef.current.push({
        problem: currentProblem,
        userFirstAnswer: evaluation.formattedUserAnswer,
        isCorrectFirstTry: isCorrect,
        isUnreducedFraction: unreducedFlagRef.current,
        elapsedMs: qElapsedMs,
        usedScratchpad: usedScratchpadRef.current,
      });
    }

    if (isCorrect) {
      playBeep('ok', soundEnabled);
      setOverlayMark('ok');
      window.setTimeout(() => {
        advanceFlow(correctionQueue);
      }, 280);
    } else {
      playBeep('ng', soundEnabled);
      setOverlayMark('ng');
      const expectedStr = formatExpectedAnswer(currentProblem.answer);
      const nextQueue =
        phase === 'main'
          ? [...correctionQueue, currentProblem]
          : [...correctionQueue, currentProblem];
      if (phase === 'main' || phase === 'correction') {
        setCorrectionQueue(nextQueue);
      }
      setBanner({
        kind: 'danger',
        text: `こたえは「${expectedStr}」だよ（あとで お直ししよう）`,
      });
      window.setTimeout(() => {
        advanceFlow(nextQueue);
      }, 1150);
    }
  }, [currentProblem, fields, soundEnabled, phase, correctionQueue, advanceFlow]);

  // PC keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showQuitConfirm) return;
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === '.' && currentProblem?.answerType === 'decimal') {
        e.preventDefault();
        handleDigit('.');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      } else if (
        (e.key === 'Tab' || e.key === '/') &&
        (currentProblem?.answerType === 'fraction' || currentProblem?.answerType === 'division_rem')
      ) {
        e.preventDefault();
        setActiveSlot((s) => (s === 'primary' ? 'secondary' : 'primary'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showQuitConfirm, currentProblem, handleDigit, handleBackspace, handleSubmit]);

  if (!currentProblem) return null;

  const progressRatio =
    phase === 'main'
      ? ((mainIndex + 1) / problems.length) * 100
      : ((correctionIndex + 1) / Math.max(1, correctionQueue.length)) * 100;

  return (
    <div className="drill-shell">
      <div className="drill-header">
        <button
          type="button"
          className="icon-btn"
          onClick={() => setShowQuitConfirm(true)}
          style={{ color: '#dc2626', borderColor: '#fecaca' }}
        >
          <X size={16} />
          やめる
        </button>

        <div className="drill-progress-track">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800 }}>
            <span className="nowrap">
              {mode === 'weakness' ? '🔥 苦手克服プリント' : stepTitle}
            </span>
            <span className="nowrap" style={{ color: phase === 'correction' ? '#d97706' : '#2563eb' }}>
              {phase === 'main'
                ? `${mainIndex + 1} / ${problems.length} 問`
                : `お直し ${correctionIndex + 1} / ${correctionQueue.length} 問`}
            </span>
          </div>
          <div className="progress-bar-bg">
            <div
              className="progress-bar-fill"
              style={{
                width: `${progressRatio}%`,
                background: phase === 'correction' ? '#f59e0b' : '#2563eb',
              }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {showTimer && (
            <div
              className="stat-chip"
              style={{
                color: elapsedSec > targetTimeSec ? '#d97706' : '#1e293b',
              }}
            >
              <Clock size={15} />
              <span>{formatTimeMmSs(elapsedSec)}</span>
              <span style={{ fontSize: 11, color: '#64748b' }}>
                / 目標 {formatTimeMmSs(targetTimeSec)}
              </span>
            </div>
          )}
        </div>
      </div>

      {phase === 'correction' && (
        <div
          style={{
            background: '#fef3c7',
            border: '1px solid #fcd34d',
            borderRadius: 12,
            padding: '8px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 14,
            fontWeight: 800,
            color: '#92400e',
          }}
        >
          <RotateCcw size={16} />
          お直しタイム！まちがえた問題を じぶんの力でときなおして 100点にしよう！
        </div>
      )}

      <div className="drill-workspace">
        <div className="drill-left-col">
          <div className="problem-card">
            <MathExpression
              tokens={currentProblem.tokens}
              answerType={currentProblem.answerType}
              userFields={fields}
              activeSlot={activeSlot}
              onSelectSlot={setActiveSlot}
            />

            {currentProblem.hint && !banner && (
              <div style={{ marginTop: 10, fontSize: 13, color: '#64748b', fontWeight: 700 }}>
                💡 {currentProblem.hint}
              </div>
            )}

            {banner && (
              <div className={`feedback-banner ${banner.kind}`}>{banner.text}</div>
            )}

            {overlayMark && (
              <div className={`feedback-overlay-mark ${overlayMark}`}>
                {overlayMark === 'ok' ? '⭕' : '✖'}
              </div>
            )}
          </div>

          <Scratchpad
            problemKey={`${phase}-${phase === 'main' ? mainIndex : correctionIndex}-${currentProblem.id}`}
            onUserDrawn={() => {
              usedScratchpadRef.current = true;
            }}
          />
        </div>

        <SmartNumpad
          answerType={currentProblem.answerType}
          activeSlot={activeSlot}
          onToggleSlot={setActiveSlot}
          onDigit={handleDigit}
          onBackspace={handleBackspace}
          onClear={handleClear}
          onSubmit={handleSubmit}
          disabled={overlayMark !== null}
        />
      </div>

      {showQuitConfirm && (
        <div className="modal-backdrop" onClick={() => setShowQuitConfirm(false)}>
          <div className="modal-card" style={{ maxWidth: 400 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px', fontSize: 19, fontWeight: 900 }}>
              プリントをとちゅうで やめる？
            </h3>
            <p style={{ margin: '0 0 18px', fontSize: 14, color: '#64748b' }}>
              とちゅうで やめると、この回のきろくや シールは つきません。
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '10px 18px', fontSize: 15 }}
                onClick={() => setShowQuitConfirm(false)}
              >
                つづける
              </button>
              <button type="button" className="btn-secondary" onClick={onCancel}>
                ホームへもどる
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
