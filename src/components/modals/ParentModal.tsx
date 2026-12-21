import React, { useMemo, useState } from 'react';
import { Download, Upload, X, Sparkles, RotateCcw } from 'lucide-react';
import { STAGES } from '../../curriculum';
import { buildAIDiagnosticPayload } from '../../services/masteryAssessor';
import { AppData, AppSettings, ChildProfile } from '../../types/storage';

interface ParentModalProps {
  data: AppData;
  activeProfile: ChildProfile;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateCurrentStep: (profileId: string, stepId: string) => void;
  onImportBackup: (rawJson: string) => { ok: boolean; error?: string };
  onResetAll: () => void;
  onClose: () => void;
}

export const ParentModal: React.FC<ParentModalProps> = ({
  data,
  activeProfile,
  onUpdateSettings,
  onUpdateCurrentStep,
  onImportBackup,
  onResetAll,
  onClose,
}) => {
  const [importText, setImportText] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showAIPreview, setShowAIPreview] = useState(false);

  const aiPayload = useMemo(() => buildAIDiagnosticPayload(activeProfile), [activeProfile]);

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sansu-step-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('バックアップJSONをダウンロードしました。');
  };

  const handleImport = () => {
    const res = onImportBackup(importText);
    if (res.ok) {
      setStatusMsg('バックアップを復元しました。');
      setImportText('');
    } else {
      setStatusMsg(res.error ?? '復元に失敗しました');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>⚙️ 保護者メニュー・設定</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
            とじる
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Sticker rule */}
          <div style={{ background: '#f8fafc', borderRadius: 14, padding: 14, border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: 14, fontWeight: 900, marginBottom: 8 }}>
              🌟 1日5回シールの付与ルール
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700 }}>
                <input
                  type="radio"
                  name="stickerRule"
                  checked={data.settings.stickerRule === 'per_set_up_to_5'}
                  onChange={() => onUpdateSettings({ stickerRule: 'per_set_up_to_5' })}
                />
                1回ごとに1枚ずつ貼る（1日5回で合計5枚・おすすめ）
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700 }}>
                <input
                  type="radio"
                  name="stickerRule"
                  checked={data.settings.stickerRule === 'all_5_required'}
                  onChange={() => onUpdateSettings({ stickerRule: 'all_5_required' })}
                />
                1日5回やりきった時にまとめて5枚もらえる
              </label>
            </div>
          </div>

          {/* Drill display options */}
          <div style={{ background: '#f8fafc', borderRadius: 14, padding: 14, border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: 14, fontWeight: 900, marginBottom: 8 }}>
              ⏱️ 学習画面の表示・効果音
            </div>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700 }}>
                <input
                  type="checkbox"
                  checked={data.settings.showTimerDuringDrill}
                  onChange={(e) => onUpdateSettings({ showTimerDuringDrill: e.target.checked })}
                />
                問題画面にタイマーを表示する
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700 }}>
                <input
                  type="checkbox"
                  checked={data.settings.soundEnabled}
                  onChange={(e) => onUpdateSettings({ soundEnabled: e.target.checked })}
                />
                正解・不正解の効果音を鳴らす
              </label>
            </div>
          </div>

          {/* Manual step override for all 3 children */}
          <div style={{ background: '#f8fafc', borderRadius: 14, padding: 14, border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: 14, fontWeight: 900, marginBottom: 10 }}>
              🎯 現在のステップを手動変更
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.profiles.map((prof) => (
                <div key={prof.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ minWidth: 110, fontSize: 13, fontWeight: 800 }}>
                    {prof.avatar} {prof.name}（{prof.gradeLabel}）
                  </span>
                  <select
                    className="input-text"
                    style={{ flex: 1, minWidth: 200 }}
                    value={prof.currentStepId}
                    onChange={(e) => onUpdateCurrentStep(prof.id, e.target.value)}
                  >
                    {STAGES.map((st) => (
                      <optgroup key={st.id} label={st.name}>
                        {st.steps.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.id}：{s.title}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          {/* AI Readiness Telemetry Preview */}
          <div style={{ background: '#eff6ff', borderRadius: 14, padding: 14, border: '1px solid #bfdbfe' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 900, color: '#1e40af' }}>
                  <Sparkles size={15} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  AI習熟度判定用ログ（将来連携用）
                </div>
                <div style={{ fontSize: 12, color: '#3b82f6' }}>
                  現在 {activeProfile.recentAttemptLogs.length} 問の解答時間・誤答・筆算メモ使用記録を蓄積中
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '6px 12px', fontSize: 12 }}
                onClick={() => setShowAIPreview((v) => !v)}
              >
                {showAIPreview ? 'とじる' : 'JSONを見る'}
              </button>
            </div>
            {showAIPreview && (
              <pre
                style={{
                  marginTop: 10,
                  maxHeight: 180,
                  overflow: 'auto',
                  background: '#0f172a',
                  color: '#e2e8f0',
                  padding: 10,
                  borderRadius: 10,
                  fontSize: 11,
                }}
              >
                {JSON.stringify(aiPayload, null, 2)}
              </pre>
            )}
          </div>

          {/* Backup & Restore */}
          <div style={{ background: '#f8fafc', borderRadius: 14, padding: 14, border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: 14, fontWeight: 900, marginBottom: 8 }}>
              💾 データのバックアップ・復元
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '8px 14px', fontSize: 13 }}
                onClick={handleDownloadBackup}
              >
                <Download size={15} />
                JSONファイルで保存
              </button>
              {!confirmReset ? (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '8px 14px', fontSize: 13, color: '#dc2626' }}
                  onClick={() => setConfirmReset(true)}
                >
                  <RotateCcw size={15} />
                  データ初期化
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{
                    padding: '8px 14px',
                    fontSize: 13,
                    background: '#fee2e2',
                    borderColor: '#dc2626',
                    color: '#b91c1c',
                  }}
                  onClick={() => {
                    onResetAll();
                    setConfirmReset(false);
                    setStatusMsg('初期データに戻しました。');
                  }}
                >
                  本当に初期化する（もとに戻せません）
                </button>
              )}
            </div>

            <textarea
              className="input-text"
              rows={3}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="バックアップJSONの中身をここに貼り付けて「復元する」を押します"
              style={{ fontSize: 12 }}
            />
            <div style={{ marginTop: 8, display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '7px 14px', fontSize: 13 }}
                disabled={!importText.trim()}
                onClick={handleImport}
              >
                <Upload size={14} />
                復元する
              </button>
            </div>
            {statusMsg && (
              <div style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: '#16a34a' }}>
                {statusMsg}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
