import React, { useRef, useState } from 'react';
import { playTapTick } from '../../utils/sound';

interface FastTapButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  onTap: () => void;
  soundEnabled?: boolean;
  children: React.ReactNode;
}

/**
 * Fires immediately on pointerdown so slight finger drift on Kindle Fire / iPad
 * screens never cancels a tap as a scroll gesture or triggers a 300ms delay.
 */
export const FastTapButton: React.FC<FastTapButtonProps> = ({
  onTap,
  soundEnabled = false,
  disabled = false,
  className = '',
  children,
  onPointerDown,
  ...rest
}) => {
  const [pressed, setPressed] = useState(false);
  const lastPointerTapRef = useRef(0);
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
    e.preventDefault();
    lastPointerTapRef.current = Date.now();
    triggerPressVisual();
    playTapTick(soundEnabled);
    onTap();
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    // Ignore synthetic click following pointerdown; allow keyboard activation (detail === 0)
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
      onClick={handleClick}
      {...rest}
    >
      {children}
    </button>
  );
};
