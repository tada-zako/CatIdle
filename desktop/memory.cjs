const { randomUUID } = require('node:crypto')
const { localStore, problem } = require('./store.cjs')
const { clean } = require('./privacy.cjs')

const limits = { summaries: 30, history: 3, notes: 50, recall: 4 }
const identifier = (s) => typeof s === 'string' && /^[a-z0-9_-]{1,100}$/i.test(s)
function acceptable(text, summary = false) {
  return (
    typeof text === 'string' &&
    text.trim() &&
    Array.from(text).length <= (summary ? 325 : 120) &&
    !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(summary ? text.replaceAll('\n', '') : text)
  )
}
function validate(data) {
  if (data?.version !== 1 || !Array.isArray(data.summaries) || !Array.isArray(data.notes))
    throw Error('Invalid memory file')
  const ids = new Set()
  for (const key of ['summaries', 'notes']) {
    for (const item of data[key]) {
      const { id, at, rootId, service, roots, prompts, usedTodoText, edited } = item
      const summary = key === 'summaries'
      if (
        !identifier(id) ||
        ids.has(id) ||
        !Number.isSafeInteger(at) ||
        !Number.isFinite(new Date(at).getTime()) ||
        !identifier(service) ||
        !Array.isArray(roots) ||
        !roots.every(identifier) ||
        !Array.isArray(prompts) ||
        !prompts.every((r) => roots.includes(r)) ||
        typeof usedTodoText !== 'boolean' ||
        typeof edited !== 'boolean' ||
        (!rootId ? summary : !identifier(rootId) || !roots.includes(rootId)) ||
        !acceptable(summary ? item.summary : item.text, summary) ||
        (!summary && !['preference', 'milestone'].includes(item.kind))
      )
        throw Error('Invalid memory record')
      ids.add(id)
    }
  }
}
function topic(text) {
  for (const [name, match] of [
    ['称呼', /叫我|称我|称呼|叫他|叫她/],
    ['顺序', /结论|先讲|先听|先说|先看/],
    ['语气', /语气|口吻|嘴硬/],
    ['详略', /精简|简短|详细|详略/],
    ['语言', /中文|英语|法语|日语|英文/],
    ['语尾', /带喵|口癖|句尾/],
  ])
    if (match.test(text)) return name
  return undefined
}
// 摘录连续原话也可能截掉否定、过去式和条件，连同前后语境一起核对
function supported(text, candidate, pref) {
  if (typeof text !== 'string') return false
  return text.split(/[。！；;\r\n]/).some((sentence) => {
    const at = sentence.indexOf(candidate)
    if (at < 0 || /[？?]|说法有误|并不属实|并非事实|记错|猜测|假设/.test(sentence)) return false
    const earlier = sentence.slice(0, at).split(/[，,]/).at(-1)
    if (/(?:不|没|不再|并非|并非真的|从未|不要|反对|拒绝|并没有)\s*$/.test(earlier)) return false
    if (/以前|当时|从前|曾经|过去|之前/.test(earlier)) return false
    if (
      !pref &&
      /计划|预计|希望|准备|将要|如果|假如|尚未|未完成|还未|尚无|没有|取消|失败|待定|推迟|延期/.test(
        sentence,
      )
    )
      return false
    return true
  })
}
// 只采纳本轮可核对的长期信息，近期动作永远留在内存
function extracted(value, data, key) {
  const result = {}
  for (const kind of ['preference', 'milestone']) {
    const s = value?.[kind]
    if (
      !acceptable(s) ||
      s !== clean(s, key) ||
      /刚才|刚刚|敲头|摸头|拜拜|今天|明天|这次|本轮|临时|密钥|凭据|\[路径\]|已隐去/.test(s)
    )
      continue
    const pref = kind === 'preference'
    if (
      pref
        ? !/偏好|喜欢|习惯|叫我|称呼|总是|希望|优先|先听|先讲|先说|讨厌/.test(s)
        : !/首次|第一次|生日|纪念|发布|上线|里程碑|达成|完成了/.test(s)
    )
      continue
    // 提醒的标题不是用户对偏好的声明，不能摘录进日常记忆
    const evidence = [data.persona, data.final, pref ? data.question : undefined]
    const candidate = s.trim().replace(/[。.!！]$/, '')
    if (
      Array.from(candidate).length < 4 ||
      !evidence.some((text) => supported(text, candidate, pref))
    )
      continue
    result[kind] = s.trim()
  }
  return result
}
function memory({
  data,
  config,
  recent,
  notify = () => {},
  now = Date.now,
  write,
  capacity = limits,
}) {
  const db = localStore(
    data,
    'memory.json',
    { version: 1, summaries: [], notes: [] },
    validate,
    write,
  )
  let epoch = 0,
    revision = 0
  const service = () => config().serviceId || 'local'
  const project = (id) => config().projects.find((p) => p.id === id)
  function eligible(item) {
    if (item.service !== service()) return false
    if (item.usedTodoText && !config().todoText) return false
    return item.roots.every((id) => {
      const p = project(id)
      return p?.enabled && p.share && (!item.prompts.includes(id) || p.prompt)
    })
  }
  function snapshot({ source, rootId, question }) {
    const codex = source === 'codex'
    const p = codex ? project(rootId) : null
    const { summaries, notes } = db.get()
    const same = codex && p?.enabled && p.share
    const prior = same
      ? summaries.filter((v) => v.rootId === rootId && eligible(v)).slice(-capacity.history)
      : []
    const candidates =
      same || source === 'idle' || source === 'greeting'
        ? notes.filter(
            (n) =>
              eligible(n) &&
              (same
                ? !n.usedTodoText && (n.rootId === rootId || (!n.rootId && n.kind === 'preference'))
                : !n.rootId),
          )
        : []
    const chosen = candidates
      .sort((a, b) => Number(a.edited) - Number(b.edited) || a.at - b.at)
      .slice(-capacity.recall)
    const used = [...prior, ...chosen]
    const roots = new Set(used.flatMap((v) => v.roots)),
      prompts = new Set(used.flatMap((v) => v.prompts))
    if (same) {
      roots.add(rootId)
      if (question && p.prompt) prompts.add(rootId)
    }
    const usedTodoText =
      (source === 'reminder' && config().todoText) || used.some((v) => v.usedTodoText)
    return {
      ticket: {
        epoch,
        source,
        rootId,
        service: service(),
        roots: [...roots],
        prompts: [...prompts],
        usedTodoText: !!usedTodoText,
      },
      moments: ['wheel', 'idle'].includes(source) ? recent.view() : [],
      summaries: prior.map((v) => v.summary),
      notes: chosen.map((v) => v.text),
    }
  }
  function valid(ticket) {
    if (!ticket || ticket.epoch !== epoch || !eligible(ticket)) return false
    if (ticket.source === 'codex') return ticket.roots.includes(ticket.rootId)
    return !!config().llm
  }
  function cap(entries, rootId, max) {
    let excess = entries.filter((v) => v.rootId === rootId).length - max
    return entries.filter((v) => v.rootId !== rootId || excess-- <= 0)
  }
  function persist(next, manual) {
    try {
      db.commit(next)
      revision++
      if (manual) epoch++
    } finally {
      notify()
    }
  }
  function commit(ticket, result) {
    if (!valid(ticket) || !result?.memory || result.mode !== 'bubble') return
    const { source, rootId, service, roots, prompts, usedTodoText } = ticket
    const common = {
      at: now(),
      service,
      rootId,
      roots,
      prompts,
      usedTodoText,
      source,
      edited: false,
    }
    const next = structuredClone(db.get())
    const { summary, status } = result.memory
    let changed = false
    if (source === 'codex') {
      if (!acceptable(summary, true)) return
      next.summaries.push({ ...common, id: randomUUID(), summary, status })
      next.summaries = cap(next.summaries, rootId, capacity.summaries)
      changed = true
    }
    for (const kind of ['preference', 'milestone']) {
      const text = result.memory[kind]
      if (!acceptable(text)) continue
      const entry = { ...common, id: randomUUID(), kind, text, topic: topic(text) }
      const same = (v) =>
        v.rootId === rootId &&
        v.kind === kind &&
        eligible(v) &&
        (kind === 'preference'
          ? v.text === text ||
            (entry.topic && (v.topic === entry.topic || topic(v.text) === entry.topic))
          : v.text === text)
      if (next.notes.some((v) => same(v) && (v.edited || v.text === text))) continue
      next.notes = next.notes.filter((v) => !same(v))
      next.notes.push(entry)
      next.notes = cap(next.notes, rootId, capacity.notes)
      changed = true
    }
    if (changed)
      try {
        persist(next, false)
      } catch {}
  }
  function view() {
    const rows = (items) =>
      items.map(({ roots, prompts, service, ...entry }) => ({
        ...entry,
        usedPrompt: !!prompts.length,
        active: eligible({ roots, prompts, service, ...entry }),
      }))
    const { summaries, notes } = db.get()
    return {
      ...db.status(),
      revision,
      recent: recent.view(),
      summaries: rows(summaries),
      notes: rows(notes),
    }
  }
  function change({ op, layer, rootId, id, text, version }) {
    if (op === 'reload') {
      db.reload()
      epoch++
      revision++
      notify()
      return
    }
    if (revision !== version) throw problem('记忆有变化，请重新查看后再操作。')
    if (layer === 'recent' && op === 'clear') {
      recent.clear()
      revision++
      epoch++
      notify()
      return
    }
    if (!['summaries', 'notes'].includes(layer)) throw problem('请选择记忆范围。')
    const next = structuredClone(db.get())
    const summary = layer === 'summaries'
    if (op === 'add' && !summary && rootId === undefined) {
      if (!acceptable(text)) throw problem('请写一行 1～120 字的偏好。')
      next.notes.push({
        id: randomUUID(),
        at: now(),
        text: text.trim(),
        kind: 'preference',
        topic: topic(text.trim()),
        source: 'manual',
        edited: true,
        service: service(),
        roots: [],
        prompts: [],
        usedTodoText: false,
      })
      next.notes = cap(next.notes, undefined, capacity.notes)
    } else if (op === 'clear') {
      next[layer] = next[layer].filter((v) => v.rootId !== rootId)
    } else {
      const entry = next[layer].find((v) => v.id === id && v.rootId === rootId)
      if (!entry) throw problem('找不到这条记忆。')
      if (op === 'delete') next[layer] = next[layer].filter((v) => v !== entry)
      else if (op === 'promote' && rootId && entry.kind === 'preference' && !summary) {
        delete entry.rootId
        entry.edited = true
        entry.promotedFrom = rootId
        next.notes = cap(
          [...next.notes.filter((v) => v !== entry), entry],
          undefined,
          capacity.notes,
        )
      } else if (op === 'edit' && acceptable(text, summary)) {
        entry[summary ? 'summary' : 'text'] = text
        entry.edited = true
      } else throw problem(summary ? '请保留 1～325 字的总结。' : '请写一行 1～120 字的记忆。')
    }
    persist(next, true)
  }
  return { view, snapshot, commit, valid, change }
}
module.exports = { memory, limits, extracted }
