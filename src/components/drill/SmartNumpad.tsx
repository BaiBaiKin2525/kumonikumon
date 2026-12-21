import React from 'react';
import { AnswerType } from '../../types/curriculum';
import { FastTapButton } from '../common/FastTapButton';

interface SmartNumpadProps {
  answerType: AnswerType;
  activeSlot: 'primary' | 'secondary';
  onToggleSlot: (slot: 'primary' | 'secondary') => void;
  onDigit: (char: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onSubmit: () => void;
  soundEnabled?: boolean;
  disabled?: boolean;
}

export const SmartNumpad: React.FC<SmartNumpadProps> = ({
  answerType,
  activeSlot,
  onToggleSlot,
  onDigit,
  onBackspace,
  onClear,
  onSubmit,
  soundEnabled = true,
  disabled = false,
}) => {
  const digits = ['7', '8', '9', '4', '5', '6', '1', '2', '3'];

  return (
    <div className="numpad-card">
      {answerType === 'fraction' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <FastTapButton
            className={`pill-choice ${activeSlot === 'primary' ? 'selected' : ''}`}
            style={{ padding: '11px 8px', textAlign: 'center', fontSize: 14 }}
            soundEnabled={soundEnabled}
            onTap={() => onToggleSlot('primary')}
          >
            分子（うえ）
          </FastTapButton>
          <FastTapButton
            className={`pill-choice ${activeSlot === 'secondary' ? 'selected' : ''}`}
            style={{ padding: '11px 8px', textAlign: 'center', fontSize: 14 }}
            soundEnabled={soundEnabled}
            onTap={() => onToggleSlot('secondary')}
          >
            分母（した）
          </FastTapButton>
        </div>
      )}

      {answerType === 'division_rem' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <FastTapButton
            className={`pill-choice ${activeSlot === 'primary' ? 'selected' : ''}`}
            style={{ padding: '11px 8px', textAlign: 'center', fontSize: 14 }}
            soundEnabled={soundEnabled}
            onTap={() => onToggleSlot('primary')}
          >
            商（こたえ）
          </FastTapButton>
          <FastTapButton
            className={`pill-choice ${activeSlot === 'secondary' ? 'selected' : ''}`}
            style={{ padding: '11px 8px', textAlign: 'center', fontSize: 14 }}
            soundEnabled={soundEnabled}
            onTap={() => onToggleSlot('secondary')}
          >
            あまり
          </FastTapButton>
        </div>
      )}

      <div className="numpad-grid">
        {digits.map((d) => (
          <FastTapButton
            key={d}
            className="numpad-key"
            disabled={disabled}
            soundEnabled={soundEnabled}
            onTap={() => onDigit(d)}
          >
            {d}
          </FastTapButton>
        ))}

        {answerType === 'decimal' ? (
          <FastTapButton
            className="numpad-key"
            disabled={disabled}
            soundEnabled={soundEnabled}
            onTap={() => onDigit('.')}
          >
            .
          </FastTapButton>
        ) : (
          <FastTapButton
            className="numpad-key"
            style={{ fontSize: 15, color: '#64748b' }}
            disabled={disabled}
            soundEnabled={soundEnabled}
            onTap={onClear}
          >
            クリア
          </FastTapButton>
        )}

        <FastTapButton
          className="numpad-key"
          disabled={disabled}
          soundEnabled={soundEnabled}
          onTap={() => onDigit('0')}
        >
          0
        </FastTapButton>

        <FastTapButton
          className="numpad-key action-del"
          disabled={disabled}
          soundEnabled={soundEnabled}
          onTap={onBackspace}
        >
          1字けす
        </FastTapButton>

        <FastTapButton
          className="numpad-key action-submit"
          disabled={disabled}
          soundEnabled={soundEnabled}
          onTap={onSubmit}
        >
          こたえる
        </FastTapButton>
      </div>
    </div>
  );
};
