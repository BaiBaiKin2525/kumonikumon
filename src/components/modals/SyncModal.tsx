import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Cloud,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { getStepById } from '../../curriculum';
import { getStreakDays } from '../../store/useAppStore';
import { AppData, ChildProfile, CloudSyncConfig } from '../../types/storage';
import { CloudSyncStatus, DEFAULT_FAMILY_ROOM_ID } from '../../utils/cloudSync';
import {
  DecodedTransferCode,
  StorageHealth,
  buildBookmarkUrl,
  decodeTransferCode,
  encodeTransferCode,
} from '../../utils/persistence';
import { FastTapButton } from '../common/FastTapButton';

interface SyncModalProps {
  data: AppData;
  activeProfile: ChildProfile;
  storageHealth: StorageHealth;
  cloudStatus: CloudSyncStatus;
  cloudError: string | null;
  soundEnabled: boolean;
  onApplyTransferCode: (decoded: DecodedTransferCode) => void;
  onUpdateCloudSync: (config: CloudSyncConfig) => void;
  onSyncNow: () => void;
  onClose: () => void;
}

export const SyncModal: React.FC<SyncModalProps> = ({
  data,
  activeProfile,
  storageHealth,
  cloudStatus,
  cloudError,
  soundEnabled,
  onApplyTransferCode,
  onUpdateCloudSync,
  onSyncNow,
  onClose,
}) => {
  const [tab, setTab] = useState<'cloud' | 'export' | 'import'>('cloud');
  const [inputDigits, setInputDigits] = useState('');
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const curCloud: CloudSyncConfig = data.settings.cloudSync ?? {
    provider: 'none',
    url: '',
    apiKey: '',
    roomId: DEFAULT_FAMILY_ROOM_ID,
  };
  const [provider, setProvider] = useState<CloudSyncConfig['provider']>(curCloud.provider);
  const [cloudUrl, setCloudUrl] = useState(curCloud.url);
  const [apiKey, setApiKey] = useState(curCloud.apiKey);
  const [roomId, setRoomId] = useState(curCloud.roomId || DEFAULT_FAMILY_ROOM_ID);
  const [cloudSavedMsg, setCloudSavedMsg] = useState<string | null>(null);

  const streak = useMemo(() => getStreakDays(activeProfile), [activeProfile]);
  const myCode = useMemo(
    () => encodeTransferCode(activeProfile, undefined, streak),
    [activeProfile, streak]
  );
  const bookmarkUrl = useMemo(() => buildBookmarkUrl(data), [data]);

  const decodedPreview = useMemo(() => {
    if (inputDigits.length !== 20) return null;
    return decodeTransferCode(inputDigits);
  }, [inputDigits]);

  const handleDigit = (d: string) => {
    setMessage(null);
    setInputDigits((prev) => (prev.length >= 20 ? prev : prev + d));
  };

  const handleBackspace = () => {
    setMessage(null);
    setInputDigits((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setMessage(null);
    setInputDigits('');
  };

  const handleConfirmRestore = () => {
    if (!decodedPreview) {
      setMessage({
        kind: 'err',
        text: '番号が正しくありません。20けたの数字をもう一度たしかめてください。',
      });
      return;
    }
    onApplyTransferCode(decodedPreview);
    setMessage({
      kind: 'ok',
      text: `${activeProfile.name} の記録を復元しました！`,
    });
    setInputDigits('');
  };

  const handleSaveCloud = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateCloudSync({
      provider,
      url: cloudUrl.trim(),
      apiKey: apiKey.trim(),
      roomId: roomId.trim() || DEFAULT_FAMILY_ROOM_ID,
    });
    setCloudSavedMsg('クラウド同期設定を保存しました。');
    window.setTimeout(() => {
      if (provider !== 'none' && cloudUrl.trim()) {
        onSyncNow();
      }
    }, 100);
  };

  const handleCopyBookmarkUrl = async () => {
    try {
      await navigator.clipboard.writeText(bookmarkUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  const groups = [0, 4, 8, 12, 16].map((start) =>
    inputDigits.slice(start, start + 4).padEnd(4, '_')
  );

  const cloudStatusLabel: Record<CloudSyncStatus, string> = {
    disabled: '未設定（端末内のみ）',
    syncing: '同期中...',
    synced: '同期完了',
    error: '接続エラー',
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>
            <KeyRound size={20} style={{ verticalAlign: '-3px', marginRight: 6 }} />
            タブレット間共有・きろく引き継ぎ
          </h2>
          <FastTapButton className="icon-btn" onTap={onClose} soundEnabled={soundEnabled}>
            <X size={16} />
            とじる
          </FastTapButton>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 14 }}>
          <FastTapButton
            className={`pill-choice ${tab === 'cloud' ? 'selected' : ''}`}
            style={{ padding: '10px 6px', textAlign: 'center', fontSize: 13 }}
            soundEnabled={soundEnabled}
            onTap={() => setTab('cloud')}
          >
            ☁️ タブレット共有
          </FastTapButton>
          <FastTapButton
            className={`pill-choice ${tab === 'export' ? 'selected' : ''}`}
            style={{ padding: '10px 6px', textAlign: 'center', fontSize: 13 }}
            soundEnabled={soundEnabled}
            onTap={() => setTab('export')}
          >
            番号・URL保存
          </FastTapButton>
          <FastTapButton
            className={`pill-choice ${tab === 'import' ? 'selected' : ''}`}
            style={{ padding: '10px 6px', textAlign: 'center', fontSize: 13 }}
            soundEnabled={soundEnabled}
            onTap={() => setTab('import')}
          >
            番号で復元
          </FastTapButton>
        </div>

        {tab === 'cloud' && (
          <form onSubmit={handleSaveCloud} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                borderRadius: 14,
                padding: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 800, color: '#1e40af' }}>
                <Cloud size={16} style={{ verticalAlign: '-3px', marginRight: 5 }} />
                クラウド共有状態：{cloudStatusLabel[cloudStatus]}
              </div>
              {cloudStatus !== 'disabled' && (
                <FastTapButton
                  className="btn-secondary"
                  style={{ padding: '6px 12px', fontSize: 12 }}
                  soundEnabled={soundEnabled}
                  onTap={onSyncNow}
                >
                  <RefreshCw size={13} />
                  いま同期する
                </FastTapButton>
              )}
            </div>

            {cloudError && (
              <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 700 }}>
                {cloudError}
              </div>
            )}

            <p style={{ margin: 0, fontSize: 12, color: '#475569' }}>
              Supabase または Firebase Realtime Database を接続すると、光希・将生・環それぞれの進捗が複数タブレット間で自動統合されます。
            </p>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 800, marginBottom: 4 }}>
                クラウドの種類
              </label>
              <select
                className="input-text"
                value={provider}
                onChange={(e) => setProvider(e.target.value as CloudSyncConfig['provider'])}
              >
                <option value="none">オフ（この端末のみ）</option>
                <option value="supabase">Supabase（REST API）</option>
                <option value="firebase">Firebase Realtime Database</option>
              </select>
            </div>

            {provider !== 'none' && (
              <>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 800, marginBottom: 4 }}>
                    {provider === 'supabase' ? 'Supabase Project URL' : 'Firebase Database URL'}
                  </label>
                  <input
                    className="input-text"
                    value={cloudUrl}
                    onChange={(e) => setCloudUrl(e.target.value)}
                    placeholder={
                      provider === 'supabase'
                        ? 'https://xxxxx.supabase.co'
                        : 'https://xxxxx-default-rtdb.asia-southeast1.firebasedatabase.app'
                    }
                  />
                </div>

                {provider === 'supabase' && (
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 800, marginBottom: 4 }}>
                      Supabase Anon Key
                    </label>
                    <input
                      className="input-text"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder="eyJhbGciOi..."
                    />
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 800, marginBottom: 4 }}>
                    かぞく共有ID（全タブレットで同じ文字）
                  </label>
                  <input
                    className="input-text"
                    value={roomId}
                    onChange={(e) => setRoomId(e.target.value)}
                    placeholder="kumonikumon-family"
                  />
                </div>
              </>
            )}

            <button type="submit" className="btn-primary" style={{ padding: '11px 16px', fontSize: 15 }}>
              設定を保存して同期する
            </button>

            {cloudSavedMsg && (
              <div style={{ fontSize: 13, fontWeight: 800, color: '#16a34a' }}>{cloudSavedMsg}</div>
            )}
          </form>
        )}

        {tab === 'export' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                background: '#fffbeb',
                border: '2px solid #fcd34d',
                borderRadius: 16,
                padding: 16,
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 800, color: '#92400e', marginBottom: 6 }}>
                {activeProfile.avatar} {activeProfile.name} の 引き継ぎ番号（20けた）
              </div>
              <div
                style={{
                  fontSize: 22,
                  fontWeight: 900,
                  letterSpacing: '0.06em',
                  color: '#1e293b',
                  background: '#ffffff',
                  border: '1px solid #fde68a',
                  borderRadius: 12,
                  padding: '12px 10px',
                  fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace',
                  userSelect: 'all',
                }}
              >
                {myCode}
              </div>
              <p style={{ margin: '8px 0 0', fontSize: 12, color: '#78350f' }}>
                この番号をメモや写真で残しておくと、端末のデータが消去されても現在のステップ・ポイント・今週のシール枚数を復元できます。
              </p>
            </div>

            <div
              style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                borderRadius: 14,
                padding: 14,
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 900, color: '#1e40af', marginBottom: 4 }}>
                <Bookmark size={15} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                URLブックマーク自動引き継ぎ
              </div>
              <p style={{ margin: '0 0 8px', fontSize: 12, color: '#1e3a8a' }}>
                学習が進むとアドレス欄のURL（#s=...）も自動で更新されます。お気に入り登録したURLから開くと記録が自動で復元されます。
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  readOnly
                  className="input-text"
                  value={bookmarkUrl}
                  style={{ fontSize: 11, background: '#ffffff' }}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <FastTapButton
                  className="btn-secondary"
                  style={{ padding: '8px 12px', fontSize: 12 }}
                  soundEnabled={soundEnabled}
                  onTap={handleCopyBookmarkUrl}
                >
                  {copiedUrl ? 'コピー済み' : 'コピー'}
                </FastTapButton>
              </div>
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 12,
                fontSize: 12,
              }}
            >
              <div style={{ fontWeight: 800, color: '#334155', marginBottom: 6 }}>
                <ShieldCheck size={14} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                この端末の多重保存ステータス
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className={`status-badge ${storageHealth.localStorageOk ? 'mastered' : 'weak'}`}>
                  localStorage：{storageHealth.localStorageOk ? '有効' : '制限あり'}
                </span>
                <span className={`status-badge ${storageHealth.indexedDbOk ? 'mastered' : 'weak'}`}>
                  IndexedDB：{storageHealth.indexedDbOk ? '有効' : '制限あり'}
                </span>
                <span className={`status-badge ${storageHealth.cacheStorageOk ? 'mastered' : 'weak'}`}>
                  Cache領域：{storageHealth.cacheStorageOk ? '有効' : '制限あり'}
                </span>
              </div>
            </div>
          </div>
        )}

        {tab === 'import' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 13, color: '#475569', fontWeight: 700 }}>
              {activeProfile.avatar} {activeProfile.name} に復元する 20けたの番号を下から押してください。
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                gap: 6,
                flexWrap: 'wrap',
                background: '#f8fafc',
                border: '2px solid #cbd5e1',
                borderRadius: 12,
                padding: '10px 8px',
                fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace',
                fontSize: 20,
                fontWeight: 900,
              }}
            >
              {groups.map((g, i) => (
                <span key={i} style={{ color: g.includes('_') ? '#64748b' : '#1d4ed8' }}>
                  {g}
                  {i < 4 ? '-' : ''}
                </span>
              ))}
            </div>

            {inputDigits.length === 20 && decodedPreview && (
              <div
                style={{
                  background: '#dcfce7',
                  border: '1px solid #86efac',
                  borderRadius: 12,
                  padding: '8px 12px',
                  fontSize: 13,
                  fontWeight: 800,
                  color: '#166534',
                }}
              >
                <CheckCircle2 size={15} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                復元内容：{decodedPreview.stepId}（{getStepById(decodedPreview.stepId).title}）／{' '}
                {decodedPreview.points} pt ／ 連続 {decodedPreview.streakDays}日
              </div>
            )}

            {inputDigits.length === 20 && !decodedPreview && (
              <div style={{ fontSize: 13, fontWeight: 800, color: '#dc2626' }}>
                番号にまちがいがあります。数字をたしかめてください。
              </div>
            )}

            <div className="numpad-grid" style={{ gap: 8 }}>
              {['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((d) => (
                <FastTapButton
                  key={d}
                  className="numpad-key"
                  style={{ minHeight: 50, fontSize: 22 }}
                  soundEnabled={soundEnabled}
                  onTap={() => handleDigit(d)}
                >
                  {d}
                </FastTapButton>
              ))}
              <FastTapButton
                className="numpad-key"
                style={{ minHeight: 50, fontSize: 14, color: '#64748b' }}
                soundEnabled={soundEnabled}
                onTap={handleClear}
              >
                クリア
              </FastTapButton>
              <FastTapButton
                className="numpad-key"
                style={{ minHeight: 50, fontSize: 22 }}
                soundEnabled={soundEnabled}
                onTap={() => handleDigit('0')}
              >
                0
              </FastTapButton>
              <FastTapButton
                className="numpad-key action-del"
                style={{ minHeight: 50, fontSize: 14 }}
                soundEnabled={soundEnabled}
                onTap={handleBackspace}
              >
                1字けす
              </FastTapButton>
            </div>

            <FastTapButton
              className="btn-primary"
              style={{ width: '100%', padding: '13px 18px' }}
              disabled={!decodedPreview}
              soundEnabled={soundEnabled}
              onTap={handleConfirmRestore}
            >
              この番号で記録を復元する
            </FastTapButton>

            {message && (
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 800,
                  color: message.kind === 'ok' ? '#16a34a' : '#dc2626',
                }}
              >
                {message.text}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
