import React from 'react';
import { AnswerType } from '../../types/curriculum';

interface SmartNumpadProps {
  answerType: AnswerType;
  activeSlot: 'primary' | 'secondary';
  onToggleSlot: (slot: 'primary' | 'secondary') => void;
  onDigit: (char: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onSubmit: () => void;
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
  disabled = false,
}) => {
  const digits = ['7', '8', '9', '4', '5', '6', '1', '2', '3'];

  return (
    <div className="numpad-card">
      {answerType === 'fraction' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            type="button"
            className={`pill-choice ${activeSlot === 'primary' ? 'selected' : ''}`}
            style={{ padding: '10px 8px', textAlign: 'center' }}
            onClick={() => onToggleSlot('primary')}
          >
            分子（うえ）
          </button>
          <button
            type="button"
            className={`pill-choice ${activeSlot === 'secondary' ? 'selected' : ''}`}
            style={{ padding: '10px 8px', textAlign: 'center' }}
            onClick={() => onToggleSlot('secondary')}
          >
            分母（した）
          </button>
        </div>
      )}

      {answerType === 'division_rem' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            type="button"
            className={`pill-choice ${activeSlot === 'primary' ? 'selected' : ''}`}
            style={{ padding: '10px 8px', textAlign: 'center' }}
            onClick={() => onToggleSlot('primary')}
          >
            商（こたえ）
          </button>
          <button
            type="button"
            className={`pill-choice ${activeSlot === 'secondary' ? 'selected' : ''}`}
            style={{ padding: '10px 8px', textAlign: 'center' }}
            onClick={() => onToggleSlot('secondary')}
          >
            あまり
          </button>
        </div>
      )}

      <div className="numpad-grid">
        {digits.map((d) => (
          <button
            key={d}
            type="button"
            className="numpad-key"
            disabled={disabled}
            onClick={() => onDigit(d)}
          >
            {d}
          </button>
        ))}

        {answerType === 'decimal' ? (
          <button
            type="button"
            className="numpad-key"
            disabled={disabled}
            onClick={() => onDigit('.')}
          >
            .
          </button>
        ) : (
          <button
            type="button"
            className="numpad-key"
            style={{ fontSize: 15, color: '#64748b' }}
            disabled={disabled}
            onClick={onClear}
          >
            クリア
          </button>
        )}

        <button
          type="button"
          className="numpad-key"
          disabled={disabled}
          onClick={() => onDigit('0')}
        >
          0
        </button>

        <button
          type="button"
          className="numpad-key action-del"
          disabled={disabled}
          onClick={onBackspace}
        >
          1字けす
        </button>

        <button
          type="button"
          className="numpad-key action-submit"
          disabled={disabled}
          onClick={onSubmit}
        >
          こたえる（Enter）
        </button>
      </div>
    </div>
  );
};
