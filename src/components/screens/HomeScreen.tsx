import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Flame,
  Home,
  KeyRound,
  Map as MapIcon,
  Play,
  RefreshCw,
  Settings,
  Sparkles,
} from 'lucide-react';
import { FastTapButton } from '../common/FastTapButton';
import { STAGES, getStageById, getStepById } from '../../curriculum';
import { masteryAssessor } from '../../services/masteryAssessor';
import {
  getAllWeeklySummaries,
  getStreakDays,
  getWeeklyStickerSummary,
} from '../../store/useAppStore';
import { DAILY_DRILL_GOAL, PROBLEMS_PER_SET, StageId } from '../../types/curriculum';
import { ChildProfile } from '../../types/storage';
import {
  formatShortMonthDay,
  formatTimeMmSs,
  getDateKey,
  getWeekKey,
  getWeekdayLabelJa,
  shiftWeekKey,
} from '../../utils/dateHelpers';

interface HomeScreenProps {
  profile: ChildProfile;
  profiles: ChildProfile[];
  soundEnabled: boolean;
  onSelectProfile: (profileId: string) => void;
  onStartStandardDrill: (stepId: string) => void;
  onStartFreeDrill: (stepId: string) => void;
  onStartWeaknessDrill: () => void;
  onSetCurrentStep: (stepId: string) => void;
  onSwitchProfile: () => void;
  onOpenSyncModal: () => void;
  onOpenParentModal: () => void;
}

type HomeTab = 'today' | 'map' | 'stickers';

const STATUS_LABELS: Record<string, string> = {
  mastered: 'マスター',
  practicing: '定着中',
  weak: '苦手・要復習',
  unattempted: '未学習',
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  profile,
  profiles,
  soundEnabled,
  onSelectProfile,
  onStartStandardDrill,
  onStartFreeDrill,
  onStartWeaknessDrill,
  onSetCurrentStep,
  onSwitchProfile,
  onOpenSyncModal,
  onOpenParentModal,
}) => {
  const currentStep = getStepById(profile.currentStepId);
  const currentStage = getStageById(currentStep.stageId);

  const [tab, setTab] = useState<HomeTab>('today');
  const [selectedStageId, setSelectedStageId] = useState<StageId>(currentStep.stageId);
  const [selectedWeekKey, setSelectedWeekKey] = useState<string>(() => getWeekKey());

  useEffect(() => {
    setSelectedStageId(getStepById(profile.currentStepId).stageId);
  }, [profile.id, profile.currentStepId]);

  const todayKey = getDateKey();
  const thisWeekKey = getWeekKey();
  const todayActivity = profile.dailyHistory[todayKey];
  const todaySets = todayActivity?.setsCompleted ?? 0;
  const todayStickers = todayActivity?.stickersEarned ?? 0;
  const streakDays = getStreakDays(profile, todayKey);

  const report = useMemo(() => masteryAssessor.evaluateProfile(profile), [profile]);
  const thisWeekSummary = useMemo(
    () => getWeeklyStickerSummary(profile, thisWeekKey),
    [profile, thisWeekKey]
  );
  const selectedWeekSummary = useMemo(
    () => getWeeklyStickerSummary(profile, selectedWeekKey),
    [profile, selectedWeekKey]
  );
  const weeklyHistory = useMemo(() => getAllWeeklySummaries(profile), [profile]);

  const currentStepProg = profile.stepProgress[currentStep.id];
  const qualifiedClears = currentStepProg?.qualifiedClears ?? 0;
  const remainingClears = Math.max(0, currentStep.requiredClears - qualifiedClears);
  const weakCount = Object.keys(profile.weakPool).length;
  const selectedStage = getStageById(selectedStageId);

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="topbar-left">
          <div className="sibling-switcher" role="group" aria-label="こども切替">
            {profiles.map((p) => {
              const isActive = p.id === profile.id;
              return (
                <FastTapButton
                  key={p.id}
                  className={`sibling-tab ${isActive ? 'active' : ''}`}
                  soundEnabled={soundEnabled}
                  onTap={() => onSelectProfile(p.id)}
                >
                  <span>{p.avatar}</span>
                  <span>{p.name}</span>
                  <span className="sibling-grade">({p.gradeLabel})</span>
                </FastTapButton>
              );
            })}
          </div>
          <FastTapButton
            className="icon-btn"
            soundEnabled={soundEnabled}
            onTap={onSwitchProfile}
            aria-label="スタート画面へもどる"
          >
            <Home size={14} />
            はじめへ
          </FastTapButton>
        </div>

        <div className="topbar-stats">
          <span className="stat-chip streak">🔥 れんぞく {streakDays}日</span>
          <span className="stat-chip stickers">
            🌟 きょう {todayStickers}/{DAILY_DRILL_GOAL}まい（今週 {thisWeekSummary.totalStickers}まい）
          </span>
          <span className="stat-chip points">⭐ {profile.points} pt</span>
          <FastTapButton className="icon-btn" soundEnabled={soundEnabled} onTap={onOpenSyncModal}>
            <KeyRound size={15} />
            きろく引き継ぎ
          </FastTapButton>
          <FastTapButton className="icon-btn" soundEnabled={soundEnabled} onTap={onOpenParentModal}>
            <Settings size={15} />
            ほごしゃ
          </FastTapButton>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="nav-tabs" aria-label="メニュー">
        <FastTapButton
          className={`nav-tab ${tab === 'today' ? 'active' : ''}`}
          soundEnabled={soundEnabled}
          onTap={() => setTab('today')}
        >
          <BookOpen size={17} />
          きょうの学習
        </FastTapButton>
        <FastTapButton
          className={`nav-tab ${tab === 'map' ? 'active' : ''}`}
          soundEnabled={soundEnabled}
          onTap={() => setTab('map')}
        >
          <MapIcon size={17} />
          ステップ一覧（A〜J）
        </FastTapButton>
        <FastTapButton
          className={`nav-tab ${tab === 'stickers' ? 'active' : ''}`}
          soundEnabled={soundEnabled}
          onTap={() => setTab('stickers')}
        >
          <Award size={17} />
          週間シール帳・苦手分析
        </FastTapButton>
      </nav>

      {/* TAB 1: TODAY'S LEARNING */}
      {tab === 'today' && (
        <>
          <section className="sticker-strip-card">
            <div>
              <div style={{ fontSize: 16, fontWeight: 900, color: '#92400e' }}>
                🌟 きょうの 5回チャレンジ（1日5回で シール5まい！）
              </div>
              <div style={{ fontSize: 13, color: '#a16207', fontWeight: 700, marginTop: 2 }}>
                きょうのプリント：{todaySets} / {DAILY_DRILL_GOAL} 回 ・ 今週のごうけいシール：
                <strong>{thisWeekSummary.totalStickers} まい</strong>
              </div>
            </div>
            <div className="sticker-slots">
              {Array.from({ length: DAILY_DRILL_GOAL }, (_, idx) => {
                const filled = idx < todayStickers;
                return (
                  <div key={idx} className={`sticker-slot ${filled ? 'filled' : ''}`}>
                    {filled ? '🌟' : `${idx + 1}回目`}
                  </div>
                );
              })}
            </div>
          </section>

          <div className="home-grid">
            {/* Main Current Step Card */}
            <section className="card hero-card" style={{ borderTopColor: currentStage.color }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span className="stage-badge" style={{ background: currentStage.color }}>
                    {currentStep.id}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#64748b' }}>
                    {currentStage.name}
                  </span>
                </div>

                <h2 style={{ margin: '10px 0 4px', fontSize: 25, fontWeight: 900 }}>
                  {currentStep.title}
                </h2>
                <p style={{ margin: '0 0 12px', color: '#475569', fontSize: 14 }}>
                  {currentStep.description}
                  <span style={{ marginLeft: 10, color: '#64748b', fontWeight: 700 }}>
                    （例：{currentStep.exampleText}）
                  </span>
                </p>

                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 14,
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#334155' }}>
                      進級までの合格スタンプ
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                      {remainingClears > 0
                        ? `90%以上＋目標タイム以内で あと ${remainingClears} 回クリアすると進級！`
                        : 'このステップの合格条件をクリアしています！'}
                    </div>
                  </div>
                  <div className="clear-dots">
                    {Array.from({ length: currentStep.requiredClears }, (_, idx) => (
                      <span
                        key={idx}
                        className={`clear-dot ${idx < qualifiedClears ? 'done' : ''}`}
                      >
                        {idx < qualifiedClears ? '✓' : idx + 1}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="meta-row">
                <div className="meta-box">
                  <div className="meta-label">もんだい数</div>
                  <div className="meta-value">{PROBLEMS_PER_SET}問（自動作成）</div>
                </div>
                <div className="meta-box">
                  <div className="meta-label">目標タイム</div>
                  <div className="meta-value">{formatTimeMmSs(currentStep.targetTimeSec)}</div>
                </div>
                <div className="meta-box">
                  <div className="meta-label">ベスト記録 / 反復</div>
                  <div className="meta-value">
                    {currentStepProg?.bestTimeSec != null
                      ? formatTimeMmSs(currentStepProg.bestTimeSec)
                      : '--:--'}
                    <span style={{ fontSize: 13, color: '#64748b', marginLeft: 6 }}>
                      ({currentStepProg?.totalSets ?? 0}回)
                    </span>
                  </div>
                </div>
              </div>

              <FastTapButton
                className="btn-primary"
                style={{ width: '100%', padding: '16px 24px', fontSize: 19 }}
                soundEnabled={soundEnabled}
                onTap={() => onStartStandardDrill(currentStep.id)}
              >
                <Play size={22} fill="currentColor" />
                このプリントを はじめる（20問）
              </FastTapButton>
            </section>

            {/* Right Column: Fraction Course, Weakness & Free Repetition */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <section
                className="card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  borderLeft: '6px solid #16a34a',
                  background: '#f0fdf4',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 17, fontWeight: 900, color: '#15803d' }}>
                    🍰 分数とっくんコース
                  </span>
                  <span className="status-badge mastered">全20ステップ</span>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: '#166534' }}>
                  図でわかる分数のきほんから、同分母のたし算・ひき算、等しい分数、約分、通分までスモールステップで練習できます。
                </p>
                <FastTapButton
                  className="btn-primary"
                  style={{ background: '#16a34a', padding: '11px 16px', fontSize: 15 }}
                  soundEnabled={soundEnabled}
                  onTap={() => {
                    setSelectedStageId('G');
                    setTab('map');
                  }}
                >
                  分数（Stage G）をえらぶ
                </FastTapButton>
              </section>

              <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 17, fontWeight: 900, color: '#c2410c' }}>
                    <Flame size={18} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                    苦手克服プリント
                  </span>
                  <span className="status-badge weak">
                    要復習 {weakCount}件
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>
                  まちがえた問題や 時間がかかった範囲から、20問を自動で組み合わせて出題します。
                </p>

                {report.weakSkills.length > 0 ? (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {report.weakSkills.slice(0, 3).map((sk) => (
                      <span
                        key={sk.skillTag}
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          background: '#fff7ed',
                          border: '1px solid #fed7aa',
                          color: '#9a3412',
                          borderRadius: 999,
                          padding: '3px 10px',
                        }}
                      >
                        {sk.label}（{sk.accuracyPercent}%）
                      </span>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: '#64748b', fontWeight: 700 }}>
                    ※ まずは得意・苦手を判定するため、通常プリントに取り組もう！
                  </div>
                )}

                <FastTapButton
                  className="btn-accent"
                  soundEnabled={soundEnabled}
                  onTap={onStartWeaknessDrill}
                >
                  <Sparkles size={17} />
                  苦手をあつめて 20問スタート
                </FastTapButton>
              </section>

              <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 16, fontWeight: 900 }}>
                  <RefreshCw size={16} style={{ verticalAlign: '-2px', marginRight: 6 }} />
                  好きな単元を くり返し反復
                </div>
                <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
                  「九九だけもう1回」「分数だけ特訓」など、A〜J のどのステップも何度でも練習できます。
                </p>
                <FastTapButton
                  className="btn-secondary"
                  soundEnabled={soundEnabled}
                  onTap={() => setTab('map')}
                >
                  ステップ一覧（A〜J）をみる
                </FastTapButton>
              </section>
            </div>
          </div>
        </>
      )}

      {/* TAB 2: STAGE & STEP MAP */}
      {tab === 'map' && (
        <section className="card">
          <div style={{ marginBottom: 12 }}>
            <h2 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 900 }}>
              全10ステージ（A〜J）ステップ一覧
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
              くり返し練習したいステップを選ぶか、「いまのステップに設定」で学習の進め方を調整できます。
            </p>
          </div>

          <div className="stage-pills">
            {STAGES.map((st) => {
              const active = st.id === selectedStageId;
              const sum = report.stageSummaries.find((s) => s.stageId === st.id);
              return (
                <button
                  key={st.id}
                  type="button"
                  className={`stage-pill ${active ? 'active' : ''}`}
                  style={
                    active
                      ? { background: st.color, borderColor: st.color }
                      : { borderColor: '#cbd5e1' }
                  }
                  onClick={() => setSelectedStageId(st.id)}
                >
                  Stage {st.id}
                  {sum && sum.masteredSteps > 0 ? ` (${sum.masteredSteps}/${sum.totalSteps})` : ''}
                </button>
              );
            })}
          </div>

          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderLeft: `6px solid ${selectedStage.color}`,
              borderRadius: 14,
              padding: '12px 16px',
              marginBottom: 14,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ fontSize: 18, fontWeight: 900 }}>{selectedStage.name}</div>
              <span className="pill-choice">{selectedStage.gradeHint}</span>
            </div>
            <div style={{ fontSize: 13, color: '#475569', marginTop: 2 }}>{selectedStage.subtitle}</div>
          </div>

          <div className="step-list">
            {selectedStage.steps.map((step) => {
              const assess = report.stepAssessments[step.id];
              const prog = profile.stepProgress[step.id];
              const isCurrent = profile.currentStepId === step.id;
              return (
                <div key={step.id} className={`step-row ${isCurrent ? 'current' : ''}`}>
                  <div style={{ flex: 1, minWidth: 230 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 16 }}>
                        {step.id}：{step.title}
                      </strong>
                      {isCurrent && (
                        <span className="switch-tag" style={{ background: '#dbeafe' }}>
                          いまここ
                        </span>
                      )}
                      {assess && (
                        <span className={`status-badge ${assess.status}`}>
                          {STATUS_LABELS[assess.status]}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
                      例：{step.exampleText} ／ 目標：{formatTimeMmSs(step.targetTimeSec)}
                      {prog && prog.totalSets > 0 && (
                        <span style={{ marginLeft: 10, color: '#334155', fontWeight: 700 }}>
                          ｜ 反復 {prog.totalSets}回 ・ 正答率 {assess.accuracyPercent}% ・ 最速{' '}
                          {prog.bestTimeSec != null ? formatTimeMmSs(prog.bestTimeSec) : '--'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {!isCurrent && (
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: '8px 12px', fontSize: 13 }}
                        onClick={() => onSetCurrentStep(step.id)}
                      >
                        現在地に設定
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '9px 16px', fontSize: 14 }}
                      onClick={() =>
                        isCurrent ? onStartStandardDrill(step.id) : onStartFreeDrill(step.id)
                      }
                    >
                      <Play size={15} fill="currentColor" />
                      20問とっくん
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: WEEKLY STICKER BOOK & WEAKNESS ANALYSIS */}
      {tab === 'stickers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Weekly Sticker Calendar */}
          <section className="card">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div>
                <h2 style={{ margin: '0 0 2px', fontSize: 20, fontWeight: 900 }}>
                  🏅 週間シール帳（1日5回 ＝ シール5まい）
                </h2>
                <div style={{ fontSize: 13, color: '#64748b', fontWeight: 700 }}>
                  月曜〜日曜の 1週間ごとにシールの合計枚数をカウントします
                </div>
              </div>
              <div
                style={{
                  background: '#fefce8',
                  border: '2px solid #facc15',
                  borderRadius: 14,
                  padding: '8px 16px',
                  fontSize: 18,
                  fontWeight: 900,
                  color: '#a16207',
                }}
              >
                この週の合計：{selectedWeekSummary.totalStickers} / 35 まい
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: 14,
                gap: 8,
              }}
            >
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '7px 12px', fontSize: 13 }}
                onClick={() => setSelectedWeekKey((wk) => shiftWeekKey(wk, -1))}
              >
                <ChevronLeft size={16} />
                前の週
              </button>
              <strong style={{ fontSize: 15 }}>
                {selectedWeekSummary.label}
                {selectedWeekKey === thisWeekKey && '（今週）'}
              </strong>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '7px 12px', fontSize: 13 }}
                disabled={selectedWeekKey >= thisWeekKey}
                onClick={() => setSelectedWeekKey((wk) => shiftWeekKey(wk, 1))}
              >
                次の週
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="week-grid">
              {selectedWeekSummary.days.map((day, idx) => {
                const isToday = day.dateKey === todayKey;
                return (
                  <div key={day.dateKey} className={`week-day-card ${isToday ? 'today' : ''}`}>
                    <div style={{ fontSize: 13, fontWeight: 800 }}>
                      {formatShortMonthDay(day.dateKey)}({getWeekdayLabelJa(idx)})
                    </div>
                    <div className="mini-stickers">
                      {Array.from({ length: DAILY_DRILL_GOAL }, (_, sIdx) => (
                        <span
                          key={sIdx}
                          className={`mini-dot ${sIdx < day.stickersEarned ? 'filled' : ''}`}
                        >
                          {sIdx < day.stickersEarned ? '★' : ''}
                        </span>
                      ))}
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 700, marginTop: 6 }}>
                      {day.stickersEarned}まい（{day.setsCompleted}回）
                    </div>
                  </div>
                );
              })}
            </div>

            {weeklyHistory.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#475569', marginBottom: 6 }}>
                  週ごとの合計シール枚数
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {weeklyHistory.slice(0, 8).map((wk) => (
                    <button
                      key={wk.weekKey}
                      type="button"
                      className={`pill-choice ${wk.weekKey === selectedWeekKey ? 'selected' : ''}`}
                      onClick={() => setSelectedWeekKey(wk.weekKey)}
                    >
                      {wk.label}：{wk.totalStickers}まい
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Mastery & Weakness Analysis */}
          <section className="card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
                marginBottom: 12,
              }}
            >
              <div>
                <h2 style={{ margin: '0 0 2px', fontSize: 20, fontWeight: 900 }}>
                  📊 習熟度・苦手な範囲の分析
                </h2>
                <div style={{ fontSize: 13, color: '#64748b' }}>
                  正答率・解答スピード・お直し履歴をもとに自動判定しています（将来AI判定と連携予定）
                </div>
              </div>
              <span className="stat-chip points">全体習熟度 {report.overallMasteryPercent}%</span>
            </div>

            <div
              style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                borderRadius: 12,
                padding: '10px 14px',
                fontSize: 14,
                fontWeight: 700,
                color: '#1e40af',
                marginBottom: 16,
              }}
            >
              💡 おすすめ：{report.recommendedNextAction}
            </div>

            {/* Weak Skills Ranking */}
            <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 900 }}>
              苦手な計算ジャンル（精度・スピード分析）
            </h3>
            {report.weakSkills.length === 0 ? (
              <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 16px' }}>
                まだ分析データが十分ではありません。プリントを解くと、ここに苦手な計算パターンが表示されます。
              </p>
            ) : (
              <div className="step-list" style={{ marginBottom: 18 }}>
                {report.weakSkills.map((sk) => (
                  <div key={sk.skillTag} className="step-row">
                    <div>
                      <strong style={{ fontSize: 15 }}>{sk.label}</strong>
                      <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>
                        正答率 {sk.accuracyPercent}%（{sk.attempts}問中） ／ 平均{' '}
                        {(sk.avgMs / 1000).toFixed(1)}秒（目標 {(sk.targetMs / 1000).toFixed(1)}秒）
                      </div>
                    </div>
                    {sk.relatedStepIds[0] && (
                      <button
                        type="button"
                        className="btn-accent"
                        style={{ padding: '8px 14px', fontSize: 13 }}
                        onClick={() => onStartFreeDrill(sk.relatedStepIds[0])}
                      >
                        <RefreshCw size={14} />
                        {sk.relatedStepIds[0]} を20問反復
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Weak Steps */}
            {report.weakSteps.length > 0 && (
              <>
                <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 900 }}>
                  要復習ステップ
                </h3>
                <div className="step-list" style={{ marginBottom: 18 }}>
                  {report.weakSteps.map((ws) => (
                    <div key={ws.stepId} className="step-row">
                      <div>
                        <strong>
                          {ws.stepId}：{ws.title}
                        </strong>
                        <div style={{ fontSize: 13, color: '#dc2626', fontWeight: 700 }}>
                          {ws.reason}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ padding: '8px 14px', fontSize: 13 }}
                        onClick={() => onStartFreeDrill(ws.stepId)}
                      >
                        20問やりなおす
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Stage progress grid */}
            <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 900 }}>
              ステージ別マスター状況
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
              {report.stageSummaries.map((st) => {
                const pct = Math.round((st.masteredSteps / st.totalSteps) * 100);
                return (
                  <div
                    key={st.stageId}
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: 12,
                      padding: '10px 12px',
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 800 }}>Stage {st.stageId}</div>
                    <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>
                      マスター {st.masteredSteps}/{st.totalSteps}
                      {st.weakSteps > 0 ? ` ・ 要復習 ${st.weakSteps}` : ''}
                    </div>
                    <div className="progress-bar-bg" style={{ height: 7 }}>
                      <div
                        className="progress-bar-fill"
                        style={{ width: `${pct}%`, background: '#16a34a' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
