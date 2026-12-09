// Narrative text (plan §7.1, §7.3–7.5). Level names / notes live ONLY in src/levels/* (plan §7.2).

export const INTRO = Object.freeze([
  {
    art: 'atlas',
    lines: [
      '在一本没人记得名字的地图册里，有一页画着四片土地。',
      '它们彼此相邻——每一片，都和另外三片共享一段边界。',
    ],
    en: 'In a forgotten atlas, one page held four lands — each sharing a border with all three others.',
    // hand-placed breaks (never inside a word, no widows); joined they must equal `lines`
    rows: [
      ['在一本没人记得名字的地图册里，', '有一页画着四片土地。'],
      ['它们彼此相邻——', '每一片，都和另外三片', '共享一段边界。'],
    ],
  },
  {
    art: 'erasers',
    lines: [
      '一夜之间，擦除者从页边爬了进来。',
      '它们啃掉了颜色，边界变得模糊，四片土地再也分不清自己从哪里开始、到哪里结束。',
    ],
    en: 'Overnight the Erasers crept in from the margin. They ate the colors, and the borders blurred.',
    rows: [
      ['一夜之间，', '擦除者从页边爬了进来。'],
      ['它们啃掉了颜色，边界变得模糊，', '四片土地再也分不清自己', '从哪里开始、到哪里结束。'],
    ],
  },
  {
    art: 'nib',
    lines: [
      '制图师落下的最后一笔，成了你——小笔尖 Nib。',
      '收集散落的色晶，走到每片土地的尽头，立起测绘标，把颜色还给它。',
      '躲进折痕：站在边界上的你不属于任何区域，擦除者看不见你。',
      '若是失足，你会跌回下方那片已经上好色的土地。',
    ],
    en: 'You are Nib, the cartographer\'s last stroke. Hide in the folds; if you fall, you land in the colored land below.',
    rows: [
      ['制图师落下的最后一笔，', '成了你——小笔尖 Nib。'],
      ['收集散落的色晶，', '走到每片土地的尽头，', '立起测绘标，把颜色还给它。'],
      ['躲进折痕：', '站在边界上的你不属于任何区域，', '擦除者看不见你。'],
      ['若是失足，你会跌回下方', '那片已经上好色的土地。'],
    ],
  },
]);

export const HINTS = Object.freeze({
  door: '空格/E：躲进折痕',
  ladder: '↑↓：攀爬',
  fall: '你跌回了上一页——颜色还在，色晶也还在你兜里',
  death: '颜料没干，洒掉的色晶回到了原处',
});

export const RESULTS = Object.freeze({
  heading: (name) => `${name} 已重新上色`,
  headingEn: (nameEn) => `${nameEn} is colored again.`,
  stamps: Object.freeze(['完成', '色晶齐全', '一笔未错']),
  bonus: '颜料充足——墨水 +1',
  quick: '回到上一页的尽头',
});

export const GAME_OVER = Object.freeze({
  title: '墨水用完了……',
  line: '制图师蘸了蘸笔，又把你画了回来。',
  en: 'Out of ink… the cartographer dips the pen and draws you back.',
  button: '蘸墨重来',
});

export const PAUSE = Object.freeze({ title: '合上一会儿' });

export const ENDING = Object.freeze({
  lines: [
    '最后一道边界被重新描好。',
    '苔绿、霜蓝、麦黄、赤陶——四片土地各自找回了颜色。',
    '它们两两相邻，任何两片都不能同色；所以这一页，恰好需要全部四种颜色，一种也不能少。',
    '地图又完整了。',
    '至于是不是每一张地图，四种颜色都永远够用——那是另一本书里、另一群制图师的故事。',
    'Nib 在页边轻轻点了一下，留下一个小小的墨点：到此一游。',
  ],
  en: 'The map is whole again. These four lands, each touching the other three, needed all four colors — no fewer.',
  rows: [
    ['最后一道边界被重新描好。'],
    ['苔绿、霜蓝、麦黄、赤陶——四片土地各自找回了颜色。'],
    ['它们两两相邻，任何两片都不能同色；', '所以这一页，恰好需要全部四种颜色，一种也不能少。'],
    ['地图又完整了。'],
    ['至于是不是每一张地图，四种颜色都永远够用——', '那是另一本书里、另一群制图师的故事。'],
    ['Nib 在页边轻轻点了一下，留下一个小小的墨点：到此一游。'],
  ],
  enRows: ['The map is whole again.', 'These four lands, each touching the other three, needed all four colors — no fewer.'],
});

export const CREDITS = Object.freeze([
  'Four Color Theorem V2',
  '原作玩法 —— Four Color Theorem（V1）',
  '引擎 · 测试 · 工具 —— Codex（OpenAI）',
  '关卡 · 玩法调校 —— Antigravity（Google）',
  '美术 · 界面 · 声音 · 叙事 —— Claude（Anthropic）',
  '所有画面与声音均由代码在你的浏览器中即时绘制与合成。',
  '感谢游玩。',
]);

export const TITLE = Object.freeze({
  zh: '四色定理',
  en: 'Four Color Theorem V2',
  tagline: '一本地图册里，四片两两相邻的土地',
  menu: Object.freeze({ start: '开始', cont: '继续', select: '选关', mute: '静音', unmute: '声音' }),
  pressKey: '按任意键 / 点击 开始',
});
