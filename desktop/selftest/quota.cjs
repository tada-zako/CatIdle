const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { spawn } = require('node:child_process')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// 只在临时冒烟实例中作为本地 App Server 替身，标准流使用正式协议，测试控制走独立管道
function mockServer() {
  const reader = require('node:readline').createInterface({ input: process.stdin })
  reader.on('line', (line) => process.send(JSON.parse(line)))
  reader.on('close', () => process.exit(0))
  process.on('disconnect', () => process.exit(0))
  process.on('message', (value) => process.stdout.write(JSON.stringify(value) + '\n'))
}
async function until(check, label) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return
    await wait(40)
  }
  assert.fail(label)
}

module.exports = async function ({
  win,
  fixture,
  ui,
  run,
  noticeText,
  press,
  click,
  shot,
  capture,
  data,
  foreground,
}) {
  const { guard, prefs } = fixture
  const packets = [],
    children = []
  const edge = Math.floor(Date.now() / 1000) + 86400
  const week = (usedPercent, resetsAt = edge) => ({
    windowDurationMins: 10080,
    usedPercent,
    resetsAt,
  })
  const short = { windowDurationMins: 300, usedPercent: 95, resetsAt: edge }
  const limits = (primary, secondary = short, limitId = 'codex') => ({
    rateLimits: { primary, secondary, limitId },
  })
  const mixed = (used) => ({
    rateLimits: limits(week(99)).rateLimits,
    rateLimitsByLimitId: {
      codex: { limitId: 'codex', primary: short, secondary: week(used) },
      other: { limitId: 'other', primary: week(100) },
    },
  })
  let account = 'a',
    snapshot = mixed(69)
  const child = () => children.at(-1)
  const push = (params) => child().send({ method: 'account/rateLimits/updated', params })
  const change = (name, value) => {
    account = name
    snapshot = value
    child().send({ method: 'account/updated', params: { authMode: 'chatgpt' } })
  }
  const view = () => guard.view()
  const reads = () => packets.filter((p) => p.method === 'account/rateLimits/read').length
  const marked = () => run("document.querySelector('#markers').innerText.includes('周额度')")
  const title = () => ui("document.getElementById('remaining').textContent")
  const text = () =>
    run(
      "document.querySelector('#notice').hidden?'':document.querySelector('#notice .message').textContent",
    )
  const receipt = path.join(data, 'quota.json')
  const shotGuard = async (name) => {
    await ui(
      `document.querySelector('main').scrollTop=0
      document.getElementById('path').textContent='D:/Demo/test project'
      document.querySelectorAll('#list .folder > span:first-of-type small').forEach(label=>label.textContent='D:/Demo/test project')`,
    )
    await shot(name)
  }
  fixture.quotaServer(() => {
    const proc = spawn(process.execPath, ['-e', '(' + mockServer.toString() + ')()'], {
      cwd: data,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore', 'ipc'],
      env: {
        ELECTRON_RUN_AS_NODE: '1',
        SystemRoot: process.env.SystemRoot,
        USERPROFILE: data,
        HOME: data,
        APPDATA: data,
        LOCALAPPDATA: data,
        TMP: data,
        TEMP: data,
      },
    })
    children.push(proc)
    proc.on('message', (msg) => {
      packets.push(msg)
      if (!proc.connected || proc.killed || msg.id == null) return
      const result =
        msg.method === 'initialize'
          ? { userAgent: 'test' }
          : msg.method === 'account/read'
            ? { account: { type: 'chatgpt', email: account + '@example.invalid', planType: 'pro' } }
            : snapshot
      proc.send({ id: msg.id, result })
    })
    return proc
  })
  const original = (await ui('window.preferences.history()')).rows
  const count = () => JSON.parse(fs.readFileSync(receipt, 'utf8')).markers.length
  try {
    assert.equal(prefs.get().quota, false)
    assert.equal(view().enabled, false)
    await click('next')
    await click('adopt')
    const saved = await noticeText()
    assert.match(saved, /已暂存，未发送/)
    const active = foreground()
    assert.ok(active && !win.isFocused())
    await press('nav [data-panel=pet]')
    if (prefs.get().llm) await press('#llm')
    await press('nav [data-panel=roots]')
    await press('#quota')
    assert.equal(children.length, 0)
    await press('#apply')
    assert.equal(prefs.get().llm, false)
    await until(async () => /31%/.test(await title()), '未读到周窗口')
    assert.equal(view().reset, edge * 1000)
    assert.equal(await marked(), false)
    assert.deepEqual(
      packets.map((p) => p.method),
      ['initialize', 'initialized', 'account/read', 'account/rateLimits/read'],
    )
    assert.deepEqual(packets[2].params, { refreshToken: false })
    assert.equal(reads(), 1)
    const remaining = [view().remaining]
    snapshot = limits(week(70))
    await press('#refreshQuota')
    await until(marked, '手动刷新未触发安静提示')
    assert.equal(reads(), 2)
    assert.match(await title(), /30%/)
    remaining.push(view().remaining)
    assert.equal(await noticeText(), saved)
    assert.equal(fs.existsSync(receipt), false)
    await shotGuard('quota')
    await capture(win, 'quota-held')
    push(limits(week(100), short, 'other'))
    push(limits(week(72)))
    await until(() => view().remaining === 28, '未处理更新')
    remaining.push(view().remaining)
    const sampleAt = view().at
    await wait(15)
    push(limits(week(72)))
    await until(() => view().at > sampleAt, '缺少重复推送的刷新时间')
    remaining.push(view().remaining)
    assert.deepEqual(remaining, [31, 30, 28, 28])
    push(limits(week(69)))
    await until(async () => !(await marked()), '额度恢复后未撤销')
    push(limits(week(72)))
    await until(marked, '第二次到达阈值未合并')
    change('b', mixed(69))
    await until(async () => view().remaining === 31 && !(await marked()), '切换账号旧提醒未消失')
    assert.equal(reads(), 3)
    snapshot = limits(short, null)
    push(snapshot)
    await until(() => reads() === 4 && !view().busy && !view().valid, '无周窗口未核验')
    assert.match(await title(), /暂不可用/)
    assert.equal(await marked(), false)
    await shotGuard('quota-unknown')
    push(limits(week(71)))
    await until(marked, '未恢复有效推送')
    push(limits(week(80, edge - 90000)))
    await until(async () => !view().valid && !(await marked()), '重置后旧提醒仍可见')
    await until(() => reads() === 5 && !view().busy, '未合并读取')
    snapshot = limits(week(70))
    push(snapshot)
    await until(marked, '低额度未排队')
    assert.equal(await noticeText(), saved)
    assert.equal(foreground(), active)
    await click('close')
    await until(
      async () => /30%/.test(await text()) && fs.existsSync(receipt),
      '提醒没有在空档展示并登记',
    )
    await capture(win, 'quota-alert')
    assert.equal(count(), 1)
    assert.ok(!win.isFocused())
    assert.equal(foreground(), active)
    await click('close')
    snapshot = mixed(72)
    push(snapshot)
    push(snapshot)
    await until(() => view().remaining === 28, '低读数未更新')
    assert.equal(await text(), '')
    assert.equal(await marked(), false)
    guard.suspend()
    guard.start()
    await until(() => reads() === 6 && view().valid, '恢复后未重新连接')
    assert.equal(await text(), '')
    assert.equal(count(), 1)
    child().kill()
    await until(() => !view().valid, '连接断开未标记')
    await press('#refreshQuota')
    await until(() => reads() === 7 && view().valid, '断线后无法刷新')
    assert.equal(await text(), '')
    change('c', limits(week(75, null)))
    await until(async () => /25%/.test(await text()), '首次低读数未提醒')
    assert.match(await ui("document.getElementById('quotaReset').textContent"), /未知/)
    await click('close')
    push(limits(week(79, null)))
    await until(() => view().remaining === 21, '未知重置推送丢失')
    assert.equal(await text(), '')
    assert.equal(count(), 1)
    await press('#quota')
    await press('#apply')
    assert.equal(prefs.get().quota, false)
    assert.equal(view().enabled, false)
    const total = reads()
    assert.equal(total, 8)
    await ui('window.preferences.refreshQuota()')
    await until(
      () => children.every((p) => p.exitCode != null || p.signalCode != null),
      '读取子进程未退出',
    )
    assert.equal(reads(), total)
    assert.equal(await text(), '')
    assert.deepEqual((await ui('window.preferences.history()')).rows, original)
    assert.doesNotMatch(fs.readFileSync(receipt, 'utf8'), /example|planType|email|remaining/)
    assert.ok(
      packets.every((p) =>
        ['initialize', 'initialized', 'account/read', 'account/rateLimits/read'].includes(p.method),
      ),
    )
    const report = {
      connections: children.length,
      reads: total,
      requests: packets.map((p) => p.method),
      remaining,
      sameWeek: count(),
      saved: true,
      focus: true,
      closed: true,
    }
    console.log('Quota mock', report.connections, report.reads)
    return report
  } finally {
    guard.set(false)
    for (const proc of children) if (proc.exitCode == null && !proc.killed) proc.kill()
  }
}
