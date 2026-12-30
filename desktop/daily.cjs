const { actions, deadlines } = require('./context.cjs')
const { companionReply } = require('./generate.cjs')

// 每个日常事件只取一次快照，展示资格和配置变化分别判断
function daily({ deck, config, history, secret, make, context = () => ({}), remember = () => {} }) {
  const pending = new Map(),
    seen = new Set()
  const automatic = (e) => ['idle', 'greeting'].includes(e.source)
  function cancel(filter = () => true, local = false) {
    for (const job of [...pending.values()])
      if (filter(job.event, job.ticket)) {
        job.controller.abort()
        job.finish(local ? job.fallback : null)
      }
  }
  async function dispatch(event, fallback, options = {}) {
    const { source, id } = event
    if (!id || seen.has(id) || !Object.hasOwn(deadlines, source)) return
    if (source === 'wheel' && !Object.hasOwn(actions, event.action)) return
    if (source === 'reminder' && !event.items?.length) return
    if (automatic(event) && (!deck.idle() || pending.size)) return
    if (options.valid && !options.valid()) return
    seen.add(id)
    if (seen.size > 512) seen.delete(seen.values().next().value)
    cancel((e) => automatic(e) || e.source === source)
    const { url, model, persona, llm, todoText } = config()
    const cfg = { url, model, persona, llm, todoText, context: context(event) }
    const controller = new AbortController()
    const record = history?.begin({ source, eventId: id, url, model })
    const kind = source === 'wheel' ? 'interaction' : source
    const show = (result, waiting = false) => {
      const entry = {
        id,
        kind,
        record,
        result: options.decorate?.(result) ?? result,
        valid: options.valid,
        onClose: options.onClose,
        onShown: options.onShown,
        onAction: options.onAction,
        pending: waiting,
        flush: () => cancel((e) => e.id === id, true),
        single: event.items?.length === 1,
      }
      if (source === 'reminder') deck.offer(entry)
      else deck.enqueue(entry)
    }
    function finish(result) {
      if (!pending.delete(id)) return
      if (controller.signal.aborted) record?.('cancelled', 'superseded')
      if (
        !result ||
        result.mode === 'quiet' ||
        (options.valid && !options.valid()) ||
        (automatic(event) && !deck.idle())
      ) {
        record?.('expired')
        if (source === 'reminder') deck.withdraw(id)
        return
      }
      if (result !== fallback) remember(event, cfg, result)
      show(result)
    }
    pending.set(id, { event, controller, finish, fallback, ticket: cfg.context.ticket })
    if (source === 'reminder') show(fallback, true)
    try {
      const response = make
        ? await make(cfg, event, fallback, controller.signal, record)
        : await companionReply(cfg, event, fallback, controller.signal, secret, { record })
      finish(response)
    } catch {
      record?.('failed', 'invalid_reply')
      finish(fallback)
    }
    return id
  }
  return { dispatch, cancel, busy: () => pending.size > 0 }
}
module.exports = { daily }
