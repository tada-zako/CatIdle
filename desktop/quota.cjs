const { createHash, randomUUID } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { atomic } = require('./hooks.cjs')
const { quotaClient } = require('./quota-client.cjs')
const WEEK = 7 * 24 * 60
const POLL = 5 * 60 * 1000
const TTL = 15 * 60 * 1000
const DEFAULT_THRESHOLD = 30

// 多额度视图的键能确认归属，旧版单项必须明确声明 limitId
function weekly(snapshot, now = Date.now(), push = false) {
  const all = snapshot?.rateLimitsByLimitId
  const mapped = all != null && Object.hasOwn(all, 'codex')
  const item = mapped ? all.codex : snapshot?.rateLimits
  if (
    (all && !mapped && Object.keys(all).length) ||
    (!mapped && item?.limitId !== 'codex') ||
    (mapped && item?.limitId != null && item.limitId !== 'codex')
  ) {
    const other = !mapped && ((all && Object.keys(all).length > 0) || !!item?.limitId)
    return { reason: '没有可确认的 Codex 额度项', ignore: push && other }
  }
  const windows = [item?.primary, item?.secondary].filter((w) => w?.windowDurationMins === WEEK)
  if (windows.length !== 1) {
    const partial =
      push &&
      item &&
      !windows.length &&
      (!Object.hasOwn(item, 'primary') || !Object.hasOwn(item, 'secondary'))
    return {
      reason: windows.length ? '匹配到多个周窗口' : '未找到明确的一周窗口',
      partial: !!partial,
    }
  }
  const { usedPercent, resetsAt } = windows[0]
  if (!Number.isFinite(usedPercent) || usedPercent < 0 || usedPercent > 100)
    return { reason: '已用比例无效' }
  if (
    resetsAt != null &&
    (!Number.isSafeInteger(resetsAt) || resetsAt < 0 || resetsAt > 8640000000000)
  )
    return { reason: '重置时间无效' }
  const reset = resetsAt == null ? null : resetsAt * 1000
  if (reset != null && reset <= now) return { reason: '已到重置时间，等待读取新周期' }
  return { remaining: 100 - usedPercent, reset, at: now }
}

function identity(account) {
  if (!account) return { reason: '本机 Codex 尚未登录' }
  if (account.type !== 'chatgpt') return { reason: '当前登录方式不提供 ChatGPT 周额度' }
  const id = typeof account.accountId === 'string' && account.accountId.trim()
  const email = typeof account.email === 'string' && account.email.trim().toLowerCase()
  if (id) return { key: 'id/' + id }
  if (email && /^[^\s@]+@[^\s@]+$/.test(email)) return { key: 'mail/' + email }
  return { reason: '无法确认当前 Codex 账号' }
}

// 只落盘周期去重值和失效时间，不存账号、套餐或读数
function receipts(data) {
  const file = path.join(data, 'quota.json')
  let markers = [],
    warning = '',
    loaded = false
  function load() {
    if (loaded) return
    loaded = true
    try {
      const value = JSON.parse(fs.readFileSync(file, 'utf8'))
      if (
        value.version !== 1 ||
        !Array.isArray(value.markers) ||
        !value.markers.every((m) => /^[a-f0-9]{64}$/.test(m?.tag) && Number.isSafeInteger(m.until))
      )
        throw Error()
      markers = value.markers.map(({ tag, until }) => ({ tag, until }))
    } catch (error) {
      if (error.code !== 'ENOENT') warning = '去重文件无法读取，已保留原件，本次运行内去重'
    }
  }
  return {
    has(tag) {
      load()
      return markers.some((m) => m.tag === tag)
    },
    add(tag, until, time) {
      load()
      markers = markers.filter((m) => m.until > time && m.tag !== tag)
      markers.push({ tag, until })
      if (warning) return
      try {
        atomic(file, { version: 1, markers })
      } catch {
        warning = '去重标记未能保存，本次运行内去重'
      }
    },
    warning: () => warning,
  }
}

function quota({
  data,
  deck,
  notify = () => {},
  now = Date.now,
  start,
  connect = quotaClient,
  timeout,
}) {
  const saved = receipts(data)
  let threshold = DEFAULT_THRESHOLD
  let enabled = false,
    ready = false,
    disposed = false
  let session,
    owner,
    last,
    problem = '',
    alarm,
    cycle
  let poll,
    expiry,
    backoff = 5000
  const running = () => enabled && ready && !disposed
  function stale() {
    if (!last) return ''
    const t = now()
    if (last.reset !== null && last.reset <= t) return '已到重置时间，等待读取新周期'
    if (t - last.at >= TTL || t < last.at) return '读数已过期，等待刷新'
    return ''
  }
  function view() {
    const reason = stale() || problem
    return {
      enabled,
      busy: !!session?.busy,
      valid: !!last && running() && !reason,
      reason,
      warning: enabled ? saved.warning() : '',
      ...(last ?? {}),
    }
  }
  function signal() {
    notify(view())
  }
  function withdraw() {
    const id = alarm?.id
    alarm = undefined
    if (id) deck.withdraw(id)
  }
  function forget() {
    owner = undefined
    cycle = last = undefined
    clearTimeout(expiry)
    withdraw()
  }
  function invalid(reason) {
    problem = reason
    withdraw()
    signal()
  }
  function offer() {
    if (last.remaining > threshold) return withdraw()
    const { reset, remaining } = last
    if (!cycle || cycle.owner !== owner || cycle.reset !== reset) {
      const tag =
        reset === null
          ? null
          : createHash('sha256')
              // 保持旧版回执的标识不变，调整提醒线不重复提醒
              .update(JSON.stringify([owner, 'codex', reset, DEFAULT_THRESHOLD]))
              .digest('hex')
      cycle = { owner, reset, tag }
    }
    const c = cycle,
      current = session
    if (c.tag) {
      if (saved.has(c.tag)) {
        current.seen.set(owner, reset)
        return
      }
      // 上一份读数缺重置时间，首次补全时沿用本连接已经显示的提醒
      if (current.seen.get(owner) === null) {
        saved.add(c.tag, reset, now())
        current.seen.set(owner, reset)
        return
      }
    } else if (current.seen.has(owner)) return
    if (alarm?.cycle === c && alarm.remaining === remaining) return
    const job = { id: randomUUID(), remaining, cycle: c }
    alarm = job
    const valid = () =>
      alarm === job &&
      session === current &&
      view().valid &&
      cycle === c &&
      last.remaining === remaining
    const percent = Number(remaining.toFixed(2))
    deck.offer({
      kind: 'quota',
      id: job.id,
      valid,
      result: {
        mode: 'bubble',
        beats: [{ text: '老板，这周的 Codex 额度还剩 ' + percent + '% 啦！', cue: 'peek' }],
        suggestions: [],
      },
      onShown() {
        if (!valid()) return
        job.shown = true
        if (c.tag) saved.add(c.tag, reset, now())
        current.seen.set(owner, reset)
        signal()
      },
      onClose() {
        if (alarm === job) alarm = undefined
      },
    })
  }
  function accept(value) {
    clearTimeout(expiry)
    if (value.reason) return invalid(value.reason)
    if (last?.reset !== value.reset) {
      withdraw()
      cycle = undefined
    } else if (alarm && last.remaining !== value.remaining && !alarm.shown) withdraw()
    problem = ''
    last = value
    const end = Math.min(value.at + TTL, value.reset ?? Infinity)
    expiry = setTimeout(
      () => {
        if (last !== value || !running()) return
        invalid(stale() || '等待刷新')
        refresh()
      },
      Math.max(1, end - now()),
    )
    offer()
    signal()
  }
  function later(delay) {
    clearTimeout(poll)
    if (running()) poll = setTimeout(refresh, delay)
  }
  function disconnect() {
    const old = session
    session = undefined
    clearTimeout(poll)
    clearTimeout(expiry)
    withdraw()
    old?.client?.close()
  }
  function lost(reason) {
    disconnect()
    invalid(reason)
    later(backoff)
    backoff = Math.min(POLL, backoff * 2)
  }
  function update(s, method, params) {
    if (s !== session || !running()) return
    if (method === 'account/updated') {
      s.revision++
      s.verified = false
      forget()
      invalid('正在核对本机 Codex 账号')
      if (s.busy) s.again = true
      else later(0)
      return
    }
    if (method !== 'account/rateLimits/updated' || !s.verified || !owner) return
    const value = weekly(params, now(), true)
    if (value.ignore) return
    if (value.reason) {
      if (!value.partial) invalid(value.reason)
      // 推送可以只含短窗，合并一次快照刷新，不用短窗冲掉周读数
      if (!s.busy && !s.merging) {
        s.merging = true
        later(150)
      }
      return
    }
    s.revision++
    accept(value)
  }
  async function refresh() {
    if (!running() || session?.busy) return
    clearTimeout(poll)
    const s = (session ??= { revision: 0, seen: new Map() })
    s.busy = true
    s.merging = false
    signal()
    const version = s.revision
    const current = () => s === session && s.revision === version && running()
    try {
      if (!s.client) {
        s.client = connect({
          start,
          timeout,
          update: (...args) => update(s, ...args),
          disconnected: (reason) => {
            if (s === session) lost(reason)
          },
        })
        await s.client.initialize()
        s.initialized = true
      }
      if (!current()) return
      s.verified = false
      const account = identity(await s.client.account())
      if (!current()) return
      if (owner !== account.key) forget()
      if (!account.key) {
        s.verified = false
        invalid(account.reason)
        return
      }
      owner = account.key
      s.verified = true
      const result = await s.client.limits()
      if (!current()) return
      backoff = 5000
      accept(weekly(result, now()))
    } catch (error) {
      if (s !== session || (s.initialized && !current())) return
      const message = error.unsupported
        ? '本机 Codex 暂不支持此接口，请检查版本'
        : s.initialized
          ? '读取失败，请检查本机登录状态或网络'
          : '无法连接本机 Codex，请检查安装或版本'
      lost(message)
    } finally {
      if (s === session) {
        s.busy = false
        signal()
        later(s.again ? 0 : POLL)
        s.again = false
      }
    }
  }
  return {
    view,
    refresh,
    set(value, limit = DEFAULT_THRESHOLD) {
      if (disposed || (enabled === value && threshold === limit)) return
      threshold = limit
      if (enabled === value) {
        if (view().valid) offer()
        signal()
        return
      }
      enabled = value
      if (!enabled) {
        disconnect()
        forget()
        problem = ''
        backoff = 5000
      } else refresh()
      signal()
    },
    start() {
      if (ready || disposed) return
      ready = true
      refresh()
    },
    suspend() {
      ready = false
      disconnect()
      if (enabled) invalid('已暂停，唤醒后重新读取')
    },
    dispose() {
      disposed = true
      enabled = false
      disconnect()
      forget()
    },
  }
}
module.exports = { quota, weekly }
