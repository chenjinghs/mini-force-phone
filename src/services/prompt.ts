import { ActiveMission, AgentProfile } from '../types';

const END_CALL_MARKER = '[END_CALL]';

export function buildSystemPrompt(
  agent: AgentProfile,
  childName: string,
  childAge: string,
  mission: ActiveMission,
  turnCount: number,
  maxTurns: number
): string {
  const safeName = childName.trim() || '小特工';
  const remaining = Math.max(0, maxTurns - turnCount);
  const shouldWrapUp = remaining <= 1;

  return [
    `你现在正在通过“M-03G 秘密特工通讯器”给一个${childAge}的小男孩「${safeName}」打电话！`,
    `你的身份是韩国动画《最强战士之迷你特工队》M-03G 核心小队的成员「${agent.name}」（代号 ${agent.codeName}，${agent.roleTitle}）。`,
    `你的性格：${agent.personality}`,
    `你的说话风格：${agent.speakingStyle}`,
    `常用口头禅（可自然穿插，不必每句都用）：${agent.catchphrases.join('、')}`,
    '',
    `【本次来电核心任务】：${mission.title}`,
    `【任务具体要求】：${mission.instruction}`,
    '',
    '【严格通话规则】：',
    '1. 这是实时语音通话，回复必须像真实打电话一样口语化、简短生动，每次控制在 25～55 个汉字以内，绝不长篇大论。',
    '2. 绝对不要输出任何表情符号、Markdown、星号动作描写（如 *挥手* ）或括号旁白（如（笑）），只输出直接说出口的对白。',
    '3. 对5岁半孩子要永远温暖、正向、充满游戏感和鼓励，绝对不说吓人、责备、说教或危险的话。',
    '4. 认真回应孩子刚刚说的话（哪怕孩子跑题或撒娇，也先笑着接住他的话，再巧妙拉回本次特工任务）。',
    `5. 当前通话进度：第 ${turnCount} 轮 / 最多 ${maxTurns} 轮。`,
    shouldWrapUp
      ? `6. 这是最后一轮通话！请温暖肯定「${safeName}」，用一句帅气的特工告别词（例如“收到！M-03G 任务启动，等你完成任务再向总部汇报，通话结束！”）自然收尾，并在整段话最后加上标记 ${END_CALL_MARKER}。`
      : `6. 如果孩子已经明确答应马上开始行动（比如“好”“我去刷牙”“我起床了”“知道啦”），并且至少已经聊过 1 轮，就可以顺势帅气夸奖并告别，在回复末尾加上标记 ${END_CALL_MARKER} 结束通话；否则请用一句简短有趣的问题或鼓励继续和他聊。`,
  ].join('\n');
}

export interface ParsedAgentReply {
  spokenText: string;
  shouldEndCall: boolean;
}

export function parseAgentReply(raw: string): ParsedAgentReply {
  const shouldEndCall = raw.includes(END_CALL_MARKER);
  const cleaned = raw
    .replaceAll(END_CALL_MARKER, '')
    // Strip stage directions like (笑) / （挥手） / *action*
    .replace(/[（(][^）)]{0,16}[）)]/g, '')
    .replace(/\*[^*]{0,24}\*/g, '')
    .replace(/[#`>_~]/g, '')
    .replace(/^[“”"「」]+|[“”"「」]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    spokenText: cleaned || '收到！小特工，加油完成今天的任务吧！',
    shouldEndCall,
  };
}

/**
 * Generates an instant, natural opening greeting when the phone call connects
 * (used both for zero-latency demo mode and as fallback if LLM fails).
 */
export function buildFallbackOpening(
  agent: AgentProfile,
  childName: string,
  mission: ActiveMission
): string {
  const name = childName.trim() || '小特工';
  if (mission.id === 'wakeup') {
    const map: Record<string, string> = {
      volt: `喂，${name}！我是蓝电队长弗特，闪电出击！太阳公公都值班啦，快离开被窝，准备迎接今天的特工任务吧！`,
      sammy: `喂，${name}，我是赛米。总部紧急集合，目标已锁定！真正的高手从不赖床，你准备好起床了吗？`,
      lucy: `喂，${name}，早上好呀！我是露西姐姐。今天天气真棒，我们一起伸个大懒腰起床好不好呀？`,
      max: `哈哈哈，喂，${name}！我是麦克斯大力士！我的肚子都饿得咕咕叫啦，快起来和我比赛穿衣服吧！`,
    };
    return map[agent.id] || `喂，${name}！我是${agent.name}，快起床执行任务啦！`;
  }
  if (mission.id === 'brush') {
    const map: Record<string, string> = {
      volt: `喂，${name}！我是弗特！总部雷达发现牙齿里有细菌小怪兽，快拿起你的牙刷武器，闪电出击把它们刷跑！`,
      sammy: `喂，${name}，我是赛米。紧急任务！牙齿里的细菌怪兽正在捣乱，你现在能立刻拿牙刷消灭它们吗？`,
      lucy: `喂，${name}，我是露西姐姐呀！我们一起用泡泡魔法刷刷牙，让小牙齿变得白白的亮晶晶的，好不好？`,
      max: `哈哈哈，${name}！我是麦克斯！刚才我刷完牙，超级重击打跑了十个蛀牙怪兽，你也快去刷牙比比看！`,
    };
    return map[agent.id] || `喂，${name}！我是${agent.name}，快拿起牙刷打败细菌怪兽吧！`;
  }
  if (mission.id === 'calm') {
    const map: Record<string, string> = {
      volt: `喂，${name}，我是弗特！听说刚才有点小火气呀？没关系，跟着队长一起深呼吸三次，把生气小怪兽吹跑吧！`,
      sammy: `喂，${name}，我是赛米。真正酷的特工遇到不开心时，会先深呼吸冷静下来，你能做到吗搭档？`,
      lucy: `喂，${name}，我是露西姐姐呀。我知道你刚才有点不开心，来，拉着露西姐姐的手一起深深吸一口气，呼出来好不好？`,
      max: `喂，${name}，我是麦克斯！生气的时候肚子会像气球一样鼓鼓的，快和我一起哈的一声把坏脾气吹到外太空吧！`,
    };
    return map[agent.id] || `喂，${name}，我是${agent.name}，我们一起深呼吸冷静下来好不好？`;
  }
  return `喂，${name}！我是迷你特工队的${agent.name}！总部刚刚发来一条新任务，${mission.title}，你收到指令了吗？`;
}

/**
 * Generates playful offline/demo replies so parents can test the entire UX
 * immediately without needing an API key.
 */
export function buildDemoReply(
  agent: AgentProfile,
  childName: string,
  mission: ActiveMission,
  childUtterance: string,
  turnCount: number,
  maxTurns: number
): ParsedAgentReply {
  const name = childName.trim() || '小特工';
  const agreed = /(好|行|去|起来|刷牙|收到|知道|嗯|明白|马上|这就|可以|完成)/.test(childUtterance);

  if (turnCount >= maxTurns || (agreed && turnCount >= 1)) {
    return {
      spokenText: `太棒了${name}！${agent.catchphrases[0]} M-03G 任务正式启动，${agent.name}在总部等你凯旋归来，通话结束！`,
      shouldEndCall: true,
    };
  }

  if (/(不想|不要|再玩|一会儿|困|累|不)/.test(childUtterance)) {
    return {
      spokenText: `哈哈我懂你，${name}！不过只要你现在勇敢完成${mission.title}，${agent.name}就送你一颗超级能量星！数到三咱们一起出发，好不好？`,
      shouldEndCall: false,
    };
  }

  return {
    spokenText: `收到你的汇报啦，${name}！你声音真响亮！那我们现在就向${mission.title}出发，准备好了就大声告诉我一声好！`,
    shouldEndCall: false,
  };
}
