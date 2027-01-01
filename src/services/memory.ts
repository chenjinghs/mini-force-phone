import {
  ActiveMission,
  AgentId,
  AgentMemory,
  AgentMemoryMap,
  AgentProfile,
  AppSettings,
  ChatMessage,
} from '../types';

const MEMORIES_KEY = 'm03g_agent_memories_v1';
const MAX_FACTS_PER_AGENT = 12;

export function createEmptyMemory(): AgentMemory {
  return {
    facts: [],
    lastCallSummary: '',
    lastCallAt: null,
    callCount: 0,
  };
}

export function createEmptyMemoryMap(): AgentMemoryMap {
  return {
    volt: createEmptyMemory(),
    sammy: createEmptyMemory(),
    lucy: createEmptyMemory(),
    max: createEmptyMemory(),
  };
}

export function loadAgentMemories(): AgentMemoryMap {
  const base = createEmptyMemoryMap();
  try {
    const raw = localStorage.getItem(MEMORIES_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<AgentMemoryMap>;
    (['volt', 'sammy', 'lucy', 'max'] as AgentId[]).forEach((id) => {
      if (parsed[id]) {
        base[id] = {
          facts: Array.isArray(parsed[id]?.facts)
            ? parsed[id]!.facts.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
            : [],
          lastCallSummary: typeof parsed[id]?.lastCallSummary === 'string' ? parsed[id]!.lastCallSummary : '',
          lastCallAt: typeof parsed[id]?.lastCallAt === 'number' ? parsed[id]!.lastCallAt : null,
          callCount: typeof parsed[id]?.callCount === 'number' ? parsed[id]!.callCount : 0,
        };
      }
    });
  } catch {
    // Ignore corrupt local storage
  }
  return base;
}

export function saveAgentMemories(memories: AgentMemoryMap): void {
  try {
    localStorage.setItem(MEMORIES_KEY, JSON.stringify(memories));
  } catch {
    // Ignore quota errors
  }
}

export function formatMemoryTime(timestamp: number | null): string {
  if (!timestamp) return '';
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 10) return '刚刚';
  if (diffMin < 60 * 6) return '今天早些时候';
  const now = new Date();
  const prev = new Date(timestamp);
  const dayDiff = Math.floor(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(prev.getFullYear(), prev.getMonth(), prev.getDate()).getTime()) /
      86400000
  );
  if (dayDiff <= 0) return '今天';
  if (dayDiff === 1) return '昨天';
  if (dayDiff === 2) return '前天';
  return `${dayDiff}天前`;
}

function buildFallbackMemoryUpdate(
  existing: AgentMemory,
  childName: string,
  mission: ActiveMission,
  history: ChatMessage[]
): AgentMemory {
  const userLines = history
    .filter((m) => m.role === 'user')
    .map((m) => m.content.trim())
    .filter((s) => s.length >= 2);

  const meaningful = userLines.filter(
    (s) => !/^(好|好的|嗯|嗯嗯|是的|知道|知道了|拜拜|再见|喂)$/.test(s)
  );

  const mergedFacts = [...existing.facts];
  const latestNote = meaningful[meaningful.length - 1];
  if (latestNote) {
    const clipped = latestNote.length > 20 ? `${latestNote.slice(0, 20)}...` : latestNote;
    const candidate = `聊「${mission.title}」时提到：${clipped}`;
    if (!mergedFacts.includes(candidate)) {
      mergedFacts.push(candidate);
    }
  }

  return {
    facts: mergedFacts.slice(-MAX_FACTS_PER_AGENT),
    lastCallSummary: `上次和${childName || '康康'}聊了「${mission.title}」任务。`,
    lastCallAt: Date.now(),
    callCount: existing.callCount + 1,
  };
}

/**
 * Extracts key durable facts and a 1-sentence summary from a completed call
 * using the configured LLM (falls back cleanly to local extraction if offline/demo).
 */
export async function extractAndUpdateMemory(params: {
  agent: AgentProfile;
  mission: ActiveMission;
  history: ChatMessage[];
  existing: AgentMemory;
  settings: AppSettings;
  liveAi: boolean;
}): Promise<AgentMemory> {
  const { agent, mission, history, existing, settings, liveAi } = params;
  const childName = settings.childName.trim() || '康康';
  const userTurns = history.filter((m) => m.role === 'user');
  if (userTurns.length === 0) {
    return existing;
  }

  if (!liveAi) {
    return buildFallbackMemoryUpdate(existing, childName, mission, history);
  }

  const transcript = history
    .map((m) => `${m.role === 'user' ? childName : agent.name}：${m.content}`)
    .join('\n');

  const prompt = [
    `你是迷你特工队成员「${agent.name}」的记忆整理助手。请根据本次与${settings.childAge}小男孩「${childName}」的通话记录，更新你的长期记忆。`,
    '',
    `【已有记忆列表】：${existing.facts.length ? existing.facts.join('；') : '暂无'}`,
    `【本次任务】：${mission.title}`,
    `【本次通话记录】：`,
    transcript,
    '',
    '请只输出一个严格的 JSON 对象（不要 Markdown 代码块、不要多余解释），格式如下：',
    '{"facts":["最多保留10条最值得记住的关键事实，每条不超过22字，如孩子的喜好、玩具、朋友、幼儿园趣事、和小队的约定、怕什么/喜欢什么等；合并重复项，去掉无意义的“好/拜拜”"],"summary":"一句话总结本次通话（不超过30字）"}',
  ].join('\n');

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (settings.apiKey.trim()) {
      headers['X-Api-Key'] = settings.apiKey.trim();
    }

    const res = await fetch('/api/chat', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        provider: settings.provider,
        baseUrl: settings.provider === 'custom' ? settings.customBaseUrl : undefined,
        model: settings.chatModel,
        messages: [
          { role: 'system', content: '你只返回合法 JSON，不要输出任何额外文字。' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.25,
        max_tokens: 320,
      }),
    });

    if (!res.ok) {
      return buildFallbackMemoryUpdate(existing, childName, mission, history);
    }

    const data = (await res.json()) as { content?: string };
    const rawText = (data.content || '').trim();
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return buildFallbackMemoryUpdate(existing, childName, mission, history);
    }

    const parsed = JSON.parse(jsonMatch[0]) as { facts?: unknown; summary?: unknown };
    const nextFacts = Array.isArray(parsed.facts)
      ? parsed.facts
          .filter((item): item is string => typeof item === 'string')
          .map((s) => s.trim())
          .filter((s) => s.length >= 2)
          .slice(0, MAX_FACTS_PER_AGENT)
      : existing.facts;

    const nextSummary =
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : `上次和${childName}聊了「${mission.title}」。`;

    return {
      facts: nextFacts,
      lastCallSummary: nextSummary,
      lastCallAt: Date.now(),
      callCount: existing.callCount + 1,
    };
  } catch {
    return buildFallbackMemoryUpdate(existing, childName, mission, history);
  }
}
