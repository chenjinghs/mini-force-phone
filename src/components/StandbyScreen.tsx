import React, { useEffect, useRef, useState } from 'react';
import { Shield, Sparkles, Radio } from 'lucide-react';
import { AGENTS } from '../data/agents';
import { ActiveMission, AgentId, CustomAvatarMap } from '../types';
import { AgentAvatar } from './AgentAvatar';

interface StandbyScreenProps {
  mode: 'precall' | 'postcall';
  agentId: AgentId;
  mission: ActiveMission;
  childName: string;
  customAvatars: CustomAvatarMap;
  remainingSeconds?: number;
  onRequestParentUnlock: () => void;
  onTriggerRingNow?: () => void;
}

/**
 * Dual-purpose anti-spoiler M-03G communicator standby screen:
 * - 'precall': stealth radar screen while waiting for delayed incoming call
 * - 'postcall': heroic mission-active screen after call hangs up (child can't see parent console)
 */
export const StandbyScreen: React.FC<StandbyScreenProps> = ({
  mode,
  agentId,
  mission,
  childName,
  customAvatars,
  remainingSeconds = 0,
  onRequestParentUnlock,
  onTriggerRingNow,
}) => {
  const agent = AGENTS[agentId];
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  const startHold = () => {
    holdStartRef.current = Date.now();
    if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    holdTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - holdStartRef.current;
      const pct = Math.min(100, (elapsed / 1100) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        stopHold();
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

  useEffect(() => () => stopHold(), []);

  return (
    <div className="relative h-full min-h-[100dvh] w-full flex flex-col items-center justify-between bg-[#050914] m03g-grid overflow-hidden safe-pt safe-pb px-6 select-none">
      {/* Subtle ambient glow */}
      <div
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 rounded-full blur-3xl opacity-25"
        style={{ background: agent.colorHex }}
      />

      {/* Top discreet bar with hidden long-press parent unlock */}
      <div className="w-full flex items-center justify-between z-10">
        <div className="flex items-center gap-2 text-xs font-mono tracking-widest text-sky-400/70">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          M-03G SECURE COMM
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

          {/* Subtle parent-only countdown indicator */}
          <button
            type="button"
            onClick={onTriggerRingNow}
            className="mt-8 px-4 py-1.5 rounded-full bg-slate-900/60 border border-slate-800/90 text-[11px] font-mono text-slate-500 active:text-sky-300"
          >
            SIGNAL SYNC · {remainingSeconds}s
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center z-10 max-w-sm">
          <div className="relative mb-6 animate-float-bob">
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

          <h1 className="text-2xl font-black text-white mb-2">
            加油，{childName || '小特工'}！
          </h1>
          <p className="text-base text-slate-200 font-medium mb-6">
            {agent.name}正在总部等你完成：
            <span className="font-bold text-amber-300">「{mission.title}」</span>
          </p>

          <div className="w-full rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
              <span>特工战甲充能中</span>
              <span className="text-emerald-400 font-mono">READY</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-1000 animate-pulse"
                style={{
                  width: '100%',
                  background: `linear-gradient(90deg, ${agent.colorHex}, #fde047)`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Discreet footer hint */}
      <div className="z-10 text-[11px] text-slate-600 font-mono tracking-wider">
        长按右上角盾牌 1 秒进入家长控制台
      </div>
    </div>
  );
};
