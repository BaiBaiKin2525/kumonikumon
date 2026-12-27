import { useState } from 'react';
import { ParentModal } from './components/modals/ParentModal';
import { SyncModal } from './components/modals/SyncModal';
import { DrillScreen } from './components/screens/DrillScreen';
import { HomeScreen } from './components/screens/HomeScreen';
import { ProfileScreen } from './components/screens/ProfileScreen';
import { ResultScreen } from './components/screens/ResultScreen';
import { generateStepProblemSet, generateWeaknessProblemSet, getStepById } from './curriculum';
import { AttemptRecordInput, useAppStore } from './store/useAppStore';
import { PROBLEMS_PER_SET, Problem } from './types/curriculum';
import { DrillSessionMode, DrillSessionResult } from './types/storage';

type ViewState =
  | { name: 'profiles' }
  | { name: 'home' }
  | {
      name: 'drill';
      mode: DrillSessionMode;
      stepId: string;
      stepTitle: string;
      targetTimeSec: number;
      problems: Problem[];
    }
  | { name: 'result'; result: DrillSessionResult };

export function App() {
  const {
    data,
    activeProfile,
    storageHealth,
    cloudStatus,
    cloudError,
    syncNow,
    selectProfile,
    updateProfile,
    updateSettings,
    completeDrill,
    applyTransferCode,
    importBackupData,
    resetAllData,
  } = useAppStore();

  const [view, setView] = useState<ViewState>({ name: 'profiles' });
  const [parentOpen, setParentOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);

  const startStepDrill = (stepId: string, mode: 'standard' | 'free') => {
    const step = getStepById(stepId);
    const problems = generateStepProblemSet(step.id, PROBLEMS_PER_SET);
    setView({
      name: 'drill',
      mode,
      stepId: step.id,
      stepTitle: `${step.id}：${step.title}`,
      targetTimeSec: step.targetTimeSec,
      problems,
    });
  };

  const startWeaknessDrill = () => {
    const { problems, targetStepIds } = generateWeaknessProblemSet(activeProfile, PROBLEMS_PER_SET);
    const primaryStep = getStepById(targetStepIds[0] ?? activeProfile.currentStepId);
    setView({
      name: 'drill',
      mode: 'weakness',
      stepId: primaryStep.id,
      stepTitle: '苦手克服プリント（自動作成）',
      targetTimeSec: Math.round(
        problems.reduce((sum, p) => sum + getStepById(p.stepId).targetTimeSec, 0) /
          Math.max(1, problems.length)
      ),
      problems,
    });
  };

  const handleDrillComplete = (
    mode: DrillSessionMode,
    stepId: string,
    elapsedSec: number,
    attempts: AttemptRecordInput[]
  ) => {
    const result = completeDrill({ mode, stepId, elapsedSec, attempts });
    setView({ name: 'result', result });
  };

  return (
    <>
      {view.name === 'profiles' && (
        <ProfileScreen
          profiles={data.profiles}
          cloudStatus={cloudStatus}
          soundEnabled={data.settings.soundEnabled}
          onSelectProfile={(id) => {
            selectProfile(id);
            setView({ name: 'home' });
          }}
          onOpenSyncModal={() => setSyncOpen(true)}
          onOpenParentModal={() => setParentOpen(true)}
        />
      )}

      {view.name === 'home' && (
        <HomeScreen
          profile={activeProfile}
          profiles={data.profiles}
          soundEnabled={data.settings.soundEnabled}
          onSelectProfile={selectProfile}
          onStartStandardDrill={(stepId) => startStepDrill(stepId, 'standard')}
          onStartFreeDrill={(stepId) => startStepDrill(stepId, 'free')}
          onStartWeaknessDrill={startWeaknessDrill}
          onSetCurrentStep={(stepId) => updateProfile(activeProfile.id, { currentStepId: stepId })}
          onSwitchProfile={() => setView({ name: 'profiles' })}
          onOpenSyncModal={() => setSyncOpen(true)}
          onOpenParentModal={() => setParentOpen(true)}
        />
      )}

      {view.name === 'drill' && (
        <DrillScreen
          mode={view.mode}
          stepTitle={view.stepTitle}
          targetTimeSec={view.targetTimeSec}
          problems={view.problems}
          inputMode={data.settings.inputMode}
          onChangeInputMode={(mode) => updateSettings({ inputMode: mode })}
          showTimer={data.settings.showTimerDuringDrill}
          soundEnabled={data.settings.soundEnabled}
          onComplete={(elapsedSec, attempts) =>
            handleDrillComplete(view.mode, view.stepId, elapsedSec, attempts)
          }
          onCancel={() => setView({ name: 'home' })}
        />
      )}

      {view.name === 'result' && (
        <ResultScreen
          profile={activeProfile}
          result={view.result}
          onRepeatSame={() =>
            view.result.mode === 'weakness'
              ? startWeaknessDrill()
              : startStepDrill(view.result.stepId, view.result.mode)
          }
          onNextStep={(nextId) => startStepDrill(nextId, 'standard')}
          onWeaknessDrill={startWeaknessDrill}
          onGoHome={() => setView({ name: 'home' })}
        />
      )}

      {syncOpen && (
        <SyncModal
          data={data}
          activeProfile={activeProfile}
          storageHealth={storageHealth}
          cloudStatus={cloudStatus}
          cloudError={cloudError}
          soundEnabled={data.settings.soundEnabled}
          onApplyTransferCode={applyTransferCode}
          onUpdateCloudSync={(cloudSync) => updateSettings({ cloudSync })}
          onSyncNow={syncNow}
          onClose={() => setSyncOpen(false)}
        />
      )}

      {parentOpen && (
        <ParentModal
          data={data}
          activeProfile={activeProfile}
          onUpdateSettings={updateSettings}
          onUpdateCurrentStep={(pid, stepId) => updateProfile(pid, { currentStepId: stepId })}
          onImportBackup={importBackupData}
          onResetAll={resetAllData}
          onClose={() => setParentOpen(false)}
        />
      )}
    </>
  );
}

export default App;
