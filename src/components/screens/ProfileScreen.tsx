import React, { useState } from 'react';
import { Plus, Settings, Trash2, Edit3, KeyRound } from 'lucide-react';
import { ALL_STEPS, STAGES, getStepById } from '../../curriculum';
import { AVATAR_CHOICES, GRADE_CHOICES, getStreakDays } from '../../store/useAppStore';
import { ChildProfile } from '../../types/storage';
import { getDateKey } from '../../utils/dateHelpers';

interface ProfileScreenProps {
  profiles: ChildProfile[];
  onSelectProfile: (profileId: string) => void;
  onAddProfile: (params: {
    name: string;
    avatar: string;
    gradeLabel: string;
    currentStepId: string;
  }) => void;
  onUpdateProfile: (
    profileId: string,
    patch: Partial<Pick<ChildProfile, 'name' | 'avatar' | 'gradeLabel' | 'currentStepId'>>
  ) => void;
  onDeleteProfile: (profileId: string) => void;
  onOpenSyncModal: () => void;
  onOpenParentModal: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profiles,
  onSelectProfile,
  onAddProfile,
  onUpdateProfile,
  onDeleteProfile,
  onOpenSyncModal,
  onOpenParentModal,
}) => {
  const [editing, setEditing] = useState<
    | { mode: 'add' }
    | { mode: 'edit'; profile: ChildProfile }
    | null
  >(null);

  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(AVATAR_CHOICES[0]);
  const [gradeLabel, setGradeLabel] = useState('小3');
  const [stepId, setStepId] = useState('A-1');

  const todayKey = getDateKey();

  const openAdd = () => {
    setName('');
    setAvatar(AVATAR_CHOICES[profiles.length % AVATAR_CHOICES.length]);
    setGradeLabel('小3');
    setStepId('C-1');
    setEditing({ mode: 'add' });
  };

  const openEdit = (e: React.MouseEvent, profile: ChildProfile) => {
    e.stopPropagation();
    setName(profile.name);
    setAvatar(profile.avatar);
    setGradeLabel(profile.gradeLabel);
    setStepId(profile.currentStepId);
    setEditing({ mode: 'edit', profile });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.mode === 'add') {
      onAddProfile({
        name: name.trim() || 'こども',
        avatar,
        gradeLabel,
        currentStepId: stepId,
      });
    } else {
      onUpdateProfile(editing.profile.id, {
        name: name.trim() || editing.profile.name,
        avatar,
        gradeLabel,
        currentStepId: stepId,
      });
    }
    setEditing(null);
  };

  return (
    <div className="app-shell">
      <div style={{ textAlign: 'center', margin: '18px 0 26px' }}>
        <div
          style={{
            display: 'inline-block',
            background: '#eff6ff',
            color: '#1d4ed8',
            padding: '5px 14px',
            borderRadius: 999,
            fontSize: 13,
            fontWeight: 800,
            marginBottom: 8,
          }}
        >
          公文式スタイル × 中学受験 基礎計算
        </div>
        <h1 style={{ margin: '0 0 6px', fontSize: 28, fontWeight: 900 }}>
          さんすうステップ — だれが やる？
        </h1>
        <p style={{ margin: 0, color: '#64748b', fontSize: 15 }}>
          1回20問・毎日5回でシール5まい！自分のレベルから くり返し練習しよう
        </p>
      </div>

      <div className="profile-grid">
        {profiles.map((p) => {
          const step = getStepById(p.currentStepId);
          const todayStickers = p.dailyHistory[todayKey]?.stickersEarned ?? 0;
          const streak = getStreakDays(p, todayKey);
          return (
            <div
              key={p.id}
              className="profile-card"
              role="button"
              tabIndex={0}
              onClick={() => onSelectProfile(p.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onSelectProfile(p.id);
              }}
              style={{ cursor: 'pointer' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="avatar-circle" style={{ width: 52, height: 52, fontSize: 30 }}>
                    {p.avatar}
                  </span>
                  <div>
                    <div style={{ fontSize: 20, fontWeight: 900 }}>{p.name}</div>
                    <div style={{ fontSize: 13, color: '#64748b', fontWeight: 700 }}>
                      {p.gradeLabel}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="なまえをかえる"
                  onClick={(e) => openEdit(e, p)}
                >
                  <Edit3 size={14} />
                  へんしゅう
                </button>
              </div>

              <div
                style={{
                  background: '#f8fafc',
                  borderRadius: 12,
                  padding: '10px 12px',
                  border: '1px solid #e2e8f0',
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
            </div>
          );
        })}

        <button
          type="button"
          className="profile-card"
          onClick={openAdd}
          style={{
            borderStyle: 'dashed',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 190,
            color: '#64748b',
          }}
        >
          <Plus size={32} />
          <span style={{ fontSize: 16, fontWeight: 800 }}>あたらしい人を ついか</span>
        </button>
      </div>

      <div style={{ marginTop: 28, display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
        <button type="button" className="btn-accent" onClick={onOpenSyncModal}>
          <KeyRound size={18} />
          きろくの引き継ぎ番号・復元（Kindle Fire対応）
        </button>
        <button type="button" className="btn-secondary" onClick={onOpenParentModal}>
          <Settings size={18} />
          保護者メニュー（設定・AI評価データ・バックアップ）
        </button>
      </div>

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <form
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSave}
          >
            <h2 style={{ margin: '0 0 16px', fontSize: 20, fontWeight: 900 }}>
              {editing.mode === 'add' ? 'あたらしいプロフィール' : 'プロフィールのへんしゅう'}
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 800, marginBottom: 6 }}>
                  なまえ
                </label>
                <input
                  className="input-text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例：ゆうた"
                  maxLength={16}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 800, marginBottom: 6 }}>
                  アイコン
                </label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {AVATAR_CHOICES.map((av) => (
                    <button
                      key={av}
                      type="button"
                      className={`pill-choice ${avatar === av ? 'selected' : ''}`}
                      style={{ fontSize: 20, padding: '6px 12px' }}
                      onClick={() => setAvatar(av)}
                    >
                      {av}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 800, marginBottom: 6 }}>
                  学年
                </label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {GRADE_CHOICES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      className={`pill-choice ${gradeLabel === g ? 'selected' : ''}`}
                      onClick={() => setGradeLabel(g)}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 800, marginBottom: 6 }}>
                  スタートするステップ（あとでいつでも変更できます）
                </label>
                <select
                  className="input-text"
                  value={stepId}
                  onChange={(e) => setStepId(e.target.value)}
                >
                  {STAGES.map((stage) => (
                    <optgroup key={stage.id} label={stage.name}>
                      {stage.steps.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.id}：{s.title}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                marginTop: 22,
                flexWrap: 'wrap',
              }}
            >
              {editing.mode === 'edit' && profiles.length > 1 ? (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ color: '#dc2626', borderColor: '#fecaca' }}
                  onClick={() => {
                    onDeleteProfile(editing.profile.id);
                    setEditing(null);
                  }}
                >
                  <Trash2 size={16} />
                  さくじょ
                </button>
              ) : (
                <span />
              )}
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>
                  キャンセル
                </button>
                <button type="submit" className="btn-primary" style={{ padding: '10px 20px', fontSize: 15 }}>
                  ほぞんする
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export { ALL_STEPS };
