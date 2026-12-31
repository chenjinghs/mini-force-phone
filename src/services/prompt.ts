import { ActiveMission, AgentProfile } from '../types';

const END_CALL_MARKER = '[END_CALL]';

export function getMinTurnsBeforeEnd(maxTurns: number): number {
  if (maxTurns <= 0) return 4; // Unlimited mode: at least 4 exchanges before allowing natural wrap-up
  if (maxTurns <= 3) return 2;
  return Math.max(3, maxTurns - 2);
}

export function buildSystemPrompt(
  agent: AgentProfile,
  childName: string,
  childAge: string,
  mission: ActiveMission,
  turnCount: number,
  maxTurns: number
): string {
  const safeName = childName.trim() || '康康';
  const minTurns = getMinTurnsBeforeEnd(maxTurns);
  const isFinalTurn = maxTurns > 0 && turnCount >= maxTurns;
  const canWrapUpNow = turnCount >= minTurns;

  const pacingRule = isFinalTurn
    ? `6. 这是最后一轮通话！请温暖热情地夸奖「${safeName}」，用一句帅气的特工告别词（例如“收到！M-03G 任务启动，等你完成再向总部汇报，通话结束！”）收尾，并在整段话最后加上标记 ${END_CALL_MARKER}。`
    : !canWrapUpNow
      ? `6. 【重要】目前才聊到第 ${turnCount} 轮，绝对不要结束通话！绝对不要说“再见/拜拜/通话结束”，绝对不要输出 ${END_CALL_MARKER}！哪怕孩子已经答应去做任务，也要顺着他的话开心夸夸他，再抛一个简单好玩的小问题或小互动继续聊（比如问他准备怎么变身、今天想吃什么/用什么牙刷、或者一起数一二三比赛），让他多和你说几句！`
      : `6. 已经聊了 ${turnCount} 轮啦。如果孩子看起来还想聊，就继续轻松有趣地聊；如果孩子已经明确答应马上行动并准备去执行任务了，可以帅气夸奖告别，并在末尾加上标记 ${END_CALL_MARKER} 结束通话。`;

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
    '4. 认真回应孩子刚刚说的话（哪怕孩子跑题聊恐龙、奥特曼或撒娇，也先开心地接住他的话题聊一两句，再自然有趣地引回本次特工任务）。',
    `5. 当前通话进度：第 ${turnCount} 轮${maxTurns > 0 ? ` / 最多 ${maxTurns} 轮` : '（自由畅聊）'}。`,
    pacingRule,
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
  const name = childName.trim() || '康康';
  const minTurns = getMinTurnsBeforeEnd(maxTurns);
  const explicitBye = /(拜拜|再见|挂了|挂电话)/.test(childUtterance);
  const agreed = /(好|行|去|起来|刷牙|收到|知道|嗯|明白|马上|这就|可以|完成)/.test(childUtterance);

  if ((maxTurns > 0 && turnCount >= maxTurns) || explicitBye || (agreed && turnCount >= minTurns)) {
    return {
      spokenText: `太棒了${name}！${agent.catchphrases[0]} M-03G 任务正式启动，${agent.name}在总部等你凯旋归来，通话结束！`,
      shouldEndCall: true,
    };
  }

  if (/(不想|不要|再玩|一会儿|困|累|不)/.test(childUtterance)) {
    return {
      spokenText: `哈哈我懂你，${name}！不过只要你现在勇敢完成${mission.title}，${agent.name}就送你一颗超级能量星！你想先变身成蓝色闪电还是超级机甲呀？`,
      shouldEndCall: false,
    };
  }

  const followUps = [
    `哇，${name}声音真有精神！那你告诉我，准备完成${mission.title}之前，你想不想先摆一个最帅的特工变身姿势呀？`,
    `收到收到，${name}太厉害了！我刚才还在总部和队友夸你呢，那我们数三二一，你准备好了吗？`,
    `哈哈真棒！完成${mission.title}以后，你今天最想玩什么好玩的游戏呀？跟${agent.name}偷偷说一下！`,
  ];

  return {
    spokenText: followUps[(turnCount - 1) % followUps.length],
    shouldEndCall: false,
  };
}
