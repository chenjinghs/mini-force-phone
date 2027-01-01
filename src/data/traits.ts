export interface ChildTraitOption {
  id: string;
  label: string;
  emoji: string;
  guidance: string;
}

export const CHILD_TRAIT_OPTIONS: ChildTraitOption[] = [
  {
    id: 'praise',
    label: '喜欢被夸奖',
    emoji: '🌟',
    guidance: '他特别喜欢正向鼓励：多用具体、真诚的夸奖和崇拜语气（夸他勇敢、聪明、速度快），绝不批评说教。',
  },
  {
    id: 'competitive',
    label: '好胜爱比赛',
    emoji: '🏁',
    guidance: '他好胜心强：可以把日常任务变成“比一比谁最快 / 挑战赛 / 倒计时闯关”，激发他的胜负欲。',
  },
  {
    id: 'gentle_negotiate',
    label: '吃软不吃硬',
    emoji: '🤝',
    guidance: '他吃软不吃硬：绝对不要用命令、催促或硬邦邦的语气！改用商量、请他帮忙或给他“二选一”自主权（例如“你是想先刷上面还是先刷下面呀？”）。',
  },
  {
    id: 'playful',
    label: '活泼爱搞怪',
    emoji: '😆',
    guidance: '他活泼爱玩闹：说话要幽默夸张、有画面感，可以先笑着顺着他开个小玩笑，再顺势把话题拉回任务。',
  },
  {
    id: 'curious',
    label: '好奇心强',
    emoji: '🔍',
    guidance: '他爱问为什么：遇到他发问时，用 5 岁孩子听得懂的趣味“特工科学小故事”耐心解答，不要敷衍。',
  },
  {
    id: 'sensitive',
    label: '慢热偏敏感',
    emoji: '💛',
    guidance: '他心思细腻偏慢热：语气一定要格外温柔、耐心、给足安全感，绝对不能吓唬、大声或催促，多说“没关系，慢慢来”。',
  },
  {
    id: 'distractible',
    label: '容易分心',
    emoji: '⚡',
    guidance: '他容易被别的事情吸引注意力：每句话更简短有力，多叫他的名字、用生动声音或“一二三出发”帮他聚焦行动。',
  },
  {
    id: 'reasonable',
    label: '爱讲道理',
    emoji: '🧠',
    guidance: '他很有主见爱讲道理：把他当成平等的“特工搭档”尊重他的想法，用简单讲理的方式说明为什么要完成这个任务。',
  },
];
