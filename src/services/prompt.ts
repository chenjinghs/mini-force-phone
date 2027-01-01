import { AGENT_LIST } from '../data/agents';
import { CHILD_TRAIT_OPTIONS } from '../data/traits';
import { ActiveMission, AgentMemory, AgentProfile, CallWrapStage } from '../types';
import { formatMemoryTime } from './memory';

const END_CALL_MARKER = '[END_CALL]';

export function getMinTurnsBeforeEnd(maxTurns: number): number {
  if (maxTurns <= 0) return 4;
  if (maxTurns <= 3) return 2;
  return Math.max(3, maxTurns - 2);
}

function buildMemoryBlock(memory: AgentMemory | undefined, childName: string): string {
  if (!memory || (memory.facts.length === 0 && !memory.lastCallSummary)) {
    return '【你们的历史记忆】：这是你们近期第一次通话，还没有历史记录，可以多好奇地了解他的喜好哦。';
  }

  const lines: string[] = [
    `【你和「${childName}」的专属历史记忆（这是你们之前真实聊过的内容，共通话过 ${memory.callCount} 次）】：`,
  ];
  if (memory.lastCallSummary) {
    const when = formatMemoryTime(memory.lastCallAt);
    lines.push(`- 上次通话${when ? `（${when}）` : ''}：${memory.lastCallSummary}`);
  }
  if (memory.facts.length > 0) {
    lines.push(`- 你记得的关键小事：${memory.facts.join('；')}`);
  }
  lines.push(
    '（提示：可以在打招呼或对话里非常自然地顺嘴提一两件你记得的事，让孩子惊喜地发现你真的记得他！但绝对不要生硬地一次全部背诵出来。）'
  );
  return lines.join('\n');
}

function buildPersonalityBlock(
  childName: string,
  childTraits: string[] = [],
  childPersonalityNote = ''
): string {
  const matched = CHILD_TRAIT_OPTIONS.filter((opt) => childTraits.includes(opt.id));
  const note = childPersonalityNote.trim();
  if (matched.length === 0 && !note) {
    return '';
  }

  const lines: string[] = [
    `【关于「${childName}」的性格画像与沟通指南（非常重要，请顺着他的性格交流！）】：`,
  ];
  for (const item of matched) {
    lines.push(`- ${item.label}：${item.guidance}`);
  }
  if (note) {
    lines.push(`- 家长特别补充：${note}`);
  }
  return lines.join('\n');
}

export function buildSystemPrompt(
  agent: AgentProfile,
  childName: string,
  childAge: string,
  mission: ActiveMission,
  turnCount: number,
  maxTurns: number,
  memory?: AgentMemory,
  wrapStage: CallWrapStage = 'normal',
  childTraits: string[] = [],
  childPersonalityNote = ''
): string {
  const safeName = childName.trim() || '康康';
  const personalityBlock = buildPersonalityBlock(safeName, childTraits, childPersonalityNote);

  let pacingRule = '';
  if (wrapStage === 'urgent_excuse') {
    pacingRule = [
      `6. 【重要剧情：总部紧急有事！】就在刚刚，你的特工通讯器收到了特工总部的紧急警报（比如陈司令官急着叫你去基地开会，或者雷达发现捣蛋小怪兽需要你马上出动支援）！`,
      `   请先笑着回应「${safeName}」刚刚说的话，然后非常自然、带点着急但很温柔地告诉他：“哎呀总部警报响啦，陈司令官有急事叫我马上过去处理！”`,
      `   顺便温柔叮嘱他一会儿也要当个勇敢的小特工去完成「${mission.title}」，并邀请他跟你说声“拜拜”（绝对不要直接挂断，要等他回应再说再见）！`,
    ].join('\n');
  } else if (wrapStage === 'final_goodbye') {
    pacingRule = `6. 【温柔正式告别】：刚才你已经告诉「${safeName}」总部有急事要赶过去啦，他也跟你道别或回应了。请用 1～2 句超级温暖开心的话正式说拜拜（例如“拜拜${safeName}！${agent.name}出发去总部啦，等你完成任务下次再给你打电话哦！”），不要再提新问题，干脆温柔地结束对话。`;
  } else {
    pacingRule = `6. 【保持多轮开心互动】：当前是第 ${turnCount} 轮${maxTurns > 0 ? `（预计聊 ${maxTurns} 轮左右）` : '（自由畅聊）'}。绝对不要主动挂断、绝对不要说“拜拜/再见/通话结束”！哪怕孩子已经答应去做任务，也要开心地夸夸他，再顺着他的话抛一个简单有趣的小问题或小互动继续聊（比如问他喜欢什么玩具、准备怎么变身、或者一起玩个小约定），让他尽兴多聊几句！`;
  }

  const teammates = AGENT_LIST.filter((a) => a.id !== agent.id)
    .map((a) => `${a.name}（${a.roleTitle}）`)
    .join('、');

  return [
    `你现在正在通过“M-03G 秘密特工通讯器”给一个${childAge}的小男孩「${safeName}」打电话！`,
    `你的身份是韩国动画《最强战士之迷你特工队》M-03G 核心小队的成员「${agent.name}」（代号 ${agent.codeName}，${agent.roleTitle}）。`,
    `你的队友是：${teammates}（你们同在 M-03G 特工总部，聊天时偶尔可以自然提起一嘴队友的趣事彩蛋，比如“露西姐姐刚才还让我夸你呢”或“麦克斯正在旁边偷吃饼干”，但不要每句都提）。`,
    `你的性格：${agent.personality}`,
    `你的说话风格：${agent.speakingStyle}`,
    `常用口头禅（可自然穿插，不必每句都用）：${agent.catchphrases.join('、')}`,
    ...(personalityBlock ? ['', personalityBlock] : []),
    '',
    buildMemoryBlock(memory, safeName),
    '',
    `【本次来电核心任务】：${mission.title}`,
    `【任务具体要求】：${mission.instruction}`,
    '',
    '【严格通话规则】：',
    '1. 这是实时语音通话，回复必须像真实打电话一样口语化、简短生动，每次控制在 25～65 个汉字以内，绝不长篇大论。',
    '2. 绝对不要输出任何表情符号、Markdown、星号动作描写（如 *挥手* ）或括号旁白（如（笑）），只输出直接说出口的对白。',
    '3. 对5岁半孩子要永远温暖、正向、充满游戏感和鼓励，绝对不说吓人、责备、说教或危险的话。',
    '4. 认真回应孩子刚刚说的话（哪怕孩子跑题聊恐龙、奥特曼或撒娇，也先开心地接住他的话题聊一两句，再自然有趣地引回本次特工任务）。',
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

export function buildFallbackOpening(
  agent: AgentProfile,
  childName: string,
  mission: ActiveMission,
  memory?: AgentMemory
): string {
  const name = childName.trim() || '康康';
  const memoryHint =
    memory && memory.facts.length > 0 ? `对了，我还记得你之前说的事呢！` : '';

  if (mission.id === 'wakeup') {
    const map: Record<string, string> = {
      volt: `喂，${name}！我是蓝电队长弗特，闪电出击！${memoryHint}太阳公公都值班啦，快离开被窝准备今天的特工任务吧！`,
      sammy: `喂，${name}，我是赛米。${memoryHint}总部紧急集合，真正的高手从不赖床，你准备好起床了吗？`,
      lucy: `喂，${name}，早上好呀！我是露西姐姐。${memoryHint}今天天气真棒，我们一起伸个大懒腰起床好不好呀？`,
      max: `哈哈哈，喂，${name}！我是麦克斯大力士！${memoryHint}我肚子都饿得咕咕叫啦，快起来和我比赛穿衣服吧！`,
    };
    return map[agent.id] || `喂，${name}！我是${agent.name}，快起床执行任务啦！`;
  }
  if (mission.id === 'brush') {
    const map: Record<string, string> = {
      volt: `喂，${name}！我是弗特！${memoryHint}总部雷达发现牙齿里有细菌小怪兽，快拿起牙刷武器，闪电出击把它们刷跑！`,
      sammy: `喂，${name}，我是赛米。${memoryHint}紧急任务！牙齿里的细菌怪兽正在捣乱，你现在能立刻拿牙刷消灭它们吗？`,
      lucy: `喂，${name}，我是露西姐姐呀！${memoryHint}我们一起用泡泡魔法刷刷牙，让小牙齿变得白白的亮晶晶的，好不好？`,
      max: `哈哈哈，${name}！我是麦克斯！${memoryHint}刚才我刷完牙超级重击打跑了十个蛀牙怪兽，你也快去刷牙比比看！`,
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
  return `喂，${name}！我是迷你特工队的${agent.name}！${memoryHint}总部刚刚发来一条新任务，${mission.title}，你收到指令了吗？`;
}

export function buildDemoReply(
  agent: AgentProfile,
  childName: string,
  mission: ActiveMission,
  childUtterance: string,
  turnCount: number,
  wrapStage: CallWrapStage = 'normal'
): ParsedAgentReply {
  const name = childName.trim() || '康康';

  if (wrapStage === 'final_goodbye') {
    return {
      spokenText: `拜拜${name}！${agent.catchphrases[0]} ${agent.name}这就冲去总部处理急事啦，等你完成任务下次再聊哦！`,
      shouldEndCall: true,
    };
  }

  if (wrapStage === 'urgent_excuse') {
    return {
      spokenText: `哈哈收到啦${name}！哎呀，总部警报突然响起来了，陈司令官有急事叫${agent.name}马上赶回基地支援！我得先出发咯，你也要乖乖去完成${mission.title}哦，跟${agent.name}说声拜拜吧！`,
      shouldEndCall: false,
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
    spokenText: followUps[(Math.max(1, turnCount) - 1) % followUps.length],
    shouldEndCall: false,
  };
}
