import React from 'react';
import { Award, Home, RefreshCw, ArrowRight, Flame } from 'lucide-react';
import { getStepById } from '../../curriculum';
import { DAILY_DRILL_GOAL } from '../../types/curriculum';
import { ChildProfile, DrillSessionResult } from '../../types/storage';
import { formatTimeMmSs } from '../../utils/dateHelpers';

interface ResultScreenProps {
  profile: ChildProfile;
  result: DrillSessionResult;
  onRepeatSame: () => void;
  onNextStep: (stepId: string) => void;
  onWeaknessDrill: () => void;
  onGoHome: () => void;
}

export const ResultScreen: React.FC<ResultScreenProps> = ({
  profile,
  result,
  onRepeatSame,
  onNextStep,
  onWeaknessDrill,
  onGoHome,
}) => {
  const step = getStepById(result.stepId);
  const stepProg = profile.stepProgress[result.stepId];
  const qualifiedClears = stepProg?.qualifiedClears ?? 0;

  return (
    <div className="app-shell" style={{ maxWidth: 780 }}>
      <div className="card" style={{ textAlign: 'center', padding: '28px 24px' }}>
        <div style={{ fontSize: 52, marginBottom: 6 }}>
          {result.leveledUpTo ? '🎉' : result.isQualifiedClear ? '🌟' : '💯'}
        </div>
        <h1 style={{ margin: '0 0 6px', fontSize: 26, fontWeight: 900 }}>
          {result.leveledUpTo
            ? `おめでとう！ ${result.leveledUpTo} にレベルアップ！`
            : 'プリント 20問かんりょう（100点お直しクリア）！'}
        </h1>
        <p style={{ margin: '0 0 20px', color: '#64748b', fontSize: 15, fontWeight: 700 }}>
          {result.stepTitle}
        </p>

        {/* Stats summary */}
        <div className="meta-row" style={{ textAlign: 'left', marginBottom: 18 }}>
          <div className="meta-box">
            <div className="meta-label">1発せいかい</div>
            <div className="meta-value" style={{ color: result.accuracyPercent >= 90 ? '#16a34a' : '#1e293b' }}>
              {result.firstTryCorrect} / {result.totalQuestions} 問（{result.accuracyPercent}%）
            </div>
          </div>
          <div className="meta-box">
            <div className="meta-label">かかった時間</div>
            <div className="meta-value" style={{ color: result.elapsedSec <= result.targetTimeSec ? '#16a34a' : '#d97706' }}>
              {formatTimeMmSs(result.elapsedSec)}
              <span style={{ fontSize: 12, color: '#64748b', marginLeft: 6 }}>
                （目標 {formatTimeMmSs(result.targetTimeSec)}）
              </span>
            </div>
          </div>
          <div className="meta-box">
            <div className="meta-label">きょうのシール</div>
            <div className="meta-value" style={{ color: '#b45309' }}>
              {result.todayStickersTotal} / {DAILY_DRILL_GOAL} まい
            </div>
          </div>
        </div>

        {/* Today's 5 stickers */}
        <div className="sticker-strip-card" style={{ justifyContent: 'center', marginBottom: 18 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#92400e', marginBottom: 8 }}>
              きょうの 5回チャレンジ（{result.todaySetsCount} / 5 回おわり）
              {result.newStickersAwarded > 0 && ` ✨ ＋${result.newStickersAwarded}まい GET!`}
            </div>
            <div className="sticker-slots" style={{ justifyContent: 'center' }}>
              {Array.from({ length: DAILY_DRILL_GOAL }, (_, idx) => {
                const filled = idx < result.todayStickersTotal;
                return (
                  <div key={idx} className={`sticker-slot ${filled ? 'filled' : ''}`}>
                    {filled ? '🌟' : `${idx + 1}回目`}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Level-up progress */}
        {result.mode !== 'weakness' && !result.leveledUpTo && (
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 14,
              padding: '12px 16px',
              marginBottom: 18,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#475569' }}>
                <Award size={15} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                進級スタンプ（90%以上 ＋ 目標タイム以内）
              </div>
              <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>
                {result.isQualifiedClear
                  ? 'ナイス！合格スタンプを 1つ獲得したよ！'
                  : 'おしい！90%以上・目標タイム以内で合格スタンプがつくよ'}
              </div>
            </div>
            <div className="clear-dots">
              {Array.from({ length: step.requiredClears }, (_, idx) => (
                <span key={idx} className={`clear-dot ${idx < qualifiedClears ? 'done' : ''}`}>
                  {idx < qualifiedClears ? '✓' : idx + 1}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Points Breakdown */}
        <div
          style={{
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            borderRadius: 14,
            padding: '12px 16px',
            marginBottom: 22,
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 900, color: '#1d4ed8', marginBottom: 6 }}>
            ⭐ ＋{result.totalPointsAwarded} pt かくとく！（ごうけい {profile.points} pt）
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {result.pointsEarned.map((item, idx) => (
              <span
                key={idx}
                style={{
                  background: '#ffffff',
                  border: '1px solid #bfdbfe',
                  borderRadius: 999,
                  padding: '3px 10px',
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#1e40af',
                }}
              >
                {item.reason} +{item.amount}
              </span>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          {result.leveledUpTo && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => onNextStep(result.leveledUpTo!)}
            >
              つぎのステップ（{result.leveledUpTo}）へ進む
              <ArrowRight size={18} />
            </button>
          )}

          <button
            type="button"
            className={result.leveledUpTo ? 'btn-secondary' : 'btn-primary'}
            onClick={onRepeatSame}
          >
            <RefreshCw size={17} />
            もう1回くり返す（新しい20問）
          </button>

          {result.weakStepIds.length > 0 && (
            <button type="button" className="btn-accent" onClick={onWeaknessDrill}>
              <Flame size={17} />
              苦手克服プリント（20問）
            </button>
          )}

          <button type="button" className="btn-secondary" onClick={onGoHome}>
            <Home size={17} />
            ホームへもどる
          </button>
        </div>
      </div>
    </div>
  );
};
