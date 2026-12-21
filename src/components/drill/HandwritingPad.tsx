import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { AnswerType } from '../../types/curriculum';
import { recognizeHandwrittenNumber, Stroke } from '../../utils/handwritingRecognizer';
import { UserAnswerFields } from '../../utils/mathHelpers';
import { FastTapButton } from '../common/FastTapButton';

interface SingleCanvasBoxProps {
  label: string;
  placeholder: string;
  valuePreview: string;
  strokes: Stroke[];
  allowDecimal: boolean;
  onStrokesChange: (next: Stroke[]) => void;
  disabled?: boolean;
}

const SingleCanvasBox: React.FC<SingleCanvasBoxProps> = ({
  label,
  placeholder,
  valuePreview,
  strokes,
  allowDecimal,
  onStrokesChange,
  disabled = false,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const currentStrokeRef = useRef<Stroke | null>(null);
  const activePointerRef = useRef<number | null>(null);

  const redraw = useCallback((strokeList: Stroke[], liveStroke: Stroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle baseline guide
    ctx.save();
    ctx.strokeStyle = '#dbeafe';
    ctx.lineWidth = 1 * dpr;
    ctx.setLineDash([6 * dpr, 6 * dpr]);
    const baseY = Math.floor(canvas.height * 0.78);
    ctx.beginPath();
    ctx.moveTo(12 * dpr, baseY);
    ctx.lineTo(canvas.width - 12 * dpr, baseY);
    ctx.stroke();
    ctx.restore();

    const drawOne = (s: Stroke) => {
      if (s.length === 0) return;
      ctx.save();
      ctx.strokeStyle = '#1d4ed8';
      ctx.fillStyle = '#1d4ed8';
      ctx.lineWidth = 4.2 * dpr;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (s.length === 1) {
        ctx.beginPath();
        ctx.arc(s[0].x * dpr, s[0].y * dpr, 3 * dpr, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(s[0].x * dpr, s[0].y * dpr);
        for (let i = 1; i < s.length; i++) {
          ctx.lineTo(s[i].x * dpr, s[i].y * dpr);
        }
        ctx.stroke();
      }
      ctx.restore();
    };

    for (const s of strokeList) drawOne(s);
    if (liveStroke) drawOne(liveStroke);
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    let rafId = 0;

    const applyResize = () => {
      const rect = wrap.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.floor(rect.width * dpr);
      const h = Math.floor(rect.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      redraw(strokes, currentStrokeRef.current);
    };

    const schedule = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(applyResize);
    };

    applyResize();
    const ro = new ResizeObserver(schedule);
    ro.observe(wrap);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [strokes, redraw]);

  useEffect(() => {
    redraw(strokes, null);
  }, [strokes, redraw]);

  const toLocalPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    activePointerRef.current = e.pointerId;
    canvasRef.current?.setPointerCapture(e.pointerId);
    const pt = toLocalPt(e);
    currentStrokeRef.current = [pt];
    redraw(strokes, currentStrokeRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerRef.current !== e.pointerId || !currentStrokeRef.current) return;
    e.preventDefault();
    const pt = toLocalPt(e);
    const cur = currentStrokeRef.current;
    const last = cur[cur.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2.2) {
      cur.push(pt);
      redraw(strokes, cur);
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerRef.current !== e.pointerId || !currentStrokeRef.current) return;
    activePointerRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const finished = currentStrokeRef.current;
    currentStrokeRef.current = null;
    if (finished.length > 0) {
      onStrokesChange([...strokes, finished]);
    }
  };

  return (
    <div className="hw-box-group">
      <div className="hw-box-head">
        <span style={{ fontSize: 12, fontWeight: 800, color: '#475569' }}>{label}</span>
        <span className="hw-preview-pill">
          認識：{valuePreview || (allowDecimal ? '数字・小数点を書いてね' : placeholder)}
        </span>
      </div>
      <div className="hw-canvas-wrap" ref={wrapRef}>
        {strokes.length === 0 && (
          <div className="hw-placeholder" aria-hidden="true">
            {placeholder}
          </div>
        )}
        <canvas
          ref={canvasRef}
          className="hw-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
      </div>
    </div>
  );
};

interface HandwritingPadProps {
  problemKey: string;
  answerType: AnswerType;
  userFields: UserAnswerFields;
  onRecognizedChange: (next: UserAnswerFields) => void;
  onSubmit: () => void;
  soundEnabled?: boolean;
  disabled?: boolean;
}

export const HandwritingPad: React.FC<HandwritingPadProps> = ({
  problemKey,
  answerType,
  userFields,
  onRecognizedChange,
  onSubmit,
  soundEnabled = true,
  disabled = false,
}) => {
  const [primaryStrokes, setPrimaryStrokes] = useState<Stroke[]>([]);
  const [secondaryStrokes, setSecondaryStrokes] = useState<Stroke[]>([]);
  const lastEditedRef = useRef<'primary' | 'secondary'>('primary');
  const timerRef = useRef<number | null>(null);

  // Reset strokes cleanly on each new problem
  useEffect(() => {
    setPrimaryStrokes([]);
    setSecondaryStrokes([]);
    lastEditedRef.current = 'primary';
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, [problemKey]);

  const runRecognize = useCallback(
    (pStrokes: Stroke[], sStrokes: Stroke[]) => {
      const allowDecimal = answerType === 'decimal';
      const pRes = recognizeHandwrittenNumber(pStrokes, { allowDecimal });
      const sRes =
        answerType === 'fraction' || answerType === 'division_rem'
          ? recognizeHandwrittenNumber(sStrokes, { allowDecimal: false })
          : { text: '' };
      onRecognizedChange({ primary: pRes.text, secondary: sRes.text });
    },
    [answerType, onRecognizedChange]
  );

  const scheduleRecognize = useCallback(
    (pStrokes: Stroke[], sStrokes: Stroke[]) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        runRecognize(pStrokes, sStrokes);
      }, 180);
    },
    [runRecognize]
  );

  const handlePrimaryChange = (next: Stroke[]) => {
    lastEditedRef.current = 'primary';
    setPrimaryStrokes(next);
    scheduleRecognize(next, secondaryStrokes);
  };

  const handleSecondaryChange = (next: Stroke[]) => {
    lastEditedRef.current = 'secondary';
    setSecondaryStrokes(next);
    scheduleRecognize(primaryStrokes, next);
  };

  const handleUndo = () => {
    if (
      (answerType === 'fraction' || answerType === 'division_rem') &&
      lastEditedRef.current === 'secondary' &&
      secondaryStrokes.length > 0
    ) {
      const nextS = secondaryStrokes.slice(0, -1);
      setSecondaryStrokes(nextS);
      runRecognize(primaryStrokes, nextS);
      return;
    }
    if (primaryStrokes.length > 0) {
      const nextP = primaryStrokes.slice(0, -1);
      setPrimaryStrokes(nextP);
      runRecognize(nextP, secondaryStrokes);
    } else if (secondaryStrokes.length > 0) {
      const nextS = secondaryStrokes.slice(0, -1);
      setSecondaryStrokes(nextS);
      runRecognize(primaryStrokes, nextS);
    }
  };

  const handleClearAll = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setPrimaryStrokes([]);
    setSecondaryStrokes([]);
    onRecognizedChange({ primary: '', secondary: '' });
  };

  const handleInstantSubmit = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
      runRecognize(primaryStrokes, secondaryStrokes);
    }
    onSubmit();
  };

  const isDual = answerType === 'fraction' || answerType === 'division_rem';

  return (
    <div className="handwriting-card">
      <div className={`hw-boxes ${isDual ? 'dual' : 'single'}`}>
        <SingleCanvasBox
          label={
            answerType === 'fraction'
              ? '分子（うえ）'
              : answerType === 'division_rem'
              ? '商（こたえ）'
              : 'こたえを手書き（複数けたOK）'
          }
          placeholder={
            answerType === 'decimal'
              ? 'ここに大きく書く（例：2.5）'
              : 'ここに大きく書く（例：24）'
          }
          valuePreview={userFields.primary}
          strokes={primaryStrokes}
          allowDecimal={answerType === 'decimal'}
          onStrokesChange={handlePrimaryChange}
          disabled={disabled}
        />

        {answerType === 'fraction' && <div className="hw-frac-divider" aria-hidden="true" />}

        {isDual && (
          <SingleCanvasBox
            label={answerType === 'fraction' ? '分母（した）' : 'あまり'}
            placeholder={answerType === 'fraction' ? '分母を書く' : 'あまりを書く'}
            valuePreview={userFields.secondary}
            strokes={secondaryStrokes}
            allowDecimal={false}
            onStrokesChange={handleSecondaryChange}
            disabled={disabled}
          />
        )}
      </div>

      <div className="hw-actions">
        <FastTapButton
          className="numpad-key"
          style={{ fontSize: 14, minHeight: 50 }}
          disabled={disabled || (primaryStrokes.length === 0 && secondaryStrokes.length === 0)}
          soundEnabled={soundEnabled}
          onTap={handleUndo}
        >
          <RotateCcw size={16} style={{ marginRight: 4 }} />
          1画もどす
        </FastTapButton>
        <FastTapButton
          className="numpad-key action-del"
          style={{ fontSize: 14, minHeight: 50 }}
          disabled={disabled}
          soundEnabled={soundEnabled}
          onTap={handleClearAll}
        >
          <Trash2 size={16} style={{ marginRight: 4 }} />
          書きなおす
        </FastTapButton>
        <FastTapButton
          className="numpad-key action-submit"
          style={{ gridColumn: 'span 2', minHeight: 56 }}
          disabled={disabled}
          soundEnabled={soundEnabled}
          onTap={handleInstantSubmit}
        >
          こたえる
        </FastTapButton>
      </div>
    </div>
  );
};
