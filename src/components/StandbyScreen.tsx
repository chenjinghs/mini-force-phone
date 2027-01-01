import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  PhoneCall,
  Play,
  Radio,
  Shield,
  Sparkles,
  Star,
  Timer,
} from 'lucide-react';
import { AGENT_LIST, AGENTS } from '../data/agents';
import { synthesizeSpeech } from '../services/api';
import { soundEngine } from '../services/ringtone';
import { ttsPlayer } from '../services/ttsPlayer';
import { ActiveMission, AgentId, AppSettings, CustomAvatarMap } from '../types';
import { AgentAvatar } from './AgentAvatar';

interface StandbyScreenProps {
  mode: 'precall' | 'postcall';
  agentId: AgentId;
  mission: ActiveMission;
  childName: string;
  customAvatars: CustomAvatarMap;
  remainingSeconds?: number;
  energyStars?: number;
  settings?: AppSettings;
  liveAi?: boolean;
  onEarnStar?: () => void;
  onRequestVictoryCallback?: (teammateId: AgentId) => void;
  onRequestParentUnlock: () => void;
  onTriggerRingNow?: () => void;
}

type ChallengePhase = 'idle' | 'running' | 'completed';

function getDefaultChallengeDuration(missionId: string): number {
  if (missionId === 'calm') return 60;
  if (missionId === 'tidy') return 180;
  return 120; // Default 2 minutes (ideal for brushing teeth / getting dressed)
}

function getChallengeButtonLabel(mission: ActiveMission, durationSec: number): string {
  const mins = Math.round(durationSec / 60);
  if (mission.id === 'brush') return `开始 ${mins} 分钟刷牙打怪兽挑战`;
  if (mission.id === 'wakeup') return `开始 ${mins} 分钟闪电穿衣挑战`;
  if (mission.id === 'tidy') return `开始 ${mins} 分钟基地整理挑战`;
  if (mission.id === 'calm') return `开始 ${mins} 分钟深呼吸平静挑战`;
  return `开始 ${mins} 分钟特工任务挑战`;
}

function buildCheerLines(
  mission: ActiveMission,
  agentName: string,
  childName: string
): { start: string; mid30: string; halfway: string; sprint: string; victory: string } {
  const name = childName || '康康';
  if (mission.id === 'brush') {
    return {
      start: `刷牙挑战开始啦${name}！拿起牙刷武器，先从前面和上面的小牙齿开始刷！`,
      mid30: `干得漂亮${name}！左边的细菌怪兽已经逃跑啦，现在刷刷右边的大牙齿！`,
      halfway: `坚持住${name}！已经消灭一半细菌小怪兽啦，里面和舌头也要轻轻刷干净哦！`,
      sprint: `最后十秒超级冲刺！${name}加油，把最后一只小怪兽彻底刷跑！`,
      victory: `太棒了${name}！刷牙大成功，牙齿闪闪发光！${agentName}送你一颗超级特工能量星！`,
    };
  }
  if (mission.id === 'wakeup') {
    return {
      start: `闪电起床挑战开始！${name}伸个大懒腰，比比看穿衣服有多快！`,
      mid30: `哇，${name}速度超快！像迷你特工变身一样利落，继续加油！`,
      halfway: `已经完成一半啦${name}！整理好衣服就是今天最帅的小特工！`,
      sprint: `最后十秒冲刺啦${name}，快准备好变身出发吧！`,
      victory: `任务大成功！${name}今天起床超级勇敢，${agentName}给你点亮一颗能量星！`,
    };
  }
  if (mission.id === 'calm') {
    return {
      start: `深呼吸挑战开始！${name}跟着${agentName}，慢慢吸气，把肚子鼓起来！`,
      mid30: `做得真好${name}，慢慢呼出来，把生气小火苗吹到远远的天空去！`,
      halfway: `${name}现在越来越冷静啦，真正厉害的小特工最会保护好自己的好心情！`,
      sprint: `最后十秒，再做一次甜甜的深呼吸，露个大笑脸吧！`,
      victory: `太棒了${name}！你成功变回最酷的冷静小英雄，赢得一颗能量星！`,
    };
  }
  return {
    start: `特工行动挑战开始啦${name}！${agentName}在总部看着你的能量进度条，出发！`,
    mid30: `太厉害了${name}，你的特工能量正在蹭蹭往上涨，继续保持！`,
    halfway: `已经过一半啦${name}！再坚持一下马上就能点亮特工能量星！`,
    sprint: `最后十秒超级冲刺！${name}加油，胜利就在眼前！`,
    victory: `任务大成功！${name}真是超级棒的小特工，${agentName}为你点亮一颗特工能量星！`,
  };
}

export const StandbyScreen: React.FC<StandbyScreenProps> = ({
  mode,
  agentId,
  mission,
  childName,
  customAvatars,
  remainingSeconds = 0,
  energyStars = 0,
  settings,
  liveAi = false,
  onEarnStar,
  onRequestVictoryCallback,
  onRequestParentUnlock,
  onTriggerRingNow,
}) => {
  const agent = AGENTS[agentId];
  const safeName = childName || '康康';

  // Hidden long-press parent unlock
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  // Post-call companion task challenge state
  const [durationSec, setDurationSec] = useState(() => getDefaultChallengeDuration(mission.id));
  const [timeLeft, setTimeLeft] = useState(() => getDefaultChallengeDuration(mission.id));
  const [challengePhase, setChallengePhase] = useState<ChallengePhase>('idle');
  const [cheerCaption, setCheerCaption] = useState('');
  const cheerSpokenRef = useRef<Set<string>>(new Set());
  const starAwardedRef = useRef(false);
  const mountedRef = useRef(true);

  // Pick a friendly teammate for the post-completion victory medal callback
  const victoryTeammate = useMemo(() => {
    const others = AGENT_LIST.filter((a) => a.id !== agentId);
    const idx = energyStars % others.length;
    return others[idx] || others[0];
  }, [agentId, energyStars]);

  const cheerLines = useMemo(
    () => buildCheerLines(mission, agent.name, safeName),
    [agent.name, mission, safeName]
  );

  const speakCheer = useCallback(
    async (text: string) => {
      if (!mountedRef.current) return;
      setCheerCaption(text);
      if (liveAi && settings) {
        try {
          const blob = await synthesizeSpeech(text, agent, settings);
          if (!mountedRef.current) return;
          await ttsPlayer.playBlob(blob, agent);
          return;
        } catch {
          // Fall back cleanly to browser voice
        }
      }
      if (!mountedRef.current) return;
      await ttsPlayer.speakWithBrowser(text, agent);
    },
    [agent, liveAi, settings]
  );

  const completeChallenge = useCallback(() => {
    setChallengePhase('completed');
    setTimeLeft(0);
    soundEngine.playVictoryFanfare();
    if (!starAwardedRef.current) {
      starAwardedRef.current = true;
      onEarnStar?.();
    }
    void speakCheer(cheerLines.victory);
  }, [cheerLines.victory, onEarnStar, speakCheer]);

  const startChallenge = () => {
    soundEngine.unlock();
    ttsPlayer.unlock();
    soundEngine.playAgentIntroFx(agentId);
    cheerSpokenRef.current = new Set();
    starAwardedRef.current = false;
    setTimeLeft(durationSec);
    setChallengePhase('running');
    void speakCheer(cheerLines.start);
  };

  // Challenge countdown interval + scheduled voice cheers
  useEffect(() => {
    if (challengePhase !== 'running') return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        const next = prev - 1;
        if (next <= 0) {
          window.clearInterval(id);
          window.setTimeout(() => {
            if (mountedRef.current) completeChallenge();
          }, 50);
          return 0;
        }

        const elapsed = durationSec - next;
        const halfway = Math.floor(durationSec / 2);

        if (next === 10 && !cheerSpokenRef.current.has('sprint')) {
          cheerSpokenRef.current.add('sprint');
          void speakCheer(cheerLines.sprint);
        } else if (elapsed === halfway && durationSec >= 60 && !cheerSpokenRef.current.has('halfway')) {
          cheerSpokenRef.current.add('halfway');
          void speakCheer(cheerLines.halfway);
        } else if (elapsed === 30 && durationSec >= 90 && !cheerSpokenRef.current.has('mid30')) {
          cheerSpokenRef.current.add('mid30');
          void speakCheer(cheerLines.mid30);
        }

        return next;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [challengePhase, cheerLines, completeChallenge, durationSec, speakCheer]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      ttsPlayer.stop();
      if (holdTimerRef.current) {
        window.clearInterval(holdTimerRef.current);
        holdTimerRef.current = null;
      }
    };
  }, []);

  const startHold = () => {
    holdStartRef.current = Date.now();
    if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    holdTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - holdStartRef.current;
      const pct = Math.min(100, (elapsed / 1100) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        stopHold();
        ttsPlayer.stop();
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

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const progressRatio = durationSec > 0 ? (durationSec - timeLeft) / durationSec : 1;
  const ringCircumference = 2 * Math.PI * 66;

  return (
    <div className="relative h-full min-h-[100dvh] w-full flex flex-col items-center justify-between bg-[#050914] m03g-grid overflow-hidden safe-pt safe-pb px-6 select-none">
      {/* Subtle ambient glow */}
      <div
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 rounded-full blur-3xl opacity-25"
        style={{ background: agent.colorHex }}
      />

      {/* Top discreet bar with Energy Star badge + hidden long-press parent unlock */}
      <div className="w-full flex items-center justify-between z-10">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-mono tracking-wider text-sky-400/80">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            M-03G
          </div>
          {mode === 'postcall' && (
            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-black">
              <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
              <span>{energyStars}</span>
            </div>
          )}
        </div>

        <button
          type="button"
          onPointerDown={startHold}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          className="relative flex items-center justify-center w-11 h-11 rounded-full bg-slate-900/70 border border-slate-800 text-slate-500 active:text-sky-300"
          title="家长长按返回控制台"
          aria-label="家长长按返回控制台"
        >
          <Shield className="w-4 h-4" />
          {holdProgress > 0 && (
            <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 44 44">
              <circle
                cx="22"
                cy="22"
                r="19"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="3"
                strokeDasharray={119.4}
                strokeDashoffset={119.4 * (1 - holdProgress / 100)}
              />
            </svg>
          )}
        </button>
      </div>

      {/* Center Content */}
      {mode === 'precall' ? (
        <div className="flex flex-col items-center text-center z-10">
          <div className="relative w-44 h-44 flex items-center justify-center mb-8">
            <div className="absolute inset-0 rounded-full border border-sky-500/20 animate-slow-spin" />
            <div className="absolute inset-4 rounded-full border border-dashed border-sky-400/30 animate-slow-spin-reverse" />
            <div className="w-24 h-24 rounded-full bg-slate-900/90 border border-sky-500/40 flex items-center justify-center shadow-[0_0_40px_rgba(14,165,233,0.2)]">
              <Radio className="w-10 h-10 text-sky-400 animate-pulse" />
            </div>
          </div>

          <h2 className="text-xl font-black tracking-wider text-sky-100 mb-2">
            M-03G 信号监测中
          </h2>
          <p className="text-sm text-slate-400 max-w-xs leading-relaxed">
            特工总部加密频道已连接，请保持手机屏幕亮起等待信号接入...
          </p>

          <button
            type="button"
            onClick={onTriggerRingNow}
            className="mt-8 px-4 py-1.5 rounded-full bg-slate-900/60 border border-slate-800/90 text-[11px] font-mono text-slate-500 active:text-sky-300"
          >
            SIGNAL SYNC · {remainingSeconds}s
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center z-10 w-full max-w-sm my-auto py-3">
          {challengePhase === 'running' ? (
            <>
              {/* Glowing Circular Mission Timer */}
              <div className="relative w-44 h-44 flex items-center justify-center mb-5">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 148 148">
                  <circle
                    cx="74"
                    cy="74"
                    r="66"
                    fill="none"
                    stroke="rgba(148,163,184,0.2)"
                    strokeWidth="9"
                  />
                  <circle
                    cx="74"
                    cy="74"
                    r="66"
                    fill="none"
                    stroke={agent.colorHex}
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringCircumference * (1 - progressRatio)}
                    className="transition-all duration-700"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <AgentAvatar
                    agentId={agentId}
                    customUrl={customAvatars[agentId]}
                    size="sm"
                    speaking
                    className="mb-1.5"
                  />
                  <div className="text-3xl font-black font-mono tracking-wider text-white">
                    {formatCountdown(timeLeft)}
                  </div>
                </div>
              </div>

              <div className="text-xs font-bold text-amber-300 mb-2 flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5" />
                正在挑战：「{mission.title}」
              </div>

              {cheerCaption && (
                <div className="w-full rounded-2xl bg-slate-900/85 border border-slate-700/80 px-4 py-3 text-xs text-slate-100 leading-relaxed mb-5">
                  <span className="font-black mr-1" style={{ color: agent.colorHex }}>
                    {agent.name}加油：
                  </span>
                  {cheerCaption}
                </div>
              )}

              <button
                type="button"
                onClick={completeChallenge}
                className="w-full h-14 rounded-full bg-gradient-to-r from-emerald-400 to-green-600 text-slate-950 font-black text-base shadow-[0_8px_28px_rgba(34,197,94,0.45)] flex items-center justify-center gap-2 active:scale-95 transition"
              >
                <CheckCircle2 className="w-5 h-5" />
                我提前完成任务啦！
              </button>
            </>
          ) : challengePhase === 'completed' ? (
            <>
              {/* Victory Star Celebration */}
              <div className="relative mb-5 animate-float-bob">
                <div className="w-32 h-32 rounded-full bg-gradient-to-br from-amber-300 via-yellow-400 to-orange-500 flex items-center justify-center shadow-[0_0_50px_rgba(251,191,36,0.65)] border-4 border-amber-100">
                  <Star className="w-16 h-16 fill-white text-white drop-shadow" />
                </div>
                <div className="absolute -bottom-2 -right-2 px-3 py-1 rounded-full bg-emerald-500 text-slate-950 font-black text-xs shadow-lg">
                  +1 ⭐
                </div>
              </div>

              <h1 className="text-2xl font-black text-amber-300 mb-1.5">
                🎉 任务大成功！
              </h1>
              <p className="text-sm text-slate-200 mb-2">
                {safeName}完成了「<span className="font-bold text-white">{mission.title}</span>」，已收集{' '}
                <span className="font-black text-amber-300">{energyStars}</span> 颗特工能量星！
              </p>

              {cheerCaption && (
                <div className="w-full rounded-2xl bg-slate-900/80 border border-amber-400/30 px-4 py-3 text-xs text-amber-100 leading-relaxed mb-5">
                  {cheerCaption}
                </div>
              )}

              {/* In-story Teammate Victory Inspection Callback! */}
              {onRequestVictoryCallback && victoryTeammate && (
                <button
                  type="button"
                  onClick={() => {
                    ttsPlayer.stop();
                    onRequestVictoryCallback(victoryTeammate.id);
                  }}
                  className="w-full h-14 rounded-full text-white font-black text-sm shadow-xl flex items-center justify-center gap-2.5 active:scale-95 transition border border-white/25"
                  style={{
                    background: `linear-gradient(135deg, ${victoryTeammate.colorHex}, #2563eb)`,
                  }}
                >
                  <PhoneCall className="w-4 h-4" />
                  召唤 {victoryTeammate.name} 来电验收发勋章！
                </button>
              )}
            </>
          ) : (
            <>
              {/* Idle Post-Call Task Card with Companion Challenge CTA */}
              <div className="relative mb-5 animate-float-bob">
                <AgentAvatar
                  agentId={agentId}
                  customUrl={customAvatars[agentId]}
                  size="lg"
                />
                <div
                  className="absolute -bottom-2 -right-2 w-10 h-10 rounded-full flex items-center justify-center border-2 border-slate-950 shadow-lg"
                  style={{ background: agent.colorHex }}
                >
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
              </div>

              <div
                className="px-3.5 py-1 rounded-full text-xs font-bold tracking-wider mb-3 border"
                style={{
                  backgroundColor: `${agent.colorHex}22`,
                  borderColor: `${agent.colorHex}66`,
                  color: '#f8fafc',
                }}
              >
                ⚡ M-03G 特别任务进行中
              </div>

              <h1 className="text-2xl font-black text-white mb-1.5">
                加油，{safeName}！
              </h1>
              <p className="text-sm text-slate-200 font-medium mb-5">
                {agent.name}正在总部等你完成：
                <span className="font-bold text-amber-300">「{mission.title}」</span>
              </p>

              {/* Companion Task Challenge Starter */}
              <div className="w-full rounded-3xl bg-slate-900/85 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span className="font-bold flex items-center gap-1.5">
                    <Timer className="w-3.5 h-3.5 text-amber-400" />
                    特工伴随计时（每30秒加油）
                  </span>
                  <div className="flex gap-1">
                    {[60, 120, 180].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setDurationSec(sec)}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                          durationSec === sec
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {sec / 60}分
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={startChallenge}
                  className="w-full h-13 rounded-2xl text-white font-black text-sm shadow-lg flex items-center justify-center gap-2 active:scale-95 transition"
                  style={{
                    background: `linear-gradient(90deg, ${agent.colorHex}, #f59e0b)`,
                  }}
                >
                  <Play className="w-4 h-4 fill-white" />
                  {getChallengeButtonLabel(mission, durationSec)}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Discreet footer hint */}
      <div className="z-10 text-[11px] text-slate-600 font-mono tracking-wider">
        长按右上角盾牌 1 秒进入家长控制台
      </div>
    </div>
  );
};
