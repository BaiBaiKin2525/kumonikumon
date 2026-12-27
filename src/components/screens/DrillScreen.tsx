import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Keyboard, PenTool, RotateCcw, X } from 'lucide-react';
import { AttemptRecordInput } from '../../store/useAppStore';
import { Problem } from '../../types/curriculum';
import { DrillSessionMode, InputMode } from '../../types/storage';
import { formatTimeMmSs } from '../../utils/dateHelpers';
import { UserAnswerFields, evaluateUserInput, formatExpectedAnswer } from '../../utils/mathHelpers';
import { playAnswerBeep } from '../../utils/sound';
import { FastTapButton } from '../common/FastTapButton';
import { HandwritingPad } from '../drill/HandwritingPad';
import { MathExpression } from '../drill/MathExpression';
import { Scratchpad } from '../drill/Scratchpad';
import { SmartNumpad } from '../drill/SmartNumpad';

interface DrillScreenProps {
  mode: DrillSessionMode;
  stepTitle: string;
  targetTimeSec: number;
  problems: Problem[];
  inputMode: InputMode;
  onChangeInputMode: (mode: InputMode) => void;
  showTimer: boolean;
  soundEnabled: boolean;
  onComplete: (elapsedSec: number, attempts: AttemptRecordInput[]) => void;
  onCancel: () => void;
}

export const DrillScreen: React.FC<DrillScreenProps> = ({
  mode,
  stepTitle,
  targetTimeSec,
  problems,
  inputMode,
  onChangeInputMode,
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
  const fieldsRef = useRef<UserAnswerFields>(fields);
  fieldsRef.current = fields;

  const [activeSlot, setActiveSlot] = useState<'primary' | 'secondary'>('primary');
  const [banner, setBanner] = useState<{ kind: 'warn' | 'danger'; text: string } | null>(null);
  const [overlayMark, setOverlayMark] = useState<'ok' | 'ng' | null>(null);
  const [showQuitConfirm, setShowQuitConfirm] = useState(false);
  const [memoCollapsed, setMemoCollapsed] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);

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
    const empty = { primary: '', secondary: '' };
    fieldsRef.current = empty;
    setFields(empty);
    setActiveSlot('primary');
    setBanner(null);
    setOverlayMark(null);
    setHintOpen(false);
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
        let nextVal = cur;
        if (char === '.') {
          if (cur.includes('.')) return prev;
          nextVal = cur === '' ? '0.' : cur + '.';
        } else {
          if (cur.length >= 9) return prev;
          nextVal = cur + char;
        }
        const next = { ...prev, [activeSlot]: nextVal };
        fieldsRef.current = next;
        return next;
      });
    },
    [activeSlot]
  );

  const handleBackspace = useCallback(() => {
    if (advancingRef.current) return;
    setBanner(null);
    setFields((prev) => {
      const next = { ...prev, [activeSlot]: prev[activeSlot].slice(0, -1) };
      fieldsRef.current = next;
      return next;
    });
  }, [activeSlot]);

  const handleClear = useCallback(() => {
    if (advancingRef.current) return;
    setBanner(null);
    const empty = { primary: '', secondary: '' };
    fieldsRef.current = empty;
    setFields(empty);
    setActiveSlot('primary');
  }, []);

  const handleHandwritingRecognized = useCallback((next: UserAnswerFields) => {
    if (advancingRef.current) return;
    setBanner(null);
    fieldsRef.current = next;
    setFields(next);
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
    const latestFields = fieldsRef.current;
    const evaluation = evaluateUserInput(
      currentProblem.answerType,
      latestFields,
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
      playAnswerBeep('ng', soundEnabled);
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
      playAnswerBeep('ok', soundEnabled);
      setOverlayMark('ok');
      window.setTimeout(() => {
        advanceFlow(correctionQueue);
      }, 160);
    } else {
      playAnswerBeep('ng', soundEnabled);
      setOverlayMark('ng');
      const expectedStr = formatExpectedAnswer(currentProblem.answer);
      const nextQueue = [...correctionQueue, currentProblem];
      setCorrectionQueue(nextQueue);
      setBanner({
        kind: 'danger',
        text: `こたえは「${expectedStr}」だよ（あとで お直ししよう）`,
      });
      window.setTimeout(() => {
        advanceFlow(nextQueue);
      }, 1050);
    }
  }, [currentProblem, soundEnabled, phase, correctionQueue, advanceFlow]);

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

  const problemKey = `${phase}-${phase === 'main' ? mainIndex : correctionIndex}-${currentProblem.id}`;

  return (
    <div className="drill-shell">
      <div className="drill-header">
        <FastTapButton
          className="icon-btn"
          onTap={() => setShowQuitConfirm(true)}
          style={{ color: '#dc2626', borderColor: '#fecaca' }}
        >
          <X size={16} />
          やめる
        </FastTapButton>

        <div className="drill-progress-track">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800, gap: 8 }}>
            <span className="nowrap" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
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

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div className="mode-switch-group" role="group" aria-label="入力モード切替">
            <FastTapButton
              className={`mode-switch-btn ${inputMode === 'numpad' ? 'active' : ''}`}
              soundEnabled={soundEnabled}
              onTap={() => onChangeInputMode('numpad')}
            >
              <Keyboard size={14} />
              テンキー
            </FastTapButton>
            <FastTapButton
              className={`mode-switch-btn ${inputMode === 'handwriting' ? 'active' : ''}`}
              soundEnabled={soundEnabled}
              onTap={() => onChangeInputMode('handwriting')}
            >
              <PenTool size={14} />
              手書き
            </FastTapButton>
          </div>

          {showTimer && (
            <div
              className="stat-chip drill-timer-chip"
              style={{
                color: elapsedSec > targetTimeSec ? '#d97706' : '#1e293b',
              }}
            >
              <Clock size={14} />
              <span>{formatTimeMmSs(elapsedSec)}</span>
              <span className="drill-target-hint">
                / {formatTimeMmSs(targetTimeSec)}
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
            borderRadius: 10,
            padding: '5px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 13,
            fontWeight: 800,
            color: '#92400e',
            flexShrink: 0,
          }}
        >
          <RotateCcw size={15} />
          お直しタイム！まちがえた問題を じぶんの力でときなおして 100点にしよう！
        </div>
      )}

      <div className={`drill-workspace ${inputMode === 'handwriting' ? 'mode-handwriting' : 'mode-numpad'}`}>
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
              currentProblem.autoShowHint || hintOpen ? (
                <div className="problem-hint-box">💡 {currentProblem.hint}</div>
              ) : (
                <FastTapButton
                  className="hint-toggle-btn"
                  soundEnabled={soundEnabled}
                  onTap={() => setHintOpen(true)}
                >
                  💡 ヒントを見る
                </FastTapButton>
              )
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
            problemKey={problemKey}
            collapsed={memoCollapsed}
            onToggleCollapse={() => setMemoCollapsed((v) => !v)}
            onUserDrawn={() => {
              usedScratchpadRef.current = true;
            }}
          />
        </div>

        {inputMode === 'handwriting' ? (
          <HandwritingPad
            problemKey={problemKey}
            answerType={currentProblem.answerType}
            userFields={fields}
            onRecognizedChange={handleHandwritingRecognized}
            onSubmit={handleSubmit}
            soundEnabled={soundEnabled}
            disabled={overlayMark !== null}
          />
        ) : (
          <SmartNumpad
            answerType={currentProblem.answerType}
            activeSlot={activeSlot}
            onToggleSlot={setActiveSlot}
            onDigit={handleDigit}
            onBackspace={handleBackspace}
            onClear={handleClear}
            onSubmit={handleSubmit}
            soundEnabled={soundEnabled}
            disabled={overlayMark !== null}
          />
        )}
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
              <FastTapButton
                className="btn-primary"
                style={{ padding: '10px 18px', fontSize: 15 }}
                onTap={() => setShowQuitConfirm(false)}
              >
                つづける
              </FastTapButton>
              <FastTapButton className="btn-secondary" onTap={onCancel}>
                ホームへもどる
              </FastTapButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
