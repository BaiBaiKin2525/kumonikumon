import React, { useRef, useState } from 'react';
import { playTapTick } from '../../utils/sound';

interface FastTapButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  onTap: () => void;
  soundEnabled?: boolean;
  /**
   * Set true for cards/buttons inside vertically scrollable lists so dragging to scroll
   * works smoothly while taps with up to 24px finger wiggle still register reliably.
   */
  scrollSafe?: boolean;
  children: React.ReactNode;
}

export const FastTapButton: React.FC<FastTapButtonProps> = ({
  onTap,
  soundEnabled = false,
  scrollSafe = false,
  disabled = false,
  className = '',
  children,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  ...rest
}) => {
  const [pressed, setPressed] = useState(false);
  const lastPointerTapRef = useRef(0);
  const downPosRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const timerRef = useRef<number | null>(null);

  const triggerPressVisual = () => {
    setPressed(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setPressed(false);
      timerRef.current = null;
    }, 110);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerDown?.(e);
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    if (scrollSafe) {
      downPosRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
      setPressed(true);
      return;
    }

    e.preventDefault();
    lastPointerTapRef.current = Date.now();
    triggerPressVisual();
    playTapTick(soundEnabled);
    onTap();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerUp?.(e);
    if (!scrollSafe || disabled) return;
    setPressed(false);
    const start = downPosRef.current;
    downPosRef.current = null;
    if (!start || start.pointerId !== e.pointerId) return;
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (moved <= 24) {
      lastPointerTapRef.current = Date.now();
      playTapTick(soundEnabled);
      onTap();
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerCancel?.(e);
    downPosRef.current = null;
    setPressed(false);
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (Date.now() - lastPointerTapRef.current < 450) {
      e.preventDefault();
      return;
    }
    triggerPressVisual();
    playTapTick(soundEnabled);
    onTap();
  };

  return (
    <button
      type="button"
      disabled={disabled}
      className={`${className} ${pressed ? 'is-pressed' : ''}`.trim()}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </button>
  );
};
