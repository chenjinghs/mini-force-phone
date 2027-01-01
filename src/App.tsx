import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActiveCallScreen, PreloadedOpening } from './components/ActiveCallScreen';
import { IncomingCallScreen } from './components/IncomingCallScreen';
import { ParentConsole } from './components/ParentConsole';
import { ParentLockModal } from './components/ParentLockModal';
import { SettingsModal } from './components/SettingsModal';
import { StandbyScreen } from './components/StandbyScreen';
import { AGENTS } from './data/agents';
import { MISSION_PRESETS } from './data/missions';
import {
  fetchServerHealth,
  isLiveAiAvailable,
  requestAgentReply,
  synthesizeSpeech,
} from './services/api';
import { loadAgentMemories, saveAgentMemories } from './services/memory';
import { buildFallbackOpening } from './services/prompt';
import { soundEngine } from './services/ringtone';
import {
  loadCustomAvatars,
  loadEnergyStars,
  loadSettings,
  saveCustomAvatars,
  saveEnergyStars,
  saveSettings,
} from './services/storage';
import { ttsPlayer } from './services/ttsPlayer';
import {
  ActiveMission,
  AgentId,
  AgentMemory,
  AgentMemoryMap,
  AppScreen,
  AppSettings,
  CustomAvatarMap,
  ServerHealth,
} from './types';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

async function enterFullscreen(): Promise<void> {
  try {
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' });
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
    }
  } catch {
    // Ignore on browsers that restrict fullscreen
  }
}

async function exitFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    }
  } catch {
    // Ignore
  }
}

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('console');
  const [selectedAgent, setSelectedAgent] = useState<AgentId>('volt');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('wakeup');
  const [customMissionText, setCustomMissionText] = useState<string>('');
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [customAvatars, setCustomAvatars] = useState<CustomAvatarMap>(() =>
    loadCustomAvatars()
  );
  const [agentMemories, setAgentMemories] = useState<AgentMemoryMap>(() =>
    loadAgentMemories()
  );
  const [energyStars, setEnergyStars] = useState<number>(() => loadEnergyStars());
  const [overrideMission, setOverrideMission] = useState<ActiveMission | null>(null);
  const [health, setHealth] = useState<ServerHealth>({
    ok: false,
    configured: { zhipu: false, siliconflow: false, custom: false },
  });
  const [showSettings, setShowSettings] = useState(false);
  const [showParentLock, setShowParentLock] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const countdownTimerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const preloadOpeningRef = useRef<Promise<PreloadedOpening> | null>(null);

  useEffect(() => {
    void fetchServerHealth().then(setHealth);
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Block Android swipe-back / back-button & accidental refresh while in child-facing screens
  useEffect(() => {
    if (screen === 'console') return;

    window.history.pushState({ m03gGuard: 1 }, '');
    window.history.pushState({ m03gGuard: 2 }, '');

    const onPopState = () => {
      window.history.pushState({ m03gGuard: Date.now() }, '');
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    window.addEventListener('popstate', onPopState);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [screen]);

  const updateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const updateAvatars = useCallback((next: CustomAvatarMap) => {
    setCustomAvatars(next);
    saveCustomAvatars(next);
  }, []);

  const updateMemories = useCallback((next: AgentMemoryMap) => {
    setAgentMemories(next);
    saveAgentMemories(next);
  }, []);

  const handleSingleMemoryUpdated = useCallback((agentId: AgentId, nextMemory: AgentMemory) => {
    setAgentMemories((prev) => {
      const updated = { ...prev, [agentId]: nextMemory };
      saveAgentMemories(updated);
      return updated;
    });
  }, []);

  const handleEarnStar = useCallback(() => {
    setEnergyStars((prev) => {
      const next = prev + 1;
      saveEnergyStars(next);
      return next;
    });
  }, []);

  const liveAi = useMemo(() => isLiveAiAvailable(settings, health), [settings, health]);

  const activeMission: ActiveMission = useMemo(() => {
    if (overrideMission) return overrideMission;
    const trimmed = customMissionText.trim();
    if (trimmed) {
      return {
        id: 'custom',
        title: trimmed.length > 20 ? `${trimmed.slice(0, 20)}...` : trimmed,
        instruction: `家长临时特别交代的任务：${trimmed}。请用符合你特工身份的趣味方式传达给孩子，并温和鼓励他配合。`,
        isCustom: true,
      };
    }
    const preset =
      MISSION_PRESETS.find((m) => m.id === selectedPresetId) || MISSION_PRESETS[0];
    return {
      id: preset.id,
      title: preset.label,
      instruction: preset.instruction,
      isCustom: false,
    };
  }, [customMissionText, overrideMission, selectedPresetId]);

  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  const acquireWakeLock = useCallback(async () => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (nav.wakeLock) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // Ignore if unsupported or denied
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, []);

  // Re-acquire screen wake lock if phone momentarily switches tabs during an active session
  useEffect(() => {
    if (screen === 'console') return;
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [acquireWakeLock, screen]);

  const triggerRinging = useCallback(() => {
    clearCountdown();
    setScreen('ringing');
    soundEngine.startRingtone(settings.vibrationEnabled);
  }, [clearCountdown, settings.vibrationEnabled]);

  const startOpeningPreload = useCallback(
    (agentId: AgentId, mission: ActiveMission) => {
      const agent = AGENTS[agentId];
      const memory = agentMemories[agentId];
      preloadOpeningRef.current = (async (): Promise<PreloadedOpening> => {
        let spokenText = '';
        try {
          const reply = await requestAgentReply({
            agent,
            mission,
            history: [],
            turnCount: 0,
            settings,
            liveAi,
            memory,
            wrapStage: 'normal',
            isOpening: true,
          });
          spokenText = reply.spokenText;
        } catch {
          spokenText = buildFallbackOpening(agent, settings.childName, mission, memory);
        }

        let audioBlob: Blob | null = null;
        if (liveAi && spokenText) {
          try {
            audioBlob = await synthesizeSpeech(spokenText, agent, settings);
          } catch {
            audioBlob = null;
          }
        }

        return { spokenText, audioBlob };
      })();
    },
    [agentMemories, liveAi, settings]
  );

  const handleLaunchCall = useCallback(() => {
    setOverrideMission(null);
    // Unlock mobile audio & enter immersive fullscreen right inside the parent's tap gesture!
    soundEngine.unlock();
    ttsPlayer.unlock();
    void enterFullscreen();
    void acquireWakeLock();

    // Pre-generate the opening line & TTS while counting down / ringing for 0ms pickup latency!
    startOpeningPreload(selectedAgent, activeMission);

    if (settings.delaySeconds <= 0) {
      triggerRinging();
      return;
    }

    setRemainingSeconds(settings.delaySeconds);
    setScreen('standby');

    clearCountdown();
    let left = settings.delaySeconds;
    countdownTimerRef.current = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        setRemainingSeconds(0);
        triggerRinging();
      } else {
        setRemainingSeconds(left);
      }
    }, 1000);
  }, [
    acquireWakeLock,
    activeMission,
    clearCountdown,
    selectedAgent,
    settings.delaySeconds,
    startOpeningPreload,
    triggerRinging,
  ]);

  const handleAcceptCall = useCallback(() => {
    soundEngine.stopRingtone();
    soundEngine.playAgentIntroFx(selectedAgent);
    ttsPlayer.unlock();
    void enterFullscreen();
    setScreen('incall');
  }, [selectedAgent]);

  const handleDeclineCall = useCallback(() => {
    soundEngine.stopRingtone();
    soundEngine.playHangupCue();
    setScreen('postcall');
  }, []);

  const handleCallEnded = useCallback(() => {
    setScreen('postcall');
  }, []);

  const handleReturnToConsole = useCallback(() => {
    clearCountdown();
    soundEngine.stopRingtone();
    ttsPlayer.stop();
    releaseWakeLock();
    void exitFullscreen();
    setOverrideMission(null);
    setShowParentLock(false);
    setScreen('console');
  }, [clearCountdown, releaseWakeLock]);

  /**
   * Triggers a celebratory 3-second incoming inspection & medal-award call from a teammate
   * after the child finishes a post-call task challenge!
   */
  const handleRequestVictoryCallback = useCallback(
    (teammateId: AgentId) => {
      const completedTitle = activeMission.title;
      const victoryMission: ActiveMission = {
        id: 'praise',
        title: `验收夸奖：${completedTitle}`,
        instruction: `${settings.childName || '康康'}刚刚出色完成了「${completedTitle}」挑战，点亮了第 ${energyStars} 颗特工能量星！你是刚刚听说好消息赶来祝贺他的队友，请超级热情地夸奖他、为他颁发想象中的 M-03G 超级英雄勋章，并开心地聊几句！`,
        isCustom: true,
      };
      setSelectedAgent(teammateId);
      setOverrideMission(victoryMission);
      soundEngine.unlock();
      ttsPlayer.unlock();
      void enterFullscreen();
      startOpeningPreload(teammateId, victoryMission);

      const delay = 3;
      setRemainingSeconds(delay);
      setScreen('standby');
      clearCountdown();
      let left = delay;
      countdownTimerRef.current = window.setInterval(() => {
        left -= 1;
        if (left <= 0) {
          setRemainingSeconds(0);
          triggerRinging();
        } else {
          setRemainingSeconds(left);
        }
      }, 1000);
    },
    [
      activeMission.title,
      clearCountdown,
      energyStars,
      settings.childName,
      startOpeningPreload,
      triggerRinging,
    ]
  );

  const handleToggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void exitFullscreen();
    } else {
      void enterFullscreen();
    }
  }, []);

  useEffect(() => {
    return () => {
      clearCountdown();
      soundEngine.stopRingtone();
      ttsPlayer.stop();
      releaseWakeLock();
    };
  }, [clearCountdown, releaseWakeLock]);

  return (
    <main className="min-h-[100dvh] w-full bg-[#070d1f] text-white">
      {screen === 'console' && (
        <ParentConsole
          selectedAgent={selectedAgent}
          selectedPresetId={selectedPresetId}
          customMissionText={customMissionText}
          settings={settings}
          liveAi={liveAi}
          health={health}
          customAvatars={customAvatars}
          onSelectAgent={setSelectedAgent}
          onSelectPreset={setSelectedPresetId}
          onChangeCustomMission={setCustomMissionText}
          onChangeSettings={updateSettings}
          onOpenSettings={() => setShowSettings(true)}
          onLaunchCall={handleLaunchCall}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          energyStars={energyStars}
        />
      )}

      {screen === 'standby' && (
        <StandbyScreen
          mode="precall"
          agentId={selectedAgent}
          mission={activeMission}
          childName={settings.childName}
          customAvatars={customAvatars}
          remainingSeconds={remainingSeconds}
          onTriggerRingNow={triggerRinging}
          onRequestParentUnlock={() => setShowParentLock(true)}
        />
      )}

      {screen === 'ringing' && (
        <IncomingCallScreen
          agentId={selectedAgent}
          childName={settings.childName}
          customAvatars={customAvatars}
          onAccept={handleAcceptCall}
          onDecline={handleDeclineCall}
        />
      )}

      {screen === 'incall' && (
        <ActiveCallScreen
          agentId={selectedAgent}
          mission={activeMission}
          settings={settings}
          liveAi={liveAi}
          customAvatars={customAvatars}
          agentMemory={agentMemories[selectedAgent]}
          preloadedOpeningPromise={preloadOpeningRef.current}
          onMemoryUpdated={handleSingleMemoryUpdated}
          onCallEnded={handleCallEnded}
          onRequestParentUnlock={() => setShowParentLock(true)}
        />
      )}

      {screen === 'postcall' && (
        <StandbyScreen
          mode="postcall"
          agentId={selectedAgent}
          mission={activeMission}
          childName={settings.childName}
          customAvatars={customAvatars}
          energyStars={energyStars}
          settings={settings}
          liveAi={liveAi}
          onEarnStar={handleEarnStar}
          onRequestVictoryCallback={handleRequestVictoryCallback}
          onRequestParentUnlock={() => setShowParentLock(true)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          health={health}
          customAvatars={customAvatars}
          agentMemories={agentMemories}
          onChangeSettings={updateSettings}
          onChangeAvatars={updateAvatars}
          onChangeMemories={updateMemories}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showParentLock && (
        <ParentLockModal
          onSuccess={handleReturnToConsole}
          onCancel={() => setShowParentLock(false)}
        />
      )}
    </main>
  );
}
