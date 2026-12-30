const { createHash, randomUUID } = require('node:crypto')
const path = require('node:path')

const tag = (value) => createHash('sha256').update(value).digest('hex').slice(0, 6)
function safeLabel(value, project = false) {
  if (
    typeof value !== 'string' ||
    value.length > 64 ||
    !(project ? /^[\p{L}\p{N}_. -]+$/u : /^[a-z\d][a-z\d._:-]*$/i).test(value) ||
    /secret|credential|password|private|bearer|token|api[-_]?key|(?:^|[._-])(?:sk|pk|ghp|key|eyJ)[._-]|[a-z\d]{24}|(?:[a-f\d]{8}-){2}/i.test(
      value,
    )
  )
    return
  return value
}
const reasons = new Set([
  'local_only',
  'empty',
  'greeting',
  'model_quiet',
  'invalid_reply',
  'timeout',
  'http_error',
  'config',
  'network',
  'superseded',
  'cli_error',
])
function history(initial = true, notify = () => {}) {
  let enabled = initial,
    rows = [],
    cleared = false
  const changed = () => {
    try {
      notify()
    } catch {}
  }
  function begin({ source = 'codex', eventId, project, thread, turn, url, model, provider }) {
    if (!enabled) return
    const start = performance.now()
    let host
    try {
      host = safeLabel(new URL(url).hostname)
    } catch {}
    const row = {
      id: randomUUID(),
      at: Date.now(),
      source,
      ...(source === 'codex'
        ? {
            rootId: project.id,
            project: safeLabel(path.basename(project.path), true) || '项目',
            sessionTag: tag(thread),
            turnTag: tag(turn),
          }
        : { eventTag: tag(eventId) }),
      provider: provider === 'cli' ? 'cli' : 'api',
      host,
      model: safeLabel(model),
      phase: 'checking',
      outcome: 'pending',
    }
    rows.unshift(row)
    if (rows.length > 100) rows.pop()
    changed()
    let sent
    return (event, value) => {
      if (!rows.includes(row)) return
      if (['displayed', 'expired'].includes(event) && !row.display) {
        row.display = event
        changed()
        return
      }
      if (row.outcome !== 'pending') return
      if (event === 'context') {
        row.memories = Number.isInteger(value.memories) ? value.memories : 0
        row.question = !!value.question
        row.todoText = !!value.todoText
        return
      }
      if (event === 'api_started' || event === 'cli_started') {
        row.phase = event
        sent = performance.now()
      } else if (
        event === 'http_response' &&
        row.phase === 'api_started' &&
        Number.isInteger(value) &&
        value >= 100 &&
        value <= 599
      ) {
        row.phase = event
        row.status = value
      } else if (event === 'usage') {
        for (const [key, n] of [
          ['inputTokens', value?.prompt_tokens],
          ['outputTokens', value?.completion_tokens],
        ])
          if (Number.isSafeInteger(n) && n >= 0) row[key] = n
      } else if (['local', 'quiet', 'ready', 'failed', 'cancelled'].includes(event)) {
        if (row.phase === 'checking') row.phase = 'not_called'
        row.outcome = event
        if (reasons.has(value)) row.reason = value
        if (event === 'ready') {
          if (value.corrected) row.corrected = true
          row.beats = value.beats.length
          row.suggestions = value.suggestions.length
        }
        row.elapsedMs = Math.round(performance.now() - (sent ?? start))
      } else return
      changed()
    }
  }
  function clear(id) {
    rows = id ? rows.filter((r) => r.rootId !== id) : []
    if (!id) cleared = true
    changed()
  }
  return {
    begin,
    clear,
    set(value) {
      enabled = value
      clear()
    },
    view: () => ({ enabled, cleared, rows: rows.map((r) => ({ ...r })) }),
  }
}
module.exports = { history }
