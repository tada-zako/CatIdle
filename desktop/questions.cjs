// 槽位绑定主进程已核实的项目、线程和轮次状态。每轮只能交付一次
function questions({ now = Date.now, ttl = 7200000, capacity = 32, grace = 300 } = {}) {
  const slots = new Map()
  const waiting = new Map()
  function forget(state) {
    const slot = slots.get(state)
    if (!slot) return
    clearTimeout(slot.timer)
    state.controller.signal.removeEventListener('abort', slot.forget)
    slots.delete(state)
  }
  function submit(state, value) {
    if (waiting.has(state)) {
      waiting.get(state)(value)
      return
    }
    if (!value || state.stopped || state.controller.signal.aborted || slots.has(state)) return
    if (slots.size >= capacity) forget(slots.keys().next().value)
    const item = { value, until: now() + ttl, forget: () => forget(state) }
    slots.set(state, item)
    state.controller.signal.addEventListener('abort', item.forget, { once: true })
    item.timer = setTimeout(item.forget, ttl)
    item.timer.unref?.()
  }
  function take(state, allowed) {
    const slot = slots.get(state)
    forget(state)
    if (!allowed || state.controller.signal.aborted) return
    if (slot) return now() < slot.until ? slot.value : undefined
    if (state.prompted || !grace) return
    return new Promise((resolve) => {
      const signal = state.controller.signal
      const stop = () => finish()
      const timer = setTimeout(stop, grace)
      function finish(value) {
        if (!waiting.delete(state)) return
        signal.removeEventListener('abort', stop)
        clearTimeout(timer)
        resolve(value)
      }
      waiting.set(state, finish)
      signal.addEventListener('abort', stop, { once: true })
    })
  }
  return { take, submit, waiting: (state) => waiting.has(state) }
}
module.exports = { questions }
