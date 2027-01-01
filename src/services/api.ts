import {
  ActiveMission,
  AgentMemory,
  AgentProfile,
  AppSettings,
  CallWrapStage,
  ChatMessage,
  ServerHealth,
} from '../types';
import {
  buildDemoReply,
  buildFallbackOpening,
  buildSystemPrompt,
  parseAgentReply,
  ParsedAgentReply,
} from './prompt';

export async function fetchServerHealth(): Promise<ServerHealth> {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) throw new Error('health failed');
    return (await res.json()) as ServerHealth;
  } catch {
    return {
      ok: false,
      configured: { zhipu: false, siliconflow: false, custom: false },
    };
  }
}

export function isLiveAiAvailable(settings: AppSettings, health: ServerHealth): boolean {
  if (settings.provider === 'demo') return false;
  if (settings.apiKey.trim()) return true;
  if (settings.provider === 'zhipu') return health.configured.zhipu;
  if (settings.provider === 'siliconflow') return health.configured.siliconflow;
  if (settings.provider === 'custom') return health.configured.custom;
  return false;
}

function buildHeaders(settings: AppSettings, includeJson = true): HeadersInit {
  const headers: Record<string, string> = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  if (settings.apiKey.trim()) {
    headers['X-Api-Key'] = settings.apiKey.trim();
  }
  return headers;
}

export async function requestAgentReply(params: {
  agent: AgentProfile;
  mission: ActiveMission;
  history: ChatMessage[];
  turnCount: number;
  settings: AppSettings;
  liveAi: boolean;
  memory?: AgentMemory;
  wrapStage?: CallWrapStage;
  isOpening?: boolean;
}): Promise<ParsedAgentReply> {
  const {
    agent,
    mission,
    history,
    turnCount,
    settings,
    liveAi,
    memory,
    wrapStage = 'normal',
    isOpening,
  } = params;

  if (!liveAi) {
    if (isOpening) {
      return {
        spokenText: buildFallbackOpening(agent, settings.childName, mission, memory),
        shouldEndCall: false,
      };
    }
    const lastUser = [...history].reverse().find((m) => m.role === 'user')?.content || '';
    return buildDemoReply(
      agent,
      settings.childName,
      mission,
      lastUser,
      turnCount,
      wrapStage
    );
  }

  const systemPrompt = buildSystemPrompt(
    agent,
    settings.childName,
    settings.childAge,
    mission,
    turnCount,
    settings.maxTurns,
    memory,
    wrapStage,
    settings.childTraits,
    settings.childPersonalityNote
  );

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemPrompt },
  ];

  if (isOpening) {
    const hasMemory = Boolean(memory && (memory.facts.length > 0 || memory.lastCallSummary));
    messages.push({
      role: 'user',
      content: hasMemory
        ? `（电话刚刚接通，请用${agent.name}的口吻热情打招呼，可顺嘴自然带出一句你记得的上次小事，并顺畅引出今天的任务「${mission.title}」）`
        : `（电话刚刚接通，请用${agent.name}的口吻热情打招呼，并顺畅引出今天的任务「${mission.title}」）`,
    });
  } else {
    for (const msg of history) {
      messages.push({ role: msg.role, content: msg.content });
    }
    // Trailing director cue right after latest turn so fast models (e.g. glm-4-flash) obey 100%
    if (wrapStage === 'urgent_excuse') {
      messages.push({
        role: 'system',
        content: `【紧急剧情指令：就在这一刻！你的特工通讯器突然响起总部警报，陈司令官有急事必须马上叫你赶回基地处理怪兽！请先简短笑着回应「${settings.childName || '康康'}」刚才的话，然后立刻自然地说“哎呀总部警报响啦，陈司令官有急事叫我马上过去！”，叮嘱他乖乖去完成「${mission.title}」，并温柔请他跟你说声拜拜！不要自己挂断，要等他回应。只输出口语对白，35到60字。】`,
      });
    } else if (wrapStage === 'final_goodbye') {
      messages.push({
        role: 'system',
        content: `【温柔道别指令：孩子刚刚回应你啦！请用 1～2 句超级温暖开心的话正式说拜拜（例如“拜拜${settings.childName || '康康'}！${agent.name}这就出发去总部啦，等你完成任务下次再聊！”），不再提问，只输出口语对白，20到40字。】`,
      });
    }
  }

  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: buildHeaders(settings, true),
    body: JSON.stringify({
      provider: settings.provider,
      baseUrl: settings.provider === 'custom' ? settings.customBaseUrl : undefined,
      model: settings.chatModel,
      messages,
      temperature: 0.78,
      max_tokens: 150,
    }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
    throw new Error(err.error || `对话请求失败 (${res.status})`);
  }

  const data = (await res.json()) as { content?: string };
  return parseAgentReply(data.content || '');
}

export async function transcribeAudio(
  wavBlob: Blob,
  settings: AppSettings
): Promise<string> {
  const form = new FormData();
  form.append('file', wavBlob, 'speech.wav');
  form.append('provider', settings.provider);
  if (settings.provider === 'custom' && settings.customBaseUrl) {
    form.append('baseUrl', settings.customBaseUrl);
  }
  if (settings.sttModel) {
    form.append('model', settings.sttModel);
  }

  const res = await fetch('/api/stt', {
    method: 'POST',
    headers: buildHeaders(settings, false),
    body: form,
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `语音识别失败 (${res.status})`);
  }

  const data = (await res.json()) as { text?: string };
  return (data.text || '').trim();
}

export async function synthesizeSpeech(
  text: string,
  agent: AgentProfile,
  settings: AppSettings
): Promise<Blob> {
  const voice = settings.agentVoices[agent.id] || agent.defaultVoices.zhipu;
  // Compensate upstream TTS speed for each agent's Web Audio pitch-shift rate so speaking tempo stays natural
  const rawSpeed = settings.ttsSpeed * agent.voiceStyle.ttsSpeedFactor;
  const compensatedSpeed = Number(Math.max(0.6, Math.min(1.85, rawSpeed)).toFixed(2));

  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: buildHeaders(settings, true),
    body: JSON.stringify({
      provider: settings.provider,
      baseUrl: settings.provider === 'custom' ? settings.customBaseUrl : undefined,
      model: settings.ttsModel,
      voice,
      input: text,
      speed: compensatedSpeed,
    }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `语音合成失败 (${res.status})`);
  }

  return await res.blob();
}
