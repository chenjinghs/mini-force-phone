export type AgentId = 'volt' | 'sammy' | 'lucy' | 'max';

export type ProviderId = 'zhipu' | 'siliconflow' | 'custom' | 'demo';

export type AppScreen = 'console' | 'standby' | 'ringing' | 'incall' | 'postcall';

export interface AgentProfile {
  id: AgentId;
  name: string;
  englishName: string;
  codeName: string;
  roleTitle: string;
  animalMotif: string;
  colorHex: string;
  secondaryHex: string;
  glowRgba: string;
  badgeGradient: string;
  surfaceGradient: string;
  personality: string;
  catchphrases: string[];
  speakingStyle: string;
  defaultVoices: {
    zhipu: string;
    siliconflow: string;
    custom: string;
  };
  webSpeech: {
    pitch: number;
    rate: number;
  };
  voiceStyle: {
    /** Pitch/formant multiplier via Web Audio playbackRate (1.0 = original) */
    playbackRate: number;
    /** Compensated upstream TTS speed so final speaking tempo stays natural */
    ttsSpeedFactor: number;
    /** Optional low-shelf bass boost/cut in dB at 220Hz */
    bassDb: number;
    /** Optional presence boost/cut in dB at 3000Hz */
    presenceDb: number;
  };
}

export interface MissionPreset {
  id: string;
  label: string;
  emoji: string;
  shortDesc: string;
  instruction: string;
  recommendedAgent: AgentId;
}

export interface ActiveMission {
  id: string;
  title: string;
  instruction: string;
  isCustom: boolean;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface AppSettings {
  childName: string;
  childAge: string;
  childTraits: string[];
  childPersonalityNote: string;
  provider: ProviderId;
  apiKey: string;
  customBaseUrl: string;
  chatModel: string;
  sttModel: string;
  ttsModel: string;
  ttsSpeed: number;
  agentVoices: Record<AgentId, string>;
  delaySeconds: number;
  maxTurns: number;
  vadSilenceMs: number;
  vadSensitivity: 'high' | 'medium' | 'low';
  showSubtitles: boolean;
  vibrationEnabled: boolean;
}

export interface ServerHealth {
  ok: boolean;
  configured: {
    zhipu: boolean;
    siliconflow: boolean;
    custom: boolean;
  };
}

export type CustomAvatarMap = Partial<Record<AgentId, string>>;

export interface AgentMemory {
  facts: string[];
  lastCallSummary: string;
  lastCallAt: number | null;
  callCount: number;
}

export type AgentMemoryMap = Record<AgentId, AgentMemory>;

export type CallWrapStage = 'normal' | 'urgent_excuse' | 'final_goodbye';

