import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Keyboard,
  Mic,
  PhoneOff,
  Radio,
  Send,
  Shield,
  SkipForward,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { AGENTS } from '../data/agents';
import {
  requestAgentReply,
  synthesizeSpeech,
  transcribeAudio,
} from '../services/api';
import { extractAndUpdateMemory } from '../services/memory';
import { buildFallbackOpening } from '../services/prompt';
import { soundEngine } from '../services/ringtone';
import { ttsPlayer } from '../services/ttsPlayer';
import { wavRecorder } from '../services/wavRecorder';
import {
  ActiveMission,
  AgentId,
  AgentMemory,
  AppSettings,
  CallWrapStage,
  ChatMessage,
  CustomAvatarMap,
} from '../types';
import { AgentAvatar } from './AgentAvatar';

export interface PreloadedOpening {
  spokenText: string;
  audioBlob: Blob | null;
}

interface ActiveCallScreenProps {
  agentId: AgentId;
  mission: ActiveMission;
  settings: AppSettings;
  liveAi: boolean;
  customAvatars: CustomAvatarMap;
  agentMemory: AgentMemory;
  preloadedOpeningPromise: Promise<PreloadedOpening> | null;
  onMemoryUpdated: (agentId: AgentId, nextMemory: AgentMemory) => void;
  onCallEnded: () => void;
  onRequestParentUnlock: () => void;
}

type CallPhase = 'connecting' | 'speaking' | 'listening' | 'thinking' | 'ending';

const DEMO_QUICK_REPLIES = [
  '好的！我现在就去！',
  '我最喜欢恐龙乐高！',
  '收到！特工出发！',
];

const DEMO_BYE_REPLIES = [
  '拜拜！你快去打怪兽吧！',
  '拜拜！我会乖乖完成任务的！',
];

/**
 * Splits a multi-clause Chinese reply into at most 2 natural chunks so the first
 * chunk can be synthesized & played in ~0.7s while the second chunk synthesizes in parallel.
 */
function splitIntoSpeechChunks(text: string): string[] {
  const clean = text.trim();
  if (clean.length <= 20) return [clean];

  // Prefer splitting right after the first sentence-ending punctuation
  for (let i = 7; i <= clean.length - 6; i++) {
    if ('。！？!?'.includes(clean[i])) {
      return [clean.slice(0, i + 1).trim(), clean.slice(i + 1).trim()].filter(Boolean);
    }
  }
  // Fallback: split at first natural comma pause within a comfortable opening window
  const maxCommaIdx = Math.min(26, clean.length - 6);
  for (let i = 8; i <= maxCommaIdx; i++) {
    if ('，,；;'.includes(clean[i])) {
      return [clean.slice(0, i + 1).trim(), clean.slice(i + 1).trim()].filter(Boolean);
    }
  }
  return [clean];
}

export const ActiveCallScreen: React.FC<ActiveCallScreenProps> = ({
  agentId,
  mission,
  settings,
  liveAi,
  customAvatars,
  agentMemory,
  preloadedOpeningPromise,
  onMemoryUpdated,
  onCallEnded,
  onRequestParentUnlock,
}) => {
  const agent = AGENTS[agentId];

  const [phase, setPhase] = useState<CallPhase>('connecting');
  const [wrapStage, setWrapStage] = useState<CallWrapStage>('normal');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [turnCount, setTurnCount] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [speechActive, setSpeechActive] = useState(false);
  const [lastAgentLine, setLastAgentLine] = useState('正在接通 M-03G 加密频道...');
  const [lastChildLine, setLastChildLine] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [showTextInput, setShowTextInput] = useState(false);
  const [sttFallbackMode, setSttFallbackMode] = useState(false);
  const [draftText, setDraftText] = useState('');

  // Long-press shield unlock
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef(0);

  // Refs to prevent stale closures & race conditions across async steps
  const activeRef = useRef(true);
  const turnTokenRef = useRef(0);
  const historyRef = useRef<ChatMessage[]>([]);
  const turnRef = useRef(0);
  const wrapStageRef = useRef<CallWrapStage>('normal');
  const silenceCountRef = useRef(0);
  const memorySavedRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const persistMemoryOnce = useCallback(() => {
    if (memorySavedRef.current) return;
    const snapshot = [...historyRef.current];
    if (!snapshot.some((m) => m.role === 'user')) return;
    memorySavedRef.current = true;

    void extractAndUpdateMemory({
      agent,
      mission,
      history: snapshot,
      existing: agentMemory,
      settings,
      liveAi,
    })
      .then((updated) => {
        onMemoryUpdated(agentId, updated);
      })
      .catch(() => {
        // Non-blocking memory extraction
      });
  }, [agent, agentId, agentMemory, liveAi, mission, onMemoryUpdated, settings]);

  const cleanupCallHardware = useCallback(() => {
    activeRef.current = false;
    turnTokenRef.current += 1;
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    ttsPlayer.stop();
    wavRecorder.release();
    soundEngine.stopRingtone();
    soundEngine.stopThinkingAmbience();
  }, []);

  const finishCall = useCallback(() => {
    if (!activeRef.current) return;
    persistMemoryOnce();
    cleanupCallHardware();
    soundEngine.playHangupCue();
    onCallEnded();
  }, [cleanupCallHardware, onCallEnded, persistMemoryOnce]);

  // Call duration clock
  useEffect(() => {
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Speak text using parallel split-sentence cloud TTS (cuts first-audio latency in half!)
  const speakLine = useCallback(
    async (text: string, token: number, prebuiltBlob?: Blob | null) => {
      if (!activeRef.current || turnTokenRef.current !== token) return;

      // Fast path: preloaded opening audio already ready
      if (prebuiltBlob) {
        soundEngine.stopThinkingAmbience();
        setPhase('speaking');
        setLastAgentLine(text);
        try {
          await ttsPlayer.playBlob(prebuiltBlob, agent);
          return;
        } catch {
          if (!activeRef.current || turnTokenRef.current !== token) return;
          await ttsPlayer.speakWithBrowser(text, agent);
          return;
        }
      }

      if (!liveAi) {
        soundEngine.stopThinkingAmbience();
        setPhase('speaking');
        setLastAgentLine(text);
        await ttsPlayer.speakWithBrowser(text, agent);
        return;
      }

      const chunks = splitIntoSpeechChunks(text);
      // Fire synthesis requests for all chunks in parallel immediately
      const blobPromises = chunks.map((chunk) =>
        synthesizeSpeech(chunk, agent, settings).catch(() => null)
      );

      let startedSpeakingUi = false;
      for (let i = 0; i < chunks.length; i++) {
        const blob = await blobPromises[i];
        if (!activeRef.current || turnTokenRef.current !== token) return;

        if (!startedSpeakingUi) {
          startedSpeakingUi = true;
          soundEngine.stopThinkingAmbience();
          setPhase('speaking');
          setLastAgentLine(text);
        }

        if (blob) {
          try {
            await ttsPlayer.playBlob(blob, agent);
            continue;
          } catch {
            // Fall through to browser speech for this chunk
          }
        } else if (i === 0) {
          showToast('云端配音暂时不可用，已切换本地语音');
        }

        if (!activeRef.current || turnTokenRef.current !== token) return;
        await ttsPlayer.speakWithBrowser(chunks[i], agent);
      }
    },
    [agent, liveAi, settings, showToast]
  );

  const startListeningRef = useRef<() => Promise<void>>(async () => {});

  const handleChildUtterance = useCallback(
    async (utterance: string) => {
      if (!activeRef.current) return;
      const token = ++turnTokenRef.current;
      const cleaned = utterance.trim();
      if (!cleaned) {
        await speakLine('哎呀刚才信号有点抖，小特工再大声说一遍好不好？', token);
        if (activeRef.current && turnTokenRef.current === token) {
          void startListeningRef.current();
        }
        return;
      }

      silenceCountRef.current = 0;
      setLastChildLine(cleaned);
      setPhase('thinking');
      soundEngine.startThinkingAmbience();

      const nextTurn = turnRef.current + 1;
      turnRef.current = nextTurn;
      setTurnCount(nextTurn);

      historyRef.current = [
        ...historyRef.current,
        { role: 'user', content: cleaned, timestamp: Date.now() },
      ];

      // Determine graceful wrap-up stage (NEVER cut off abruptly!)
      const childExplicitBye = /(拜拜|再见|先挂|挂电话)/.test(cleaned);
      const reachedLimit = settings.maxTurns > 0 && nextTurn >= settings.maxTurns;
      let targetStage: CallWrapStage = wrapStageRef.current;

      if (wrapStageRef.current === 'urgent_excuse') {
        targetStage = 'final_goodbye';
      } else if (childExplicitBye) {
        targetStage = 'final_goodbye';
      } else if (reachedLimit) {
        targetStage = 'urgent_excuse';
        soundEngine.playUrgentAlertCue();
      } else {
        targetStage = 'normal';
      }

      wrapStageRef.current = targetStage;
      setWrapStage(targetStage);

      try {
        const reply = await requestAgentReply({
          agent,
          mission,
          history: historyRef.current,
          turnCount: nextTurn,
          settings,
          liveAi,
          memory: agentMemory,
          wrapStage: targetStage,
        });

        if (!activeRef.current || turnTokenRef.current !== token) return;

        historyRef.current = [
          ...historyRef.current,
          { role: 'assistant', content: reply.spokenText, timestamp: Date.now() },
        ];

        await speakLine(reply.spokenText, token);
        if (!activeRef.current || turnTokenRef.current !== token) return;

        if (targetStage === 'final_goodbye') {
          persistMemoryOnce();
          setPhase('ending');
          window.setTimeout(() => {
            if (activeRef.current && turnTokenRef.current === token) {
              finishCall();
            }
          }, 2200);
        } else {
          window.setTimeout(() => {
            if (activeRef.current && turnTokenRef.current === token) {
              void startListeningRef.current();
            }
          }, 320);
        }
      } catch (err) {
        if (turnTokenRef.current !== token) return;
        soundEngine.stopThinkingAmbience();
        if (!activeRef.current) return;
        showToast(err instanceof Error ? err.message : '信号波动，请再说一次');
        await speakLine('总部信号刚刚闪了一下，小特工能再和我说一次吗？', token);
        if (activeRef.current && turnTokenRef.current === token) {
          void startListeningRef.current();
        }
      }
    },
    [
      agent,
      agentMemory,
      finishCall,
      liveAi,
      mission,
      persistMemoryOnce,
      settings,
      showToast,
      speakLine,
    ]
  );

  const processRecordedWav = useCallback(
    async (wavBlob: Blob) => {
      if (!activeRef.current) return;
      setMicLevel(0);
      setSpeechActive(false);
      setPhase('thinking');
      soundEngine.playReceivedCue();
      soundEngine.startThinkingAmbience();

      if (!liveAi) {
        await handleChildUtterance(
          wrapStageRef.current === 'urgent_excuse' ? '拜拜！' : '好的，我听到了！'
        );
        return;
      }

      try {
        const text = await transcribeAudio(wavBlob, settings);
        if (!activeRef.current) return;
        await handleChildUtterance(text);
      } catch (err) {
        soundEngine.stopThinkingAmbience();
        if (!activeRef.current) return;
        const msg = err instanceof Error ? err.message : '语音识别失败';
        const isQuotaOrAuth = /(401|402|429|余额|Key|密钥|资源包)/.test(msg);
        if (isQuotaOrAuth) {
          setSttFallbackMode(true);
          setShowTextInput(true);
          setPhase('listening');
          showToast('云端语音识别需要通用账户余额，已切为下方文字/快捷回复模式');
          return;
        }
        showToast(`${msg}，也可点击键盘图标文字回复`);
        const retryToken = ++turnTokenRef.current;
        await speakLine('刚才周围声音有点大，我没听清，小特工再说一次吧！', retryToken);
        if (activeRef.current && turnTokenRef.current === retryToken) {
          void startListeningRef.current();
        }
      }
    },
    [handleChildUtterance, liveAi, settings, showToast, speakLine]
  );

  const startListening = useCallback(async () => {
    if (!activeRef.current) return;

    if (!liveAi || sttFallbackMode) {
      setPhase('listening');
      setSpeechActive(false);
      setMicLevel(0);
      soundEngine.playListeningCue();
      return;
    }

    setPhase('listening');
    setSpeechActive(false);
    setMicLevel(0);
    soundEngine.playListeningCue();

    await wavRecorder.start(
      {
        onLevel: (lvl) => {
          if (activeRef.current) setMicLevel(lvl);
        },
        onSpeechStart: () => {
          if (activeRef.current) setSpeechActive(true);
        },
        onAutoStop: (blob) => {
          void processRecordedWav(blob);
        },
        onSilenceTimeout: () => {
          if (!activeRef.current) return;
          const timeoutToken = ++turnTokenRef.current;
          const childName = settings.childName || '康康';

          if (wrapStageRef.current === 'urgent_excuse') {
            void (async () => {
              wrapStageRef.current = 'final_goodbye';
              setWrapStage('final_goodbye');
              await speakLine(
                `那${agent.name}就先闪电赶去总部处理急事啦，${childName}拜拜，下次再给你打电话！`,
                timeoutToken
              );
              if (activeRef.current && turnTokenRef.current === timeoutToken) {
                persistMemoryOnce();
                setPhase('ending');
                window.setTimeout(() => {
                  if (activeRef.current && turnTokenRef.current === timeoutToken) {
                    finishCall();
                  }
                }, 2000);
              }
            })();
            return;
          }

          silenceCountRef.current += 1;
          if (silenceCountRef.current >= 2) {
            void (async () => {
              soundEngine.playUrgentAlertCue();
              wrapStageRef.current = 'urgent_excuse';
              setWrapStage('urgent_excuse');
              await speakLine(
                `看来${childName}已经去忙啦！正好总部也有急事叫我呢，那我先赶去基地，一会儿等你完成任务再聊，拜拜！`,
                timeoutToken
              );
              if (activeRef.current && turnTokenRef.current === timeoutToken) {
                persistMemoryOnce();
                setPhase('ending');
                window.setTimeout(() => {
                  if (activeRef.current && turnTokenRef.current === timeoutToken) {
                    finishCall();
                  }
                }, 2200);
              }
            })();
          } else {
            void (async () => {
              await speakLine(`喂？${childName}，你在听吗？快大声告诉${agent.name}吧！`, timeoutToken);
              if (activeRef.current && turnTokenRef.current === timeoutToken) {
                window.setTimeout(() => {
                  if (activeRef.current && turnTokenRef.current === timeoutToken) {
                    void startListeningRef.current();
                  }
                }, 300);
              }
            })();
          }
        },
        onError: (msg) => {
          if (!activeRef.current) return;
          showToast(msg);
          setShowTextInput(true);
        },
      },
      {
        silenceMs: settings.vadSilenceMs,
        sensitivity: settings.vadSensitivity,
        maxDurationMs: 14000,
        noSpeechTimeoutMs: 10000,
      }
    );
  }, [
    agent.name,
    finishCall,
    liveAi,
    persistMemoryOnce,
    processRecordedWav,
    settings,
    showToast,
    speakLine,
    sttFallbackMode,
  ]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  // Kick off the opening greeting the moment the call connects
  useEffect(() => {
    activeRef.current = true;
    let cancelled = false;

    const runOpening = async () => {
      const openingToken = ++turnTokenRef.current;
      try {
        if (liveAi) {
          wavRecorder.ensurePermission().catch(() => {});
        }

        let spokenText = '';
        let prebuiltBlob: Blob | null = null;

        if (preloadedOpeningPromise) {
          try {
            const pre = await preloadedOpeningPromise;
            spokenText = pre.spokenText;
            prebuiltBlob = pre.audioBlob;
          } catch {
            // Fall through
          }
        }

        if (!spokenText) {
          try {
            const res = await requestAgentReply({
              agent,
              mission,
              history: [],
              turnCount: 0,
              settings,
              liveAi,
              memory: agentMemory,
              wrapStage: 'normal',
              isOpening: true,
            });
            spokenText = res.spokenText;
          } catch {
            spokenText = buildFallbackOpening(agent, settings.childName, mission, agentMemory);
          }
        }

        if (cancelled || !activeRef.current || turnTokenRef.current !== openingToken) return;

        historyRef.current = [
          { role: 'assistant', content: spokenText, timestamp: Date.now() },
        ];

        await speakLine(spokenText, openingToken, prebuiltBlob);
        if (cancelled || !activeRef.current || turnTokenRef.current !== openingToken) return;

        window.setTimeout(() => {
          if (!cancelled && activeRef.current && turnTokenRef.current === openingToken) {
            void startListeningRef.current();
          }
        }, 350);
      } catch {
        if (!cancelled && activeRef.current && turnTokenRef.current === openingToken) {
          showToast('开场语音加载失败，请重试');
        }
      }
    };

    void runOpening();

    return () => {
      cancelled = true;
      persistMemoryOnce();
      cleanupCallHardware();
    };
    // Run exactly once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleManualFinishSpeaking = () => {
    if (phase !== 'listening') return;
    if (!liveAi) {
      void handleChildUtterance(
        wrapStage === 'urgent_excuse' ? '拜拜！' : '好的，我现在就去！'
      );
      return;
    }
    const blob = wavRecorder.stopAndGetBlob();
    if (blob) {
      void processRecordedWav(blob);
    } else {
      showToast('还没录到声音哦，大声说一句话吧！');
    }
  };

  const handleSkipAgentSpeech = () => {
    if (phase !== 'speaking') return;
    // Bump token so the superseded speakLine caller does not schedule a duplicate startListening
    const skipToken = ++turnTokenRef.current;
    ttsPlayer.stop();
    window.setTimeout(() => {
      if (activeRef.current && turnTokenRef.current === skipToken) {
        void startListeningRef.current();
      }
    }, 150);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftText.trim()) return;
    const text = draftText.trim();
    setDraftText('');
    wavRecorder.cancel();
    ttsPlayer.stop();
    void handleChildUtterance(text);
  };

  /**
   * Parent discreet one-tap button: immediately triggers the HQ urgent-mission excuse
   * at any moment (great when the child is ready to go or in unlimited turn mode).
   */
  const handleManualUrgentExcuse = useCallback(() => {
    if (!activeRef.current || wrapStageRef.current !== 'normal') return;
    const urgentToken = ++turnTokenRef.current;
    wavRecorder.cancel();
    ttsPlayer.stop();
    soundEngine.stopThinkingAmbience();
    soundEngine.playUrgentAlertCue();

    wrapStageRef.current = 'urgent_excuse';
    setWrapStage('urgent_excuse');
    setPhase('thinking');
    soundEngine.startThinkingAmbience();

    void (async () => {
      try {
        const reply = await requestAgentReply({
          agent,
          mission,
          history: [
            ...historyRef.current,
            {
              role: 'user',
              content: `（${settings.childName || '康康'}正在听你说话）`,
              timestamp: Date.now(),
            },
          ],
          turnCount: Math.max(1, turnRef.current),
          settings,
          liveAi,
          memory: agentMemory,
          wrapStage: 'urgent_excuse',
        });
        if (!activeRef.current || turnTokenRef.current !== urgentToken) return;
        historyRef.current = [
          ...historyRef.current,
          { role: 'assistant', content: reply.spokenText, timestamp: Date.now() },
        ];
        await speakLine(reply.spokenText, urgentToken);
        if (!activeRef.current || turnTokenRef.current !== urgentToken) return;
        window.setTimeout(() => {
          if (activeRef.current && turnTokenRef.current === urgentToken) {
            void startListeningRef.current();
          }
        }, 320);
      } catch {
        if (turnTokenRef.current !== urgentToken) return;
        soundEngine.stopThinkingAmbience();
        if (!activeRef.current) return;
        await speakLine(
          `哎呀${settings.childName || '康康'}，总部警报响啦，陈司令官有急事叫我马上赶回去！你也要乖乖去完成${mission.title}哦，跟${agent.name}说声拜拜吧！`,
          urgentToken
        );
        if (activeRef.current && turnTokenRef.current === urgentToken) {
          void startListeningRef.current();
        }
      }
    })();
  }, [agent, agentMemory, liveAi, mission, settings, speakLine]);

  // Discreet parent long-press exit
  const startHold = () => {
    holdStartRef.current = Date.now();
    if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    holdTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - holdStartRef.current) / 1100) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        stopHold();
        persistMemoryOnce();
        cleanupCallHardware();
        onRequestParentUnlock();
      }
    }, 30);
  };
  const stopHold = () => {
    if (holdTimerRef.current) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldProgress(0);
  };

  const waveHeights = [0.45, 0.72, 1.0, 0.85, 1.0, 0.7, 0.45].map((weight, idx) => {
    if (phase === 'speaking') {
      return 14 + ((elapsedSec * 7 + idx * 11) % 24);
    }
    if (phase === 'listening') {
      return Math.max(8, Math.round(8 + micLevel * weight * 42));
    }
    return 8;
  });

  const statusText =
    phase === 'connecting'
      ? '正在接通特工总部...'
      : phase === 'speaking'
        ? wrapStage === 'urgent_excuse'
          ? `${agent.name}收到总部急事呼叫...`
          : `${agent.name}正在说话...`
        : phase === 'listening'
          ? wrapStage === 'urgent_excuse'
            ? `和${agent.name}说声拜拜吧！`
            : liveAi && !sttFallbackMode
              ? speechActive
                ? '听到了！继续说，说完停一下自动发送'
                : '轮到你说话啦，直接大声说就行！'
              : '点下方快捷回复或输入一句话继续聊'
          : phase === 'thinking'
            ? `${agent.name}正在听并思考...`
            : `${agent.name}已紧急出发 · 加密信号正在断开...`;

  const quickReplies = wrapStage === 'urgent_excuse' ? DEMO_BYE_REPLIES : DEMO_QUICK_REPLIES;

  return (
    <div
      className={`relative h-full min-h-[100dvh] w-full flex flex-col justify-between bg-gradient-to-b ${agent.surfaceGradient} m03g-grid overflow-hidden safe-pt safe-pb px-5 select-none`}
    >
      {/* Ambient Hero Glow */}
      <div
        className="pointer-events-none absolute top-1/4 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full blur-3xl transition-opacity duration-500"
        style={{
          background: agent.colorHex,
          opacity: phase === 'speaking' ? 0.42 : phase === 'listening' ? 0.25 : 0.16,
        }}
      />

      {/* Top HUD Bar */}
      <div className="z-10 flex items-center justify-between">
        <div className="flex items-center gap-2 bg-black/30 border border-white/10 rounded-full px-3.5 py-1.5 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-mono font-bold text-white/90">
            {formatTimer(elapsedSec)}
          </span>
          <span className="text-[11px] text-white/50">|</span>
          <span className="text-[11px] font-bold text-white/80">{agent.codeName}</span>
        </div>

        <div className="flex items-center gap-2">
          {settings.maxTurns > 0 && (
            <div className="flex items-center gap-1 bg-black/25 rounded-full px-2.5 py-1.5 border border-white/10">
              {Array.from({ length: settings.maxTurns }).map((_, i) => (
                <span
                  key={i}
                  className="w-2 h-2 rounded-full transition-colors"
                  style={{
                    backgroundColor:
                      i < turnCount ? agent.colorHex : 'rgba(255,255,255,0.2)',
                  }}
                />
              ))}
            </div>
          )}

          {wrapStage === 'normal' && (
            <button
              type="button"
              onClick={handleManualUrgentExcuse}
              className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300 active:scale-95"
              title="家长暗键：立刻触发总部急事呼叫，自然引导孩子说拜拜"
              aria-label="触发总部急事呼叫"
            >
              <BellRing className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowTextInput((v) => !v)}
            className="w-9 h-9 rounded-full bg-black/30 border border-white/15 flex items-center justify-center text-white/70 active:scale-95"
            title="切换文字输入"
            aria-label="文字输入"
          >
            <Keyboard className="w-4 h-4" />
          </button>

          <button
            type="button"
            onPointerDown={startHold}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            className="relative w-9 h-9 rounded-full bg-black/30 border border-white/15 flex items-center justify-center text-white/50"
            title="家长长按返回控制台"
            aria-label="家长长按返回控制台"
          >
            <Shield className="w-4 h-4" />
            {holdProgress > 0 && (
              <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 36 36">
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="3"
                  strokeDasharray={94.2}
                  strokeDashoffset={94.2 * (1 - holdProgress / 100)}
                />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* HQ Urgent Mission Dispatch Banner (shows when agent receives urgent HQ excuse) */}
      {wrapStage !== 'normal' && (
        <div className="z-20 mx-auto mt-2 px-4 py-2 rounded-full bg-gradient-to-r from-amber-500/35 to-rose-500/35 border border-amber-300/80 text-amber-100 text-xs font-extrabold flex items-center gap-1.5 animate-pulse backdrop-blur-md shadow-[0_0_20px_rgba(245,158,11,0.35)]">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
          {wrapStage === 'urgent_excuse'
            ? '特工总部发来紧急任务呼叫！请说拜拜'
            : `${agent.name}正在出发前往总部...`}
        </div>
      )}

      {/* Toast Notification */}
      {notice && (
        <div className="z-20 mx-auto mt-2 px-4 py-1.5 rounded-full bg-amber-500/90 text-slate-950 text-xs font-bold shadow-lg">
          {notice}
        </div>
      )}

      {/* Center Stage: Avatar + Dynamic Aura + Subtitles */}
      <div className="z-10 flex flex-col items-center text-center my-auto py-2">
        <div className="relative flex items-center justify-center mb-5">
          {phase === 'speaking' && (
            <>
              <div
                className="absolute w-40 h-40 rounded-full border-2 animate-ripple-1"
                style={{ borderColor: agent.colorHex }}
              />
              <div
                className="absolute w-40 h-40 rounded-full border-2 animate-ripple-2"
                style={{ borderColor: agent.colorHex }}
              />
            </>
          )}
          {phase === 'listening' && (
            <div
              className="absolute rounded-full border-2 border-emerald-400/70 transition-all duration-100"
              style={{
                width: `${164 + Math.round(micLevel * 38)}px`,
                height: `${164 + Math.round(micLevel * 38)}px`,
                opacity: 0.35 + micLevel * 0.55,
              }}
            />
          )}

          <AgentAvatar
            agentId={agentId}
            customUrl={customAvatars[agentId]}
            size="xl"
            speaking={phase === 'speaking'}
          />
        </div>

        <h1 className="text-2xl font-black text-white tracking-wide mb-1">
          {agent.name}{' '}
          <span className="text-sm font-bold text-white/70">· {agent.roleTitle}</span>
        </h1>

        {/* Status Pill */}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-black/35 border border-white/15 backdrop-blur-md text-xs font-bold text-white/95 mb-4">
          {phase === 'speaking' && <Volume2 className="w-3.5 h-3.5 text-sky-300 animate-pulse" />}
          {phase === 'listening' && <Mic className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />}
          {phase === 'thinking' && <Radio className="w-3.5 h-3.5 text-amber-300 animate-spin" />}
          {phase === 'ending' && <Sparkles className="w-3.5 h-3.5 text-amber-300" />}
          <span>{statusText}</span>
        </div>

        {/* Waveform Equalizer */}
        <div className="flex items-center justify-center gap-1.5 h-12 mb-3">
          {waveHeights.map((h, i) => (
            <div
              key={i}
              className="w-2 rounded-full transition-all duration-100"
              style={{
                height: `${h}px`,
                backgroundColor:
                  phase === 'listening'
                    ? '#34d399'
                    : phase === 'speaking'
                      ? agent.colorHex
                      : 'rgba(255,255,255,0.25)',
              }}
            />
          ))}
        </div>

        {/* Live Subtitle Card */}
        {settings.showSubtitles && (
          <div className="w-full max-w-sm rounded-3xl bg-black/35 border border-white/15 backdrop-blur-md px-5 py-4 text-left space-y-2">
            <div className="text-sm font-semibold text-white leading-relaxed">
              <span className="font-black mr-1.5" style={{ color: agent.colorHex }}>
                {agent.name}:
              </span>
              {lastAgentLine}
            </div>
            {lastChildLine && (
              <div className="text-xs text-emerald-200/90 border-t border-white/10 pt-2">
                <span className="font-bold mr-1.5">{settings.childName || '康康'}:</span>
                {lastChildLine}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Interactive Action Zone */}
      <div className="z-10 w-full max-w-sm mx-auto space-y-3">
        {/* Quick reply buttons for Demo mode or STT billing fallback */}
        {(!liveAi || sttFallbackMode) && phase === 'listening' && (
          <div className="flex flex-wrap justify-center gap-2">
            {quickReplies.map((reply) => (
              <button
                key={reply}
                type="button"
                onClick={() => void handleChildUtterance(reply)}
                className="px-3.5 py-2 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-100 text-xs font-bold active:scale-95 transition"
              >
                {reply}
              </button>
            ))}
          </div>
        )}

        {/* Optional Text Fallback Input */}
        {showTextInput && (
          <form onSubmit={handleSendText} className="flex items-center gap-2">
            <input
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="替小朋友输入一句话..."
              className="flex-1 h-11 rounded-2xl bg-slate-950/80 border border-white/20 px-4 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              className="h-11 px-4 rounded-2xl bg-sky-500 text-white font-bold flex items-center justify-center active:scale-95"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* Primary Child Controls */}
        <div className="flex items-center justify-center gap-4 pt-1">
          {phase === 'listening' && liveAi && !sttFallbackMode && (
            <button
              type="button"
              onClick={handleManualFinishSpeaking}
              className="flex-1 h-14 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-black text-base shadow-[0_6px_24px_rgba(16,185,129,0.45)] flex items-center justify-center gap-2 active:scale-95 transition border-2 border-emerald-200/50"
            >
              <Mic className="w-5 h-5" />
              {wrapStage === 'urgent_excuse' ? '说拜拜 · 发送' : '我说完了 · 发送'}
            </button>
          )}

          {phase === 'speaking' && (
            <button
              type="button"
              onClick={handleSkipAgentSpeech}
              className="flex-1 h-14 rounded-full bg-white/15 border border-white/25 text-white font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition backdrop-blur-md"
            >
              <SkipForward className="w-4 h-4" />
              轮到我说话
            </button>
          )}

          <button
            type="button"
            onClick={finishCall}
            className={`h-16 rounded-full bg-gradient-to-br from-rose-500 to-red-700 text-white flex items-center justify-center shadow-[0_6px_24px_rgba(239,68,68,0.5)] active:scale-90 transition border-2 border-red-300/40 shrink-0 ${
              wrapStage === 'urgent_excuse' ? 'px-5 gap-2 animate-pulse' : 'w-16'
            }`}
            aria-label="挂断通话"
          >
            <PhoneOff className="w-6 h-6" />
            {wrapStage === 'urgent_excuse' && (
              <span className="text-sm font-black whitespace-nowrap">说拜拜挂断</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
