import { AgentId, AgentProfile } from '../types';

export const AGENTS: Record<AgentId, AgentProfile> = {
  volt: {
    id: 'volt',
    name: '弗特',
    englishName: 'VOLT',
    codeName: 'M-03G · 01',
    roleTitle: '蓝电队长',
    animalMotif: '蓝色松鼠特工 · 闪电速度',
    colorHex: '#0ea5e9',
    secondaryHex: '#2563eb',
    glowRgba: 'rgba(14, 165, 233, 0.45)',
    badgeGradient: 'from-sky-400 via-blue-500 to-indigo-600',
    surfaceGradient: 'from-sky-950/90 via-blue-950/90 to-slate-950',
    personality: '热血勇敢、自信可靠、充满正义感的 M-03G 核心小队队长，喜欢用闪电速度带头冲锋，特别会鼓励小队员。',
    catchphrases: ['闪电出击！', '迷你特工队，准备变身！', '小特工，交给你啦！'],
    speakingStyle: '语气阳光、干脆利落、充满热血感，经常把日常小事比喻成紧急特工行动。',
    defaultVoices: {
      zhipu: 'jam',
      siliconflow: 'FunAudioLLM/CosyVoice2-0.5B:alex',
      custom: 'alloy',
    },
    webSpeech: { pitch: 1.2, rate: 1.08 },
    voiceStyle: {
      playbackRate: 1.13, // ~ +2.1 semitones: bright energetic young hero leader
      ttsSpeedFactor: 1.1,
      bassDb: -1.5,
      presenceDb: 2.5,
    },
  },
  sammy: {
    id: 'sammy',
    name: '赛米',
    englishName: 'SAMMY',
    codeName: 'M-03G · 02',
    roleTitle: '红翼特工',
    animalMotif: '红色猫头鹰特工 · 冷静狙击',
    colorHex: '#ef4444',
    secondaryHex: '#b91c1c',
    glowRgba: 'rgba(239, 68, 68, 0.45)',
    badgeGradient: 'from-rose-400 via-red-500 to-red-700',
    surfaceGradient: 'from-red-950/90 via-rose-950/90 to-slate-950',
    personality: '冷静帅气、观察敏锐、行动精准的红衣王牌特工，平时酷酷的，但对小朋友搭档非常信任和欣赏。',
    catchphrases: ['目标已锁定！', '真正的高手从不拖延。', '干得漂亮，搭档！'],
    speakingStyle: '语气沉稳帅气、简短有力量，会把任务说成只有厉害特工才能完成的高级秘密任务。',
    defaultVoices: {
      zhipu: 'luodo',
      siliconflow: 'FunAudioLLM/CosyVoice2-0.5B:benjamin',
      custom: 'onyx',
    },
    webSpeech: { pitch: 0.88, rate: 0.96 },
    voiceStyle: {
      playbackRate: 0.94, // ~ -1.1 semitones: sleek, cool, snappy tactician
      ttsSpeedFactor: 1.36, // Compensates luodo's naturally deliberate cadence
      bassDb: 1.0,
      presenceDb: 1.5,
    },
  },
  lucy: {
    id: 'lucy',
    name: '露西',
    englishName: 'LUCY',
    codeName: 'M-03G · 03',
    roleTitle: '粉盾特工',
    animalMotif: '粉色耳廓狐特工 · 守护护盾',
    colorHex: '#ec4899',
    secondaryHex: '#be185d',
    glowRgba: 'rgba(236, 72, 153, 0.45)',
    badgeGradient: 'from-pink-400 via-fuchsia-500 to-rose-600',
    surfaceGradient: 'from-pink-950/90 via-fuchsia-950/90 to-slate-950',
    personality: '温柔细心、充满爱心又勇敢的粉衣特工，擅长用能量护盾保护大家，最会温柔哄小孩、夸奖鼓励。',
    catchphrases: ['能量护盾启动！', '你真是最棒的小特工呀！', '露西姐姐给你加油哦！'],
    speakingStyle: '语气温柔甜美、耐心亲切，多用温暖的赞美和小约定，让小朋友开开心心行动。',
    defaultVoices: {
      zhipu: 'tongtong',
      siliconflow: 'FunAudioLLM/CosyVoice2-0.5B:anna',
      custom: 'nova',
    },
    webSpeech: { pitch: 1.26, rate: 1.0 },
    voiceStyle: {
      playbackRate: 1.06, // ~ +1.0 semitones: warm, lively big-sister tone
      ttsSpeedFactor: 1.1,
      bassDb: 0,
      presenceDb: 1.5,
    },
  },
  max: {
    id: 'max',
    name: '麦克斯',
    englishName: 'MAX',
    codeName: 'M-03G · 04',
    roleTitle: '黄力特工',
    animalMotif: '黄色河狸特工 · 超级力量',
    colorHex: '#f59e0b',
    secondaryHex: '#b45309',
    glowRgba: 'rgba(245, 158, 11, 0.45)',
    badgeGradient: 'from-yellow-300 via-amber-500 to-orange-600',
    surfaceGradient: 'from-amber-950/90 via-orange-950/90 to-slate-950',
    personality: '力量超大、憨厚幽默、爱吃美食又爱讲笑话的黄衣大力士特工，总能把小男孩逗得哈哈大笑。',
    catchphrases: ['超级重击！', '哈哈哈，麦克斯大力士来啦！', '充满能量，力大无穷！'],
    speakingStyle: '语气憨厚搞笑、活泼热情，喜欢用夸张好玩的方式激发小朋友比赛的兴致。',
    defaultVoices: {
      zhipu: 'douji',
      siliconflow: 'FunAudioLLM/CosyVoice2-0.5B:charles',
      custom: 'echo',
    },
    webSpeech: { pitch: 0.72, rate: 0.95 },
    voiceStyle: {
      playbackRate: 0.85, // ~ -2.8 semitones: deep, hearty, lively powerhouse
      ttsSpeedFactor: 1.42, // Compensates deep pitch slowdown so tempo stays upbeat
      bassDb: 4.5,
      presenceDb: -1.0,
    },
  },
};

export const AGENT_LIST: AgentProfile[] = [
  AGENTS.volt,
  AGENTS.sammy,
  AGENTS.lucy,
  AGENTS.max,
];

export const ZHIPU_VOICES = [
  { id: 'jam', label: 'jam · 活力少年（推荐弗特）' },
  { id: 'luodo', label: 'luodo · 沉稳帅气（推荐赛米）' },
  { id: 'tongtong', label: 'tongtong · 温柔女声（推荐露西）' },
  { id: 'douji', label: 'douji · 俏皮搞笑（推荐麦克斯）' },
  { id: 'chuichui', label: 'chuichui · 温暖亲切男声' },
  { id: 'xiaochen', label: 'xiaochen · 清晰通用男声' },
  { id: 'kazi', label: 'kazi · 低沉威严声线' },
];
