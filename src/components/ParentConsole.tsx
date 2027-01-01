import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  HeartHandshake,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  PhoneCall,
  Radio,
  Settings,
  Sparkles,
  Star,
  User,
  X,
} from 'lucide-react';
import { AGENT_LIST } from '../data/agents';
import { MISSION_PRESETS } from '../data/missions';
import { CHILD_TRAIT_OPTIONS } from '../data/traits';
import {
  AgentId,
  AppSettings,
  CustomAvatarMap,
  ServerHealth,
} from '../types';
import { AgentAvatar } from './AgentAvatar';

interface ParentConsoleProps {
  selectedAgent: AgentId;
  selectedPresetId: string;
  customMissionText: string;
  settings: AppSettings;
  liveAi: boolean;
  health: ServerHealth;
  customAvatars: CustomAvatarMap;
  onSelectAgent: (id: AgentId) => void;
  onSelectPreset: (id: string) => void;
  onChangeCustomMission: (text: string) => void;
  onChangeSettings: (next: AppSettings) => void;
  onOpenSettings: () => void;
  onLaunchCall: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  energyStars: number;
}

const DELAY_OPTIONS = [
  { value: 0, label: '立即' },
  { value: 5, label: '5秒' },
  { value: 10, label: '10秒' },
  { value: 15, label: '15秒' },
  { value: 30, label: '30秒' },
];

const TURN_OPTIONS = [
  { value: 4, label: '4轮' },
  { value: 6, label: '6轮' },
  { value: 8, label: '8轮' },
  { value: 0, label: '不限' },
];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const ParentConsole: React.FC<ParentConsoleProps> = ({
  selectedAgent,
  selectedPresetId,
  customMissionText,
  settings,
  liveAi,
  health,
  customAvatars,
  onSelectAgent,
  onSelectPreset,
  onChangeCustomMission,
  onChangeSettings,
  onOpenSettings,
  onLaunchCall,
  isFullscreen,
  onToggleFullscreen,
  energyStars,
}) => {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPersonality, setShowPersonality] = useState(false);

  const toggleTrait = (traitId: string) => {
    const exists = settings.childTraits.includes(traitId);
    const nextTraits = exists
      ? settings.childTraits.filter((id) => id !== traitId)
      : [...settings.childTraits, traitId];
    onChangeSettings({ ...settings, childTraits: nextTraits });
  };

  const selectedTraitLabels = CHILD_TRAIT_OPTIONS.filter((t) =>
    settings.childTraits.includes(t.id)
  );

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };
  const isCustomActive = customMissionText.trim().length > 0;
  const serverReady =
    (settings.provider === 'zhipu' && health.configured.zhipu) ||
    (settings.provider === 'siliconflow' && health.configured.siliconflow) ||
    (settings.provider === 'custom' && health.configured.custom);

  const statusBadge = liveAi
    ? serverReady && !settings.apiKey.trim()
      ? { text: '云端 AI 语音已就绪', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' }
      : { text: 'AI 语音已连接', cls: 'bg-sky-500/20 text-sky-300 border-sky-400/40' }
    : { text: '免Key体验模式 · 点此配密钥', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/40' };

  return (
    <div className="min-h-[100dvh] w-full bg-[#070d1f] m03g-grid text-white flex flex-col safe-pt safe-pb">
      <div className="w-full max-w-md mx-auto flex-1 flex flex-col px-4 pb-6 gap-5">
        {/* Top HQ Bar */}
        <header className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-400 to-blue-700 flex items-center justify-center shadow-[0_0_20px_rgba(56,189,248,0.4)] border border-sky-300/40">
              <Radio className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-black tracking-wide leading-tight">
                M-03G 家长指挥台
              </h1>
              <button
                type="button"
                onClick={onOpenSettings}
                className={`mt-0.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold border ${statusBadge.cls}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                {statusBadge.text}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {installPrompt && (
              <button
                type="button"
                onClick={() => void handleInstallPwa()}
                className="h-10 px-3 rounded-2xl bg-sky-500/20 border border-sky-400/50 text-sky-200 text-xs font-bold flex items-center gap-1.5 active:scale-95"
              >
                <Download className="w-4 h-4" />
                安装
              </button>
            )}
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="w-10 h-10 rounded-2xl bg-slate-900 border border-slate-700/80 flex items-center justify-center text-slate-200 active:scale-95"
              title={isFullscreen ? '退出全屏' : '进入全屏'}
              aria-label={isFullscreen ? '退出全屏' : '进入全屏'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4 text-sky-400" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-10 h-10 rounded-2xl bg-slate-900 border border-slate-700/80 flex items-center justify-center text-slate-200 active:scale-95"
              aria-label="打开设置"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Child Nickname & Expandable Personality Profile */}
        <div className="rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden">
          <div className="flex items-center gap-3 px-3.5 py-2.5">
            <User className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="text-xs font-bold text-slate-400 shrink-0">孩子昵称</span>
            <input
              type="text"
              value={settings.childName}
              onChange={(e) => onChangeSettings({ ...settings, childName: e.target.value })}
              placeholder="例如：康康"
              maxLength={12}
              className="flex-1 bg-transparent text-sm font-bold text-white focus:outline-none placeholder:text-slate-600"
            />
            <span className="text-[11px] text-slate-500 shrink-0">{settings.childAge}</span>
            {energyStars > 0 && (
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[11px] font-black text-amber-300 shrink-0">
                <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                {energyStars}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowPersonality((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2 border-t border-slate-800/90 bg-slate-950/40 text-left active:bg-slate-800/40 transition"
          >
            <div className="flex items-center gap-2 min-w-0">
              <HeartHandshake className="w-3.5 h-3.5 text-pink-400 shrink-0" />
              <span className="text-xs font-bold text-slate-300 shrink-0">性格档案</span>
              <div className="flex items-center gap-1 overflow-hidden">
                {selectedTraitLabels.length > 0 ? (
                  selectedTraitLabels.slice(0, 3).map((t) => (
                    <span
                      key={t.id}
                      className="px-2 py-0.5 rounded-full bg-pink-500/15 border border-pink-400/30 text-[10px] font-bold text-pink-200 whitespace-nowrap"
                    >
                      {t.emoji} {t.label}
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-slate-500 truncate">
                    点此描述性格，让特工更懂{settings.childName || '孩子'}
                  </span>
                )}
                {selectedTraitLabels.length > 3 && (
                  <span className="text-[10px] text-pink-300 font-bold">
                    +{selectedTraitLabels.length - 3}
                  </span>
                )}
              </div>
            </div>
            {showPersonality ? (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </button>

          {showPersonality && (
            <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-800/80 bg-slate-950/60 space-y-3">
              <div className="text-[11px] text-slate-400">
                勾选符合{settings.childName || '孩子'}的性格特点（可多选），4 位特工会自动按这套方式和他聊天：
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CHILD_TRAIT_OPTIONS.map((trait) => {
                  const active = settings.childTraits.includes(trait.id);
                  return (
                    <button
                      key={trait.id}
                      type="button"
                      onClick={() => toggleTrait(trait.id)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition active:scale-95 ${
                        active
                          ? 'bg-pink-500/25 border-pink-400 text-pink-100 shadow-[0_0_12px_rgba(236,72,153,0.2)]'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      {trait.emoji} {trait.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">
                  家长补充描述（喜好、雷区、最管用的沟通方式）
                </label>
                <textarea
                  rows={2}
                  value={settings.childPersonalityNote}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, childPersonalityNote: e.target.value })
                  }
                  placeholder={`例如：超级喜欢恐龙和工程车，平时有点倔但请他当小帮手特别管用，不要用命令语气催他...`}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white placeholder:text-slate-500 resize-none focus:outline-none focus:border-pink-400 leading-relaxed"
                />
              </div>
            </div>
          )}
        </div>

        {/* Step 1: Choose M-03G Core Squad Member */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              1. 选择来电特工（M-03G 核心小队）
            </h2>
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-[11px] font-bold text-sky-400"
            >
              换官图/音色 →
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {AGENT_LIST.map((agent) => {
              const selected = selectedAgent === agent.id;
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => onSelectAgent(agent.id)}
                  className={`relative rounded-3xl p-3.5 text-left transition-all active:scale-[0.97] border ${
                    selected
                      ? 'bg-slate-900/95'
                      : 'bg-slate-900/55 border-slate-800/90 opacity-85'
                  }`}
                  style={
                    selected
                      ? {
                          borderColor: agent.colorHex,
                          boxShadow: `0 0 24px ${agent.glowRgba}`,
                        }
                      : undefined
                  }
                >
                  {selected && (
                    <div
                      className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full flex items-center justify-center text-white shadow"
                      style={{ backgroundColor: agent.colorHex }}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>
                  )}

                  <div className="flex items-center gap-3">
                    <AgentAvatar
                      agentId={agent.id}
                      customUrl={customAvatars[agent.id]}
                      size="sm"
                      speaking={selected}
                    />
                    <div className="min-w-0">
                      <div className="font-black text-base text-white truncate">
                        {agent.name}
                      </div>
                      <div
                        className="text-[11px] font-bold truncate"
                        style={{ color: agent.colorHex }}
                      >
                        {agent.roleTitle}
                      </div>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400 line-clamp-1">
                    {agent.animalMotif}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Step 2: Mission Presets + Custom One-liner */}
        <section className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
            2. 选择任务或输入临时指令
          </h2>

          {/* Custom One-line Task (Highlighted per user preference!) */}
          <div
            className={`rounded-2xl p-3 border transition ${
              isCustomActive
                ? 'bg-sky-950/50 border-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.18)]'
                : 'bg-slate-900/75 border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
                <MessageSquarePlus className="w-3.5 h-3.5" />
                自定义一句话临时任务
              </div>
              {isCustomActive && (
                <button
                  type="button"
                  onClick={() => onChangeCustomMission('')}
                  className="text-[11px] text-slate-400 flex items-center gap-0.5"
                >
                  <X className="w-3 h-3" /> 清空
                </button>
              )}
            </div>
            <textarea
              rows={2}
              value={customMissionText}
              onChange={(e) => onChangeCustomMission(e.target.value)}
              placeholder="例如：今天在幼儿园表现真棒表扬一下他 / 快去喝半杯温水 / 自己把鞋子穿好出门..."
              className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 resize-none focus:outline-none leading-relaxed"
            />
          </div>

          {/* Quick Daily Presets */}
          <div className="grid grid-cols-3 gap-2">
            {MISSION_PRESETS.map((preset) => {
              const active = !isCustomActive && selectedPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onChangeCustomMission('');
                    onSelectPreset(preset.id);
                  }}
                  className={`rounded-2xl py-2.5 px-2 text-center border transition active:scale-95 ${
                    active
                      ? 'bg-sky-500/20 border-sky-400 text-white shadow'
                      : 'bg-slate-900/60 border-slate-800/90 text-slate-300'
                  }`}
                >
                  <div className="text-lg leading-none mb-1">{preset.emoji}</div>
                  <div className="text-xs font-bold">{preset.label}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Step 3: Delay Timer & Conversation Length */}
        <section className="rounded-3xl bg-slate-900/75 border border-slate-800 p-4 space-y-3.5">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-sky-400" />
                延迟来电（方便把手机放床头或递给孩子）
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {DELAY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, delaySeconds: opt.value })}
                  className={`h-9 rounded-xl text-xs font-bold transition ${
                    settings.delaySeconds === opt.value
                      ? 'bg-sky-500 text-white shadow'
                      : 'bg-slate-800/90 text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-800/80">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                对话轮数（到达后由总部急事温柔引导告别，不突然挂断）
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {TURN_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, maxTurns: opt.value })}
                  className={`h-9 rounded-xl text-xs font-bold transition ${
                    settings.maxTurns === opt.value
                      ? 'bg-amber-500 text-slate-950 shadow'
                      : 'bg-slate-800/90 text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Big Launch Button */}
        <div className="pt-1 mt-auto">
          <button
            type="button"
            onClick={onLaunchCall}
            className="w-full h-15 rounded-full bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white font-black text-lg tracking-wide shadow-[0_10px_34px_rgba(37,99,235,0.55)] flex items-center justify-center gap-2.5 active:scale-[0.98] transition border border-sky-200/40"
          >
            <PhoneCall className="w-5 h-5" />
            {settings.delaySeconds > 0
              ? `${settings.delaySeconds} 秒后发起 M-03G 来电`
              : '立即发起 M-03G 来电'}
          </button>
          <p className="text-center text-[11px] text-slate-500 mt-2">
            挂断后自动停留在特工待机屏防穿帮 · 长按右上角盾牌可算术解锁返回
          </p>
        </div>
      </div>
    </div>
  );
};
