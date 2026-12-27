import React from 'react';
import { Cloud, KeyRound, Settings } from 'lucide-react';
import { getStepById } from '../../curriculum';
import { getStreakDays } from '../../store/useAppStore';
import { ChildProfile } from '../../types/storage';
import { CloudSyncStatus } from '../../utils/cloudSync';
import { getDateKey } from '../../utils/dateHelpers';
import { FastTapButton } from '../common/FastTapButton';

interface ProfileScreenProps {
  profiles: ChildProfile[];
  cloudStatus: CloudSyncStatus;
  soundEnabled: boolean;
  onSelectProfile: (profileId: string) => void;
  onOpenSyncModal: () => void;
  onOpenParentModal: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profiles,
  cloudStatus,
  soundEnabled,
  onSelectProfile,
  onOpenSyncModal,
  onOpenParentModal,
}) => {
  const todayKey = getDateKey();

  return (
    <div className="app-shell">
      <div style={{ textAlign: 'center', margin: '18px 0 26px' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            background: '#eff6ff',
            color: '#1d4ed8',
            padding: '5px 14px',
            borderRadius: 999,
            fontSize: 13,
            fontWeight: 800,
            marginBottom: 8,
          }}
        >
          <span>公文式スタイル × 中学受験 基礎計算</span>
          {cloudStatus === 'synced' && (
            <span
              style={{
                background: '#dcfce7',
                color: '#15803d',
                padding: '1px 8px',
                borderRadius: 999,
                fontSize: 11,
              }}
            >
              <Cloud size={12} style={{ verticalAlign: '-2px', marginRight: 3 }} />
              クラウド同期中
            </span>
          )}
        </div>
        <h1 style={{ margin: '0 0 6px', fontSize: 28, fontWeight: 900 }}>
          さんすうステップ — だれが やる？
        </h1>
        <p style={{ margin: 0, color: '#64748b', fontSize: 15 }}>
          1回20問・毎日5回でシール5まい！じぶんの なまえを タップしてね
        </p>
      </div>

      <div className="profile-grid">
        {profiles.map((p) => {
          const step = getStepById(p.currentStepId);
          const todayStickers = p.dailyHistory[todayKey]?.stickersEarned ?? 0;
          const streak = getStreakDays(p, todayKey);
          return (
            <FastTapButton
              key={p.id}
              className="profile-card"
              scrollSafe
              soundEnabled={soundEnabled}
              onTap={() => onSelectProfile(p.id)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <span className="avatar-circle" style={{ width: 56, height: 56, fontSize: 32 }}>
                  {p.avatar}
                </span>
                <div>
                  <div style={{ fontSize: 23, fontWeight: 900 }}>{p.name}</div>
                  <div style={{ fontSize: 14, color: '#64748b', fontWeight: 800 }}>
                    {p.gradeLabel}
                  </div>
                </div>
              </div>

              <div
                style={{
                  background: '#f8fafc',
                  borderRadius: 12,
                  padding: '10px 12px',
                  border: '1px solid #e2e8f0',
                  width: '100%',
                }}
              >
                <div style={{ fontSize: 12, color: '#64748b', fontWeight: 700 }}>
                  いまのステップ
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#1e293b', marginTop: 2 }}>
                  {step.id}：{step.title}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className="stat-chip stickers">🌟 きょう {todayStickers}/5</span>
                <span className="stat-chip points">⭐ {p.points} pt</span>
                {streak > 0 && <span className="stat-chip streak">🔥 {streak}日</span>}
              </div>
            </FastTapButton>
          );
        })}
      </div>

      <div style={{ marginTop: 28, display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
        <FastTapButton
          className="btn-accent"
          soundEnabled={soundEnabled}
          onTap={onOpenSyncModal}
        >
          <KeyRound size={18} />
          タブレット間共有・きろく引き継ぎ
        </FastTapButton>
        <FastTapButton
          className="btn-secondary"
          soundEnabled={soundEnabled}
          onTap={onOpenParentModal}
        >
          <Settings size={18} />
          保護者メニュー（ステップ変更・バックアップ）
        </FastTapButton>
      </div>
    </div>
  );
};
