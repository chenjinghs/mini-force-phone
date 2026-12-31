import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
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
import { buildFallbackOpening, getMinTurnsBeforeEnd } from '../services/prompt';
import { soundEngine } from '../services/ringtone';
import { ttsPlayer } from '../services/ttsPlayer';
import { wavRecorder } from '../services/wavRecorder';
import {
  ActiveMission,
  AgentId,
  AppSettings,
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
  preloadedOpeningPromise: Promise<PreloadedOpening> | null;
  onCallEnded: () => void;
  onRequestParentUnlock: () => void;
}

type CallPhase = 'connecting' | 'speaking' | 'listening' | 'thinking' | 'ending';

const DEMO_QUICK_REPLIES = [
  '好的！我现在就去！',
  '再让我玩一会儿嘛~',
  '收到！特工出发！',
];

export const ActiveCallScreen: React.FC<ActiveCallScreenProps> = ({
  agentId,
  mission,
  settings,
  liveAi,
  customAvatars,
  preloadedOpeningPromise,
  onCallEnded,
  onRequestParentUnlock,
}) => {
  const agent = AGENTS[agentId];

  const [phase, setPhase] = useState<CallPhase>('connecting');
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
  const historyRef = useRef<ChatMessage[]>([]);
  const turnRef = useRef(0);
  const silenceCountRef = useRef(0);

  const showToast = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const cleanupCallHardware = useCallback(() => {
    activeRef.current = false;
    ttsPlayer.stop();
    wavRecorder.release();
    soundEngine.stopRingtone();
    soundEngine.stopThinkingAmbience();
  }, []);

  const finishCall = useCallback(() => {
    if (!activeRef.current) return;
    cleanupCallHardware();
    soundEngine.playHangupCue();
    onCallEnded();
  }, [cleanupCallHardware, onCallEnded]);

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

  // Speak text using cloud TTS (with automatic fallback to browser SpeechSynthesis)
  const speakLine = useCallback(
    async (text: string, prebuiltBlob?: Blob | null) => {
      if (!activeRef.current) return;
      setPhase('speaking');
      setLastAgentLine(text);

      let audioBlob = prebuiltBlob ?? null;
      if (!audioBlob && liveAi) {
        try {
          audioBlob = await synthesizeSpeech(text, agent, settings);
        } catch (err) {
          showToast(
            err instanceof Error
              ? `云端配音暂时不可用，已切换本地语音`
              : '已切换本地语音播报'
          );
        }
      }

      if (!activeRef.current) return;

      // Smoothly stop waiting breath/radio ambience right as the agent begins speaking
      soundEngine.stopThinkingAmbience();

      if (audioBlob) {
        try {
          await ttsPlayer.playBlob(audioBlob);
          return;
        } catch {
          // Fallback cleanly to browser voice
        }
      }

      if (!activeRef.current) return;
      await ttsPlayer.speakWithBrowser(text, agent);
    },
    [agent, liveAi, settings, showToast]
  );

  // Forward declarations via refs so startListening <-> handleChildUtterance stay clean
  const startListeningRef = useRef<() => Promise<void>>(async () => {});

  const handleChildUtterance = useCallback(
    async (utterance: string) => {
      if (!activeRef.current) return;
      const cleaned = utterance.trim();
      if (!cleaned) {
        await speakLine('哎呀刚才信号有点抖，小特工再大声说一遍好不好？');
        if (activeRef.current) {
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

      try {
        const reply = await requestAgentReply({
          agent,
          mission,
          history: historyRef.current,
          turnCount: nextTurn,
          settings,
          liveAi,
        });

        if (!activeRef.current) return;

        historyRef.current = [
          ...historyRef.current,
          { role: 'assistant', content: reply.spokenText, timestamp: Date.now() },
        ];

        await speakLine(reply.spokenText);
        if (!activeRef.current) return;

        const minTurns = getMinTurnsBeforeEnd(settings.maxTurns);
        const childSaidBye = /(拜拜|再见|挂了|挂电话)/.test(cleaned);
        const hitLimit = settings.maxTurns > 0 && nextTurn >= settings.maxTurns;
        const allowEarlyWrap = reply.shouldEndCall && (nextTurn >= minTurns || childSaidBye);

        if (hitLimit || allowEarlyWrap) {
          setPhase('ending');
          window.setTimeout(() => {
            finishCall();
          }, 1100);
        } else {
          window.setTimeout(() => {
            if (activeRef.current) {
              void startListeningRef.current();
            }
          }, 320);
        }
      } catch (err) {
        soundEngine.stopThinkingAmbience();
        if (!activeRef.current) return;
        showToast(err instanceof Error ? err.message : '信号波动，请再说一次');
        await speakLine('总部信号刚刚闪了一下，小特工能再和我说一次吗？');
        if (activeRef.current) {
          void startListeningRef.current();
        }
      }
    },
    [agent, finishCall, liveAi, mission, settings, showToast, speakLine]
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
        // In demo mode without cloud STT, prompt kid nicely via simulated friendly response
        await handleChildUtterance('好的，我听到了！');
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
        await speakLine('刚才周围声音有点大，我没听清，小特工再说一次吧！');
        if (activeRef.current) {
          void startListeningRef.current();
        }
      }
    },
    [handleChildUtterance, liveAi, settings, showToast, speakLine]
  );

  const startListening = useCallback(async () => {
    if (!activeRef.current) return;

    // In Demo mode or when cloud STT hit billing limit, stay in listening phase with quick-reply & text controls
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
          silenceCountRef.current += 1;
          if (silenceCountRef.current >= 2) {
            void (async () => {
              await speakLine(
                `看来${settings.childName || '小特工'}已经冲去执行任务啦！那我先挂断，等你凯旋归来！`
              );
              if (activeRef.current) {
                setPhase('ending');
                window.setTimeout(finishCall, 1000);
              }
            })();
          } else {
            void (async () => {
              await speakLine(
                `喂？${settings.childName || '小特工'}，你在听吗？快大声告诉${agent.name}吧！`
              );
              if (activeRef.current) {
                window.setTimeout(() => void startListeningRef.current(), 300);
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
  }, [agent.name, finishCall, liveAi, processRecordedWav, settings, showToast, speakLine, sttFallbackMode]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  // Kick off the opening greeting the moment the call connects
  useEffect(() => {
    activeRef.current = true;
    let cancelled = false;

    const runOpening = async () => {
      try {
        // Warm up microphone permission right when the child answers (inside user gesture chain)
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
            // Fall through to live generation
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
              isOpening: true,
            });
            spokenText = res.spokenText;
          } catch {
            spokenText = buildFallbackOpening(agent, settings.childName, mission);
          }
        }

        if (cancelled || !activeRef.current) return;

        historyRef.current = [
          { role: 'assistant', content: spokenText, timestamp: Date.now() },
        ];

        await speakLine(spokenText, prebuiltBlob);
        if (cancelled || !activeRef.current) return;

        window.setTimeout(() => {
          if (!cancelled && activeRef.current) {
            void startListeningRef.current();
          }
        }, 350);
      } catch {
        if (!cancelled && activeRef.current) {
          showToast('开场语音加载失败，请重试');
        }
      }
    };

    void runOpening();

    return () => {
      cancelled = true;
      cleanupCallHardware();
    };
    // Run exactly once on call mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleManualFinishSpeaking = () => {
    if (phase !== 'listening') return;
    if (!liveAi) {
      void handleChildUtterance('好的，我现在就去！');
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
    ttsPlayer.stop();
    window.setTimeout(() => {
      if (activeRef.current) {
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

  // Discreet parent long-press exit
  const startHold = () => {
    holdStartRef.current = Date.now();
    if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    holdTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - holdStartRef.current) / 1100) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        stopHold();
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

  // Build 7 dynamic waveform bars from micLevel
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
        ? `${agent.name}正在说话...`
        : phase === 'listening'
          ? liveAi && !sttFallbackMode
            ? speechActive
              ? '听到了！继续说，说完停一下自动发送'
              : '轮到你说话啦，直接大声说就行！'
            : '点下方快捷回复或输入一句话继续聊'
          : phase === 'thinking'
            ? `${agent.name}正在听并思考...`
            : '任务已启动，即将结束通话！';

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

          <button
            type="button"
            onClick={() => setShowTextInput((v) => !v)}
            className="w-9 h-9 rounded-full bg-black/30 border border-white/15 flex items-center justify-center text-white/70 active:scale-95"
            title="切换文字输入（家长辅助/静音环境）"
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
                <span className="font-bold mr-1.5">
                  {settings.childName || '小特工'}:
                </span>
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
            {DEMO_QUICK_REPLIES.map((reply) => (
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
              我说完了 · 发送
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
            className="w-16 h-16 rounded-full bg-gradient-to-br from-rose-500 to-red-700 text-white flex items-center justify-center shadow-[0_6px_24px_rgba(239,68,68,0.5)] active:scale-90 transition border-2 border-red-300/40 shrink-0"
            aria-label="挂断通话"
          >
            <PhoneOff className="w-7 h-7" />
          </button>
        </div>
      </div>
    </div>
  );
};
