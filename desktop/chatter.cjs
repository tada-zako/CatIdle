const { randomUUID } = require('node:crypto')
const frequency = { high: [8, 15, 0.65], medium: [20, 35, 0.5], low: [40, 70, 0.4] }
function period(at) {
  const hour = new Date(at).getHours()
  return hour < 5 ? '深夜' : hour < 11 ? '早晨' : hour < 14 ? '中午' : hour < 18 ? '下午' : '晚上'
}
function chatter({
  config,
  now = Date.now,
  random = Math.random,
  schedule = setTimeout,
  unschedule = clearTimeout,
  allowed,
  greetOnce,
  fire,
}) {
  let active = false,
    started = false,
    version = 0,
    idleTimer,
    dateTimer,
    current
  function event(source) {
    const at = now()
    fire({ source, id: randomUUID(), at, period: period(at) })
  }
  function check() {
    if (!active || !config().greet || !allowed('greeting')) return
    const date = new Date(now()).toLocaleDateString('sv-SE')
    if (config().greeted >= date) return
    try {
      if (greetOnce(date)) event('greeting')
    } catch {}
  }
  function next(generation) {
    if (!active || generation !== version || !frequency[current]) return
    const [from, to, chance] = frequency[current]
    const delay = Math.round((from + (to - from) * random()) * 60000)
    const due = now() + delay
    idleTimer = schedule(() => {
      if (!active || generation !== version) return
      const lag = now() - due
      if (lag >= 0 && lag < 60000 && allowed('idle') && random() < chance) event('idle')
      next(generation)
    }, delay)
    idleTimer?.unref?.()
  }
  function day(generation) {
    if (!active || generation !== version || !config().greet) return
    const handle = schedule(() => {
      if (generation !== version || !active || dateTimer !== handle) return
      check()
      if (dateTimer === handle) day(generation)
    }, 60000)
    dateTimer = handle
    dateTimer?.unref?.()
  }
  let greeting
  function sync() {
    if (!active) return
    const { frequency, greet } = config()
    if (current !== frequency) {
      current = frequency
      unschedule(idleTimer)
      unschedule(dateTimer)
      greeting = greet
      ++version
      next(version)
      day(version)
    } else if (greeting !== greet) {
      greeting = greet
      unschedule(dateTimer)
      dateTimer = undefined
      day(version)
    }
    check()
  }
  function suspend() {
    active = false
    ++version
    current = undefined
    unschedule(idleTimer)
    unschedule(dateTimer)
  }
  function resume() {
    if (!started || active) return
    active = true
    sync()
  }
  return {
    check,
    sync,
    suspend,
    resume,
    start() {
      if (started) return
      started = true
      resume()
    },
    dispose() {
      started = false
      suspend()
    },
  }
}
module.exports = { chatter, period, frequency }
