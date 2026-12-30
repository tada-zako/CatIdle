const choices = {
  hello: ['嗨，桌角这边，在等你呢！', '来啦来啦，今天也给我留个位子呀。'],
  love: ['突然这么直白……我的耳朵都红了。', '那我也偷偷喜欢你一点点。比昨天多一点点。'],
  bonk: ['呜哇，怎么拿我的脑袋试手感！', '这里是猫猫脑袋，不是门铃呀。'],
  bye: ['回头见，我在这儿守着桌角。', '好啦，去忙吧。下回见！'],
}
function lines(rng = Math.random) {
  const last = new Map()
  return (action, variants = choices[action]) => {
    const picks = variants.filter((v) => v !== last.get(action))
    const text = picks[Math.floor(rng() * picks.length)] ?? variants[0]
    last.set(action, text)
    return { mode: 'bubble', beats: [{ text, cue: 'none' }], suggestions: [] }
  }
}
module.exports = { lines }
