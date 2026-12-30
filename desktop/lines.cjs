const choices = {
  idle: [
    '陪我伸个懒腰？我负责把爪子伸到最远。',
    '嘘，刚才有颗小星星掉在我头发里了。',
    '我先在这里趴一会儿，给你留点安静。',
  ],
  greeting: ['来啦。桌角给我留个位置就好。', '又见面啦，今天也一起慢慢来。'],
  hello: ['嗨，桌角这边，在等你呢！', '来啦来啦，今天也给我留个位子呀。'],
  love: ['突然这么直白……我的耳朵都红了。', '那我也偷偷喜欢你一点点。比昨天多一点点。'],
  bonk: ['呜哇，怎么拿我的脑袋试手感！', '这里是猫猫脑袋，不是门铃呀。'],
  bye: ['回头见，我在这儿守着桌角。', '好啦，去忙吧。下回见！'],
}
function lines(rng = Math.random) {
  const last = new Map()
  return (action, variants = choices[action], recent = [], period) => {
    const current = recent.at(-1)
    const lastEvent = recent.at(action === 'hello' ? -2 : -1)
    if (action === 'bonk' && current?.count === 2)
      variants = ['第二下！我可记着呢。', '怎么又敲，第二下也算数哦。']
    if (action === 'bonk' && current?.count >= 3) {
      const count = current.count === 3 ? '三' : current.count
      variants = [
        '都敲' + count + '下了，再敲我要收摸头补偿啦！',
        '第' + count + '下！我的耳朵可要抗议了。',
      ]
    }
    if (
      ['hello', 'idle'].includes(action) &&
      lastEvent?.type === 'complete' &&
      lastEvent.secondsAgo < 3600
    )
      variants = ['刚划掉一件事，给你一颗小星星！', '便签又完成一件，今天的小胜利我记住啦。']
    if (action === 'greeting' && period) {
      const greetings = {
        深夜: ['夜深啦，我把声音放轻一点。', '这么晚啦，我陪你安静坐一会儿。'],
        早晨: ['早呀！我的耳朵已经醒了，尾巴还没。', '早安，今天也把桌角留给我吧。'],
        中午: ['中午好，我的肚子已经先打招呼了。', '午安，歇一会儿再继续呀。'],
        下午: ['下午好，来桌角和我碰个爪！', '下午啦，分你一点我的好心情。'],
        晚上: ['晚上好，桌角的小星星值班啦。', '晚上好呀，今天也辛苦啦。'],
      }
      variants = greetings[period] ?? variants
    }
    const picks = variants.filter((v) => v !== last.get(action))
    const text = picks[Math.floor(rng() * picks.length)] ?? variants[0]
    last.set(action, text)
    return { mode: 'bubble', beats: [{ text, cue: 'none' }], suggestions: [] }
  }
}
const events = {
  hello: '你好',
  love: '示爱',
  bonk: '敲头',
  bye: '拜拜',
  complete: '完成便签',
  tap: '轻点',
  stroke: '摸头',
  drag: '拖动',
}
function moments(now = Date.now, limit = 12) {
  let items = [],
    byeAt
  return {
    add(type) {
      if (!Object.hasOwn(events, type)) return
      const at = now()
      const previous = items.at(-1)
      const item = { type, event: events[type], at }
      if (type === 'bonk')
        item.count =
          previous?.type === type && at - previous.at >= 0 && at - previous.at < 120000
            ? previous.count + 1
            : 1
      if (type === 'bye') byeAt = at
      items.push(item)
      items = items.slice(-limit)
      return { ...item }
    },
    resting: () => byeAt != null && now() >= byeAt && now() - byeAt < 900000,
    view: () =>
      items.map((m) => ({ ...m, secondsAgo: Math.max(0, Math.floor((now() - m.at) / 1000)) })),
    clear() {
      items = []
      byeAt = undefined
    },
  }
}
module.exports = { lines, moments }
