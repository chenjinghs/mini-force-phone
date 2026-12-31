import { MissionPreset } from '../types';

export const MISSION_PRESETS: MissionPreset[] = [
  {
    id: 'wakeup',
    label: '叫起床',
    emoji: '☀️',
    shortDesc: '特工总部清晨集合',
    instruction:
      '现在是早上起床时间，请用兴奋、有活力的方式叫醒他离开被窝、伸个大懒腰穿好衣服，把起床变成今天的第一个特工集合任务。',
    recommendedAgent: 'volt',
  },
  {
    id: 'brush',
    label: '认真刷牙',
    emoji: '🪥',
    shortDesc: '消灭牙齿细菌怪兽',
    instruction:
      '现在要刷牙啦！告诉他牙齿里藏着偷偷捣乱的“蛀牙细菌小怪兽”，请他拿起牙刷武器，上下左右认真刷干净，把怪兽全部赶跑。',
    recommendedAgent: 'sammy',
  },
  {
    id: 'eat',
    label: '好好吃饭',
    emoji: '🍚',
    shortDesc: '补充超级特工能量',
    instruction:
      '现在是吃饭时间，鼓励他大口吃蔬菜和主食，告诉他每吃一口都是在给特工战甲补充能量，吃饱了才有力气打败坏蛋。',
    recommendedAgent: 'max',
  },
  {
    id: 'tidy',
    label: '收拾玩具',
    emoji: '🧸',
    shortDesc: '特工基地大整理',
    instruction:
      '请他当基地小指挥官，把地上的玩具和绘本送回各自的“秘密基地”收纳箱里，比一比谁收拾得又快又整齐。',
    recommendedAgent: 'sammy',
  },
  {
    id: 'sleep',
    label: '按时睡觉',
    emoji: '🌙',
    shortDesc: '进入夜间充能模式',
    instruction:
      '晚上该睡觉啦，用轻柔安心的语气告诉他，所有迷你特工队队员晚上都要乖乖盖好被子闭上眼睛充能，明天才能继续执行任务。',
    recommendedAgent: 'lucy',
  },
  {
    id: 'calm',
    label: '不要发脾气',
    emoji: '🌈',
    shortDesc: '深呼吸变回冷静小英雄',
    instruction:
      '他现在有点生气或者快要发脾气啦！请先温柔共情不要指责他，告诉他真正的迷你特工遇到不开心时，会一起做三次“特工超级深呼吸”，把肚子里的喷火小怪兽吹跑，冷静下来好好说出自己的想法才是最酷的小英雄。',
    recommendedAgent: 'lucy',
  },
  {
    id: 'praise',
    label: '特别表扬',
    emoji: '🏆',
    shortDesc: '总部收到超棒战报',
    instruction:
      '特工总部刚收到表扬信，听说他今天表现超级勇敢乖巧！请热情地夸奖他，颁给他一枚想象中的 M-03G 超级能量勋章。',
    recommendedAgent: 'lucy',
  },
];
