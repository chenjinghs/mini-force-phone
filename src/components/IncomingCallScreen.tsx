import React from 'react';
import { Phone, PhoneOff, Radio } from 'lucide-react';
import { AGENTS } from '../data/agents';
import { AgentId, CustomAvatarMap } from '../types';
import { AgentAvatar } from './AgentAvatar';

interface IncomingCallScreenProps {
  agentId: AgentId;
  childName: string;
  customAvatars: CustomAvatarMap;
  onAccept: () => void;
  onDecline: () => void;
}

export const IncomingCallScreen: React.FC<IncomingCallScreenProps> = ({
  agentId,
  childName,
  customAvatars,
  onAccept,
  onDecline,
}) => {
  const agent = AGENTS[agentId];

  return (
    <div
      className={`relative h-full min-h-[100dvh] w-full flex flex-col items-center justify-between bg-gradient-to-b ${agent.surfaceGradient} m03g-grid overflow-hidden safe-pt safe-pb px-6 select-none`}
    >
      {/* Dynamic hero energy aura */}
      <div
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[22rem] h-[22rem] rounded-full blur-3xl opacity-35"
        style={{ background: agent.colorHex }}
      />

      {/* Top M-03G Encrypted Header */}
      <div className="z-10 flex flex-col items-center gap-2 pt-2">
        <div
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-extrabold tracking-widest uppercase border backdrop-blur-md"
          style={{
            backgroundColor: `${agent.colorHex}26`,
            borderColor: `${agent.colorHex}80`,
            color: '#f8fafc',
          }}
        >
          <Radio className="w-3.5 h-3.5 animate-pulse" />
          M-03G 秘密通讯接入
        </div>
        <span className="text-xs font-mono text-white/60 tracking-widest">
          {agent.codeName} · 加密语音频道
        </span>
      </div>

      {/* Center Portrait with Pulsing Holographic Rings */}
      <div className="z-10 flex flex-col items-center text-center my-auto">
        <div className="relative flex items-center justify-center mb-8">
          {/* Concentric pulsing rings */}
          <div
            className="absolute w-44 h-44 rounded-full border-2 animate-ripple-1"
            style={{ borderColor: agent.colorHex }}
          />
          <div
            className="absolute w-44 h-44 rounded-full border-2 animate-ripple-2"
            style={{ borderColor: agent.colorHex }}
          />
          <div
            className="absolute w-44 h-44 rounded-full border-2 animate-ripple-3"
            style={{ borderColor: agent.colorHex }}
          />

          {/* Tactical rotating outer arc */}
          <div
            className="absolute w-52 h-52 rounded-full border border-dashed opacity-50 animate-slow-spin"
            style={{ borderColor: agent.colorHex }}
          />

          <AgentAvatar
            agentId={agentId}
            customUrl={customAvatars[agentId]}
            size="xl"
            speaking
          />
        </div>

        <div className="text-sm font-bold tracking-widest uppercase text-white/75 mb-1">
          迷你特工队 · {agent.roleTitle}
        </div>
        <h1 className="text-4xl font-black tracking-wide text-white drop-shadow-lg mb-3">
          {agent.name}
        </h1>
        <p className="text-base font-semibold text-white/90 bg-black/25 px-5 py-2 rounded-full border border-white/15 backdrop-blur-sm">
          正在呼叫 {childName || '小特工'}...
        </p>
      </div>

      {/* Bottom Big Call Action Buttons */}
      <div className="z-10 w-full max-w-xs flex items-center justify-around pb-4">
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={onDecline}
            className="w-20 h-20 rounded-full bg-gradient-to-br from-rose-500 to-red-700 text-white flex items-center justify-center shadow-[0_8px_28px_rgba(239,68,68,0.45)] active:scale-90 transition-transform border-2 border-red-300/40"
            aria-label="挂断"
          >
            <PhoneOff className="w-9 h-9" />
          </button>
          <span className="text-sm font-bold text-white/80">稍后接听</span>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={onAccept}
            className="w-24 h-24 rounded-full bg-gradient-to-br from-emerald-400 to-green-600 text-white flex items-center justify-center shadow-[0_8px_36px_rgba(34,197,94,0.6)] active:scale-90 transition-transform border-4 border-emerald-200/70 animate-answer-bounce"
            aria-label="接听电话"
          >
            <Phone className="w-11 h-11 fill-white" />
          </button>
          <span className="text-base font-black text-emerald-300 tracking-wider">
            点击接听
          </span>
        </div>
      </div>
    </div>
  );
};
