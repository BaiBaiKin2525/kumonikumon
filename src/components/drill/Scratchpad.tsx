import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Eraser, PenTool, Trash2 } from 'lucide-react';
import { FastTapButton } from '../common/FastTapButton';

interface ScratchpadProps {
  problemKey: string;
  onUserDrawn: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Scratchpad: React.FC<ScratchpadProps> = ({
  problemKey,
  onUserDrawn,
  collapsed = false,
  onToggleCollapse,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  useEffect(() => {
    if (collapsed) return;
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let rafId = 0;
    const applyResize = () => {
      const rect = wrap.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.floor(rect.width * dpr);
      const targetH = Math.floor(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    const scheduleResize = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(applyResize);
    };

    applyResize();
    const ro = new ResizeObserver(scheduleResize);
    ro.observe(wrap);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [collapsed]);

  useEffect(() => {
    clearCanvas();
    setTool('pen');
  }, [problemKey]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPtRef.current = getCoords(e);
    onUserDrawn();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPtRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCoords(e);
    const dpr = window.devicePixelRatio || 1;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = 22 * dpr;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.6 * dpr;
    }
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();

    lastPtRef.current = pt;
  };

  const stopDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPtRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  return (
    <div className={`scratchpad-card ${collapsed ? 'collapsed' : ''}`}>
      <div className="scratchpad-toolbar">
        <span style={{ fontSize: 13, fontWeight: 800, color: '#475569' }} className="nowrap">
          ✏️ 計算メモ
        </span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {!collapsed && (
            <>
              <FastTapButton
                className={`pill-choice ${tool === 'pen' ? 'selected' : ''}`}
                onTap={() => setTool('pen')}
              >
                <PenTool size={13} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                ペン
              </FastTapButton>
              <FastTapButton
                className={`pill-choice ${tool === 'eraser' ? 'selected' : ''}`}
                onTap={() => setTool('eraser')}
              >
                <Eraser size={13} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                けしゴム
              </FastTapButton>
              <FastTapButton className="pill-choice" onTap={clearCanvas}>
                <Trash2 size={13} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                けす
              </FastTapButton>
            </>
          )}
          {onToggleCollapse && (
            <FastTapButton className="pill-choice" onTap={onToggleCollapse}>
              {collapsed ? (
                <>
                  <ChevronDown size={13} style={{ verticalAlign: '-2px', marginRight: 2 }} />
                  メモをひらく
                </>
              ) : (
                <>
                  <ChevronUp size={13} style={{ verticalAlign: '-2px', marginRight: 2 }} />
                  たたむ
                </>
              )}
            </FastTapButton>
          )}
        </div>
      </div>
      {!collapsed && (
        <div className="scratchpad-canvas-wrap" ref={wrapRef}>
          <canvas
            ref={canvasRef}
            className="scratchpad-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={stopDrawing}
            onPointerCancel={stopDrawing}
          />
        </div>
      )}
    </div>
  );
};
