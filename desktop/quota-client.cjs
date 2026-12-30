const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const os = require('node:os')

function launch() {
  return spawn('codex.exe', ['app-server'], {
    cwd: os.homedir(),
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'ignore'],
  })
}

// 独占标准输入输出，只向上层暴露握手和两种读取，外部错误正文不传到界面
function quotaClient({ start = launch, update, disconnected, timeout = 8000 }) {
  const child = start()
  const reader = createInterface({ input: child.stdout, crlfDelay: Infinity })
  let id = 0,
    waiting,
    closed = false
  function stop(reason) {
    if (closed) return
    closed = true
    clearTimeout(waiting?.timer)
    waiting?.reject(Error(reason ?? '关闭'))
    waiting = undefined
    reader.close()
    reader.removeAllListeners('line')
    child.stdin.end()
    if (child.exitCode == null && !child.killed) child.kill()
    if (reason) disconnected(reason)
  }
  function fail(error) {
    stop(
      error?.code === 'ENOENT'
        ? '找不到 codex.exe，请检查本机 Codex 安装'
        : 'Codex 连接中断，稍后自动重试',
    )
  }
  child.once('exit', fail)
  child.on('error', fail)
  child.stdin.on('error', fail)
  reader.on('error', fail)
  reader.once('close', fail)
  reader.on('line', (line) => {
    if (closed) return
    let packet
    try {
      packet = JSON.parse(line)
    } catch {
      return
    }
    if (!packet || typeof packet !== 'object') return
    if (packet.method) {
      if (
        packet.id == null &&
        ['account/updated', 'account/rateLimits/updated'].includes(packet.method)
      ) {
        update(packet.method, packet.params)
      }
      return
    }
    if (!waiting || waiting.id !== packet.id) return
    const request = waiting
    waiting = undefined
    clearTimeout(request.timer)
    if (packet.error || !packet.result) {
      const unsupported = packet.error?.code === -32601 || request.method === 'initialize'
      request.reject(Object.assign(Error('读取失败'), { unsupported }))
    } else request.resolve(packet.result)
  })
  function send(packet) {
    if (closed) throw Error('连接已关闭')
    child.stdin.write(JSON.stringify(packet) + '\n')
  }
  function read(method, params) {
    return new Promise((resolve, reject) => {
      if (waiting || closed) throw Error('连接不可用')
      const timer = setTimeout(() => stop('读取超时，稍后自动重试'), timeout)
      waiting = { id: ++id, method, resolve, reject, timer }
      try {
        send({ method, id, params })
      } catch {
        fail()
      }
    })
  }
  return {
    async initialize() {
      await read('initialize', {
        clientInfo: { name: 'catidle_quota', title: 'CatIdle', version: '1.0.0' },
      })
      send({ method: 'initialized' })
    },
    async account() {
      return (await read('account/read', { refreshToken: false })).account
    },
    limits() {
      return read('account/rateLimits/read')
    },
    close() {
      stop()
    },
  }
}
module.exports = { quotaClient }
