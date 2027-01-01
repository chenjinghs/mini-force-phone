import React, { useState } from 'react';
import {
  BookHeart,
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { AGENT_LIST, ZHIPU_VOICES } from '../data/agents';
import { synthesizeSpeech } from '../services/api';
import { createEmptyMemory, formatMemoryTime } from '../services/memory';
import { compressAvatarFile, getDefaultVoicesForProvider } from '../services/storage';
import { ttsPlayer } from '../services/ttsPlayer';
import {
  AgentId,
  AgentMemoryMap,
  AppSettings,
  CustomAvatarMap,
  ProviderId,
  ServerHealth,
} from '../types';
import { AgentAvatar } from './AgentAvatar';

interface SettingsModalProps {
  settings: AppSettings;
  health: ServerHealth;
  customAvatars: CustomAvatarMap;
  agentMemories: AgentMemoryMap;
  onChangeSettings: (next: AppSettings) => void;
  onChangeAvatars: (next: CustomAvatarMap) => void;
  onChangeMemories: (next: AgentMemoryMap) => void;
  onClose: () => void;
}

const PROVIDERS: Array<{
  id: ProviderId;
  name: string;
  badge: string;
  desc: string;
  defaultModels: { chat: string; stt: string; tts: string };
}> = [
  {
    id: 'zhipu',
    name: '智谱 BigModel 一站式',
    badge: '推荐',
    desc: '一个通用 Key 搞定 glm-4-flash 对话 + glm-asr-2512 识别 + glm-tts 四角色音色（支持复刻）',
    defaultModels: {
      chat: 'glm-4-flash',
      stt: 'glm-asr-2512',
      tts: 'glm-tts',
    },
  },
  {
    id: 'siliconflow',
    name: '硅基流动 SiliconFlow',
    badge: '高性价比',
    desc: 'Qwen2.5 对话 + SenseVoiceSmall 识别 + CosyVoice2-0.5B 多角色音色',
    defaultModels: {
      chat: 'Qwen/Qwen2.5-7B-Instruct',
      stt: 'FunAudioLLM/SenseVoiceSmall',
      tts: 'FunAudioLLM/CosyVoice2-0.5B',
    },
  },
  {
    id: 'custom',
    name: '自定义 OpenAI 兼容接口',
    badge: '进阶',
    desc: '支持标准 OpenAI 协议的对话、语音识别与语音合成接口',
    defaultModels: {
      chat: 'glm-4-flash',
      stt: 'whisper-1',
      tts: 'tts-1',
    },
  },
  {
    id: 'demo',
    name: '免 Key 体验模式',
    badge: '免费试跑',
    desc: '无需 API Key，使用内置对话脚本 + 手机本地语音播报，随时体验完整来电流程',
    defaultModels: {
      chat: '',
      stt: '',
      tts: '',
    },
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  health,
  customAvatars,
  agentMemories,
  onChangeSettings,
  onChangeAvatars,
  onChangeMemories,
  onClose,
}) => {
  const [tab, setTab] = useState<'api' | 'agents' | 'memory'>('api');
  const [showKey, setShowKey] = useState(false);
  const [testingAgent, setTestingAgent] = useState<AgentId | null>(null);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [newFactByAgent, setNewFactByAgent] = useState<Record<AgentId, string>>({
    volt: '',
    sammy: '',
    lucy: '',
    max: '',
  });

  const handleAddFact = (agentId: AgentId) => {
    const fact = newFactByAgent[agentId].trim();
    if (!fact) return;
    const current = agentMemories[agentId];
    const nextFacts = [...current.facts.filter((f) => f !== fact), fact].slice(-12);
    onChangeMemories({
      ...agentMemories,
      [agentId]: { ...current, facts: nextFacts },
    });
    setNewFactByAgent((prev) => ({ ...prev, [agentId]: '' }));
    setTestMsg('已写入队员记忆本，下次通话队员就会“记得”这件事！');
  };

  const handleRemoveFact = (agentId: AgentId, idx: number) => {
    const current = agentMemories[agentId];
    onChangeMemories({
      ...agentMemories,
      [agentId]: {
        ...current,
        facts: current.facts.filter((_, i) => i !== idx),
      },
    });
  };

  const handleClearMemory = (agentId: AgentId) => {
    onChangeMemories({
      ...agentMemories,
      [agentId]: createEmptyMemory(),
    });
    setTestMsg('已清空该队员的聊天记忆。');
  };

  const serverHasKey =
    (settings.provider === 'zhipu' && health.configured.zhipu) ||
    (settings.provider === 'siliconflow' && health.configured.siliconflow) ||
    (settings.provider === 'custom' && health.configured.custom);

  const selectProvider = (provider: ProviderId) => {
    const preset = PROVIDERS.find((p) => p.id === provider)!;
    onChangeSettings({
      ...settings,
      provider,
      chatModel: preset.defaultModels.chat || settings.chatModel,
      sttModel: preset.defaultModels.stt || settings.sttModel,
      ttsModel: preset.defaultModels.tts || settings.ttsModel,
      agentVoices: getDefaultVoicesForProvider(provider),
    });
  };

  const handleAvatarUpload = async (agentId: AgentId, file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await compressAvatarFile(file);
      onChangeAvatars({ ...customAvatars, [agentId]: dataUrl });
      setTestMsg('头像已更新并保存到本机！');
    } catch (err) {
      setTestMsg(err instanceof Error ? err.message : '上传图片失败');
    }
  };

  const handleTestVoice = async (agentId: AgentId) => {
    const agent = AGENT_LIST.find((a) => a.id === agentId)!;
    setTestingAgent(agentId);
    setTestMsg(null);
    ttsPlayer.unlock();

    const sample = `喂，${settings.childName || '小特工'}！我是${agent.name}，${agent.catchphrases[0]}`;
    try {
      if (settings.provider === 'demo' || (!settings.apiKey.trim() && !serverHasKey)) {
        await ttsPlayer.speakWithBrowser(sample, agent);
        setTestMsg('已使用手机本地语音试听（配置 API Key 后可体验拟真角色配音）');
      } else {
        const blob = await synthesizeSpeech(sample, agent, settings);
        await ttsPlayer.playBlob(blob, agent);
        setTestMsg(`${agent.name} 云端角色配音试听成功！`);
      }
    } catch (err) {
      setTestMsg(err instanceof Error ? err.message : '试听失败，请检查 API Key 和余额');
    } finally {
      setTestingAgent(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 backdrop-blur-xl safe-pt safe-pb">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800">
        <div>
          <h2 className="text-lg font-black text-white">家长高级设置</h2>
          <p className="text-xs text-slate-400">配置 AI 语音接口、队员音色与官方头像</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-slate-800 text-slate-200 flex items-center justify-center active:scale-95"
          aria-label="关闭设置"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="px-5 pt-3">
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-900 border border-slate-800">
          <button
            type="button"
            onClick={() => setTab('api')}
            className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              tab === 'api' ? 'bg-sky-500 text-white shadow' : 'text-slate-400'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            接口设置
          </button>
          <button
            type="button"
            onClick={() => setTab('agents')}
            className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              tab === 'agents' ? 'bg-sky-500 text-white shadow' : 'text-slate-400'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            头像音色
          </button>
          <button
            type="button"
            onClick={() => setTab('memory')}
            className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              tab === 'memory' ? 'bg-sky-500 text-white shadow' : 'text-slate-400'
            }`}
          >
            <BookHeart className="w-3.5 h-3.5" />
            队员记忆本
          </button>
        </div>
      </div>

      {testMsg && (
        <div className="mx-5 mt-3 px-4 py-2 rounded-xl bg-sky-950/90 border border-sky-500/40 text-xs text-sky-200">
          {testMsg}
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {tab === 'api' ? (
          <>
            {/* Provider Selection */}
            <div className="space-y-2.5">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                1. 选择 AI 与语音服务商
              </label>
              <div className="space-y-2">
                {PROVIDERS.map((p) => {
                  const active = settings.provider === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selectProvider(p.id)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition ${
                        active
                          ? 'bg-sky-950/60 border-sky-400 shadow-[0_0_18px_rgba(56,189,248,0.18)]'
                          : 'bg-slate-900/70 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-sm text-white">{p.name}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            active
                              ? 'bg-sky-400 text-slate-950'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {p.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed break-words">{p.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {settings.provider !== 'demo' && (
              <>
                {/* API Key Input */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      2. API Key（仅存于本机浏览器）
                    </label>
                    {serverHasKey && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        云端已配置，可留空
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={settings.apiKey}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, apiKey: e.target.value })
                      }
                      placeholder={
                        serverHasKey
                          ? '已使用服务端环境变量（填写此处可临时覆盖）'
                          : '粘贴你的开放平台标准通用 API Key'
                      }
                      className="w-full h-12 rounded-2xl bg-slate-900 border border-slate-700 pl-4 pr-12 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 p-1"
                    >
                      {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {settings.provider === 'zhipu' && (
                    <p className="text-[11px] text-amber-300/90 leading-relaxed">
                      提示：请使用智谱开放平台（open.bigmodel.cn）的<strong>标准通用 API Key</strong>（非 Coding Plan 专用端点），即可同时调用对话、语音识别与角色配音。
                    </p>
                  )}
                </div>

                {settings.provider === 'custom' && (
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      自定义 Base URL
                    </label>
                    <input
                      type="url"
                      value={settings.customBaseUrl}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, customBaseUrl: e.target.value })
                      }
                      placeholder="https://api.example.com/v1"
                      className="w-full h-11 rounded-2xl bg-slate-900 border border-slate-700 px-4 text-sm text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>
                )}

                {/* Model Overrides */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-400">对话模型 (LLM)</label>
                    <input
                      type="text"
                      value={settings.chatModel}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, chatModel: e.target.value })
                      }
                      className="w-full h-10 rounded-xl bg-slate-900 border border-slate-700 px-3 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-400">语音识别 (STT)</label>
                    <input
                      type="text"
                      value={settings.sttModel}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, sttModel: e.target.value })
                      }
                      className="w-full h-10 rounded-xl bg-slate-900 border border-slate-700 px-3 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-400">语音合成 (TTS)</label>
                    <input
                      type="text"
                      value={settings.ttsModel}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, ttsModel: e.target.value })
                      }
                      className="w-full h-10 rounded-xl bg-slate-900 border border-slate-700 px-3 text-xs text-white"
                    />
                  </div>
                </div>
              </>
            )}

            {/* Speech & Call Preferences */}
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-4 space-y-4">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                3. 通话语音与灵敏度调节
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">角色语速</span>
                  <span className="font-mono text-sky-400">{settings.ttsSpeed.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.3}
                  step={0.05}
                  value={settings.ttsSpeed}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, ttsSpeed: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">说完自动发送停顿时长</span>
                  <span className="font-mono text-sky-400">
                    {(settings.vadSilenceMs / 1000).toFixed(1)} 秒
                  </span>
                </div>
                <input
                  type="range"
                  min={1000}
                  max={2500}
                  step={100}
                  value={settings.vadSilenceMs}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, vadSilenceMs: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-300">收音灵敏度（嘈杂环境建议选“低”）</span>
                <div className="flex gap-1.5">
                  {(['high', 'medium', 'low'] as const).map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => onChangeSettings({ ...settings, vadSensitivity: level })}
                      className={`px-3 py-1 rounded-lg text-xs font-bold ${
                        settings.vadSensitivity === level
                          ? 'bg-sky-500 text-white'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {level === 'high' ? '高' : level === 'medium' ? '中' : '低'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-slate-800">
                <span className="text-xs text-slate-300">通话时显示字幕（方便家长旁观）</span>
                <input
                  type="checkbox"
                  checked={settings.showSubtitles}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, showSubtitles: e.target.checked })
                  }
                  className="w-5 h-5 accent-sky-400"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-300">安卓手机来电震动</span>
                <input
                  type="checkbox"
                  checked={settings.vibrationEnabled}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, vibrationEnabled: e.target.checked })
                  }
                  className="w-5 h-5 accent-sky-400"
                />
              </div>
            </div>
          </>
        ) : tab === 'agents' ? (
          <div className="space-y-4">
            <p className="text-xs text-slate-400 leading-relaxed">
              可直接从手机相册上传动画剧照替换队员头像（仅保存在你的手机本地）；也可为每位队员选择不同音色，或粘贴你在智谱/硅基流动复刻的专属音色 ID。
            </p>

            {AGENT_LIST.map((agent) => {
              const voiceId = settings.agentVoices[agent.id] || '';
              return (
                <div
                  key={agent.id}
                  className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <AgentAvatar
                        agentId={agent.id}
                        customUrl={customAvatars[agent.id]}
                        size="md"
                      />
                      <div>
                        <div className="font-black text-base text-white">
                          {agent.name}{' '}
                          <span className="text-xs font-normal text-slate-400">
                            {agent.roleTitle}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400">{agent.animalMotif}</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={testingAgent === agent.id}
                      onClick={() => void handleTestVoice(agent.id)}
                      className="px-3 py-2 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      {testingAgent === agent.id ? '播报中...' : '试听'}
                    </button>
                  </div>

                  {/* Avatar upload controls */}
                  <div className="flex items-center gap-2">
                    <label className="flex-1 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      从相册上传官图头像
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleAvatarUpload(agent.id, e.target.files?.[0])}
                      />
                    </label>
                    {customAvatars[agent.id] && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...customAvatars };
                          delete next[agent.id];
                          onChangeAvatars(next);
                        }}
                        className="h-9 px-3 rounded-xl bg-slate-800 text-slate-400 text-xs flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        恢复默认
                      </button>
                    )}
                  </div>

                  {/* Voice selection */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-400">
                      专属配音音色 ID（支持自定义复刻音色）
                    </label>
                    {settings.provider === 'zhipu' && (
                      <select
                        value={
                          ZHIPU_VOICES.some((v) => v.id === voiceId) ? voiceId : '__custom__'
                        }
                        onChange={(e) => {
                          if (e.target.value !== '__custom__') {
                            onChangeSettings({
                              ...settings,
                              agentVoices: {
                                ...settings.agentVoices,
                                [agent.id]: e.target.value,
                              },
                            });
                          }
                        }}
                        className="w-full h-10 rounded-xl bg-slate-950 border border-slate-700 px-3 text-xs text-white"
                      >
                        {ZHIPU_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                        <option value="__custom__">自定义 / 复刻音色 ID（下方填写）</option>
                      </select>
                    )}
                    <input
                      type="text"
                      value={voiceId}
                      onChange={(e) =>
                        onChangeSettings({
                          ...settings,
                          agentVoices: {
                            ...settings.agentVoices,
                            [agent.id]: e.target.value,
                          },
                        })
                      }
                      placeholder="输入音色 ID"
                      className="w-full h-9 rounded-xl bg-slate-950 border border-slate-700 px-3 text-xs font-mono text-sky-200"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-slate-400 leading-relaxed">
              每次通话后，队员会自动记住和{settings.childName || '康康'}聊过的关键小事（仅存于本机）。你也可以提前手动添加“秘密情报”，下次打电话队员就会惊喜地提出来！
            </p>

            {AGENT_LIST.map((agent) => {
              const mem = agentMemories[agent.id];
              return (
                <div
                  key={agent.id}
                  className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <AgentAvatar
                        agentId={agent.id}
                        customUrl={customAvatars[agent.id]}
                        size="sm"
                      />
                      <div>
                        <div className="font-black text-sm text-white">
                          {agent.name}的记忆本
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {mem.callCount > 0
                            ? `已通话 ${mem.callCount} 次${mem.lastCallAt ? ` · 上次 ${formatMemoryTime(mem.lastCallAt)}` : ''}`
                            : '暂未通话记录'}
                        </div>
                      </div>
                    </div>

                    {(mem.facts.length > 0 || mem.lastCallSummary) && (
                      <button
                        type="button"
                        onClick={() => handleClearMemory(agent.id)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-rose-300 text-[11px] font-bold flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        清空
                      </button>
                    )}
                  </div>

                  {mem.lastCallSummary && (
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800 px-3 py-2 text-xs text-slate-300">
                      <span className="text-sky-400 font-bold mr-1">上次聊了：</span>
                      {mem.lastCallSummary}
                    </div>
                  )}

                  {mem.facts.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {mem.facts.map((fact, idx) => (
                        <span
                          key={`${fact}-${idx}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-xs text-sky-100"
                        >
                          <span>{fact}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFact(agent.id, idx)}
                            className="text-sky-300/70 hover:text-rose-300"
                            aria-label="删除记忆"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500 italic">
                      还没有记住的专属小事，聊完一通电话或手动添加一条吧～
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={newFactByAgent[agent.id]}
                      onChange={(e) =>
                        setNewFactByAgent((prev) => ({ ...prev, [agent.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddFact(agent.id);
                        }
                      }}
                      placeholder={`给${agent.name}加一条秘密记忆（如：喜欢霸王龙）`}
                      className="flex-1 h-9 rounded-xl bg-slate-950 border border-slate-700 px-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddFact(agent.id)}
                      className="h-9 px-3 rounded-xl bg-sky-500 text-white text-xs font-bold flex items-center gap-1 active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      添加
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-5 pt-3 border-t border-slate-800">
        <button
          type="button"
          onClick={onClose}
          className="w-full h-12 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white font-black text-base shadow-lg active:scale-[0.98] transition"
        >
          保存并返回控制台
        </button>
      </div>
    </div>
  );
};
