import React from 'react';
import { AnswerType, MathToken } from '../../types/curriculum';
import { UserAnswerFields } from '../../utils/mathHelpers';

interface MathExpressionProps {
  tokens: MathToken[];
  answerType: AnswerType;
  userFields: UserAnswerFields;
  activeSlot: 'primary' | 'secondary';
  onSelectSlot: (slot: 'primary' | 'secondary') => void;
}

export const MathExpression: React.FC<MathExpressionProps> = ({
  tokens,
  answerType,
  userFields,
  activeSlot,
  onSelectSlot,
}) => {
  return (
    <div className="math-expr-row" aria-label="もんだい">
      {tokens.map((tok, idx) => {
        if (tok.kind === 'text') {
          return <span key={idx}>{tok.text}</span>;
        }
        if (tok.kind === 'box') {
          return (
            <span key={idx} className="math-box-token" title="求める数">
              □
            </span>
          );
        }
        return (
          <span key={idx} className="math-frac">
            {tok.whole !== undefined && <span className="math-frac-whole">{tok.whole}</span>}
            <span className="math-frac-stack">
              <span className="math-frac-num">{tok.num}</span>
              <span className="math-frac-den">{tok.den}</span>
            </span>
          </span>
        );
      })}

      {answerType === 'integer' || answerType === 'decimal' ? (
        <button
          type="button"
          className={`answer-slot-box ${activeSlot === 'primary' ? 'active' : ''}`}
          onClick={() => onSelectSlot('primary')}
        >
          {userFields.primary || '?'}
        </button>
      ) : null}

      {answerType === 'division_rem' ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`answer-slot-box ${activeSlot === 'primary' ? 'active' : ''}`}
            onClick={() => onSelectSlot('primary')}
          >
            {userFields.primary || '商'}
          </button>
          <span style={{ fontSize: '0.58em', fontWeight: 700, color: '#64748b' }}>あまり</span>
          <button
            type="button"
            className={`answer-slot-box ${activeSlot === 'secondary' ? 'active' : ''}`}
            onClick={() => onSelectSlot('secondary')}
          >
            {userFields.secondary || '余'}
          </button>
        </span>
      ) : null}

      {answerType === 'fraction' ? (
        <span className="math-frac-stack" style={{ fontSize: '1em' }}>
          <button
            type="button"
            className={`answer-slot-box frac-slot ${activeSlot === 'primary' ? 'active' : ''}`}
            onClick={() => onSelectSlot('primary')}
            aria-label="分子"
          >
            {userFields.primary || '分子'}
          </button>
          <div style={{ width: '100%', height: 3, background: '#1e293b', margin: '4px 0' }} />
          <button
            type="button"
            className={`answer-slot-box frac-slot ${activeSlot === 'secondary' ? 'active' : ''}`}
            onClick={() => onSelectSlot('secondary')}
            aria-label="分母"
          >
            {userFields.secondary || '分母'}
          </button>
        </span>
      ) : null}
    </div>
  );
};
