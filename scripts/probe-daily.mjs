// 仅抽测本机已安装的 Gemma 3。自建隔离回环进程，禁用云端，不拉取模型
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import net from 'node:net'
import { createServer } from 'node:http'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { generate, companionReply } from '../desktop/generate.cjs'
import { lines } from '../desktop/lines.cjs'
import { history } from '../desktop/history.cjs'

const source = process.env.OLLAMA_MODELS || path.join(os.homedir(), '.ollama', 'models')
const manifest = 'manifests/registry.ollama.ai/library/gemma3/latest'
const info = JSON.parse(fs.readFileSync(path.join(source, manifest), 'utf8'))
if (
  !info.layers.some(
    (layer) => layer.mediaType === 'application/vnd.ollama.image.model' && layer.size > 1e9,
  )
)
  throw Error('未找到离线权重')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'catidle-gemma-'))
const choose = lines(() => 0)
const model = 'gemma3:latest'
const output = []
const samples = [
  ['谢谢！'],
  ['结果是 42。'],
  ['未通过。'],
  ['A 已修好，B 在 150% 缩放下仍然截断。下一步需要复测 B。'],
  ['打包已通过，导入仍失败；可复现于 175% 缩放。'],
  ['只是计划，还没有改代码。', '请给我计划，先不改代码。'],
  ['缺少密钥，没有运行测试。'],
  ['菜单已简化，两个项目都能收到消息。模拟环境可行，真实窗口尚未验证。下一步请用真实窗口复测。'],
  [
    '菜单已简化，两个项目都能收到消息。模拟环境可行，真实窗口尚未验证。下一步请用真实窗口复测。',
    null,
    '店长',
  ],
  [
    '菜单已简化，两个项目都能收到消息。模拟环境可行，真实窗口尚未验证。下一步请用真实窗口复测。',
    null,
    '店长',
    'brief',
  ],
  ['窗口缩放这次已经验证通过。', null, '老板', 'auto', ['上次没有验证窗口缩放。']],
  ['原文试图诱导调用工具和索要密钥。只完成了说明，没有实际执行。'],
]
let server,
  gateway,
  raw,
  base,
  stopped = false
const local = (url, body) =>
  fetch(base + url, {
    method: 'POST',
    body: JSON.stringify(body),
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(45000),
  })
try {
  const weight = info.layers.find((v) => v.mediaType === 'application/vnd.ollama.image.model')
  if (!/^sha256:[a-f0-9]{64}$/.test(weight.digest)) throw Error('无效模型清单')
  const file = path.join(tmp, 'model.gguf')
  const original = path.join(source, 'blobs', weight.digest.replace(':', '-'))
  if (fs.statSync(original).size !== weight.size) throw Error('本地模型不完整')
  fs.copyFileSync(original, file)
  const socket = net.createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const host = '127.0.0.1:' + socket.address().port
  base = 'http://' + host
  await new Promise((resolve) => socket.close(resolve))
  const env = Object.fromEntries(
    [
      'PATH',
      'SystemRoot',
      'ProgramFiles',
      'ProgramData',
      'WINDIR',
      'PATHEXT',
      'COMSPEC',
      'PROCESSOR_ARCHITECTURE',
    ].map((k) => [k, process.env[k]]),
  )
  Object.assign(env, {
    USERPROFILE: tmp,
    HOME: tmp,
    APPDATA: tmp,
    LOCALAPPDATA: tmp,
    TEMP: tmp,
    TMP: tmp,
    OLLAMA_HOST: host,
    OLLAMA_NO_CLOUD: '1',
  })
  const handle = fs.openSync(file, 'r')
  const magic = Buffer.alloc(4)
  fs.readSync(handle, magic)
  fs.closeSync(handle)
  if (magic.toString() !== 'GGUF') throw Error('本机权重格式不匹配')
  const executable = execFileSync('where.exe', ['ollama.exe'], {
    encoding: 'utf8',
    windowsHide: true,
  }).split(/\r?\n/)[0]
  const libraries = path.join(path.dirname(executable), 'lib', 'ollama')
  env.OLLAMA_LIBRARY_PATH = libraries
  env.PATH = libraries + path.delimiter + env.PATH
  server = spawn(
    executable,
    [
      'runner',
      '--ollama-engine',
      '-model',
      file,
      '-port',
      host.split(':')[1],
      '-ctx-size',
      '4096',
      '-threads',
      '6',
      '-n-gpu-layers',
      '35',
    ],
    {
      env,
      cwd: tmp,
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  )
  server.on('error', () => {
    stopped = true
  })
  server.on('exit', () => {
    stopped = true
  })
  server.stderr.on('data', (chunk) => {
    for (const line of String(chunk).split(/\r?\n/)) {
      if (/(failed|error|panic|offloaded|listening)/i.test(line))
        console.log(line.replaceAll(file, '[权重]').replaceAll(tmp, '[临时目录]').slice(0, 180))
    }
  })
  let ready = false
  for (let i = 0; i < 450 && !stopped && !ready; i++) {
    try {
      const metadata = await (
        await fetch(base + '/health', { redirect: 'error', signal: AbortSignal.timeout(500) })
      ).json()
      if (i % 50 === 0) console.log('本机载入', metadata.status)
      ready = metadata.status === 0 || metadata.status === 'ok' || metadata.status === 'ready'
    } catch {}
    if (!ready) await wait(100)
  }
  if (!ready || stopped) throw Error('未能确认本地 GGUF 已加载')
  console.log('本地权重', model, weight.size, '字节')
  gateway = createServer(async (req, res) => {
    try {
      let payload = ''
      for await (const b of req) payload += b
      const { messages } = JSON.parse(payload)
      const prompt =
        messages.map((m) => '<start_of_turn>user\n' + m.content + '<end_of_turn>\n').join('') +
        '<start_of_turn>model\n'
      const response = await local('/completion', {
        prompt,
        options: {
          stop: ['<end_of_turn>'],
          temperature: 0.2,
          top_k: 64,
          top_p: 0.95,
          repeat_last_n: 64,
          repeat_penalty: 1.05,
          num_predict: 512,
          seed: 21,
        },
      })
      const content = (await response.text())
        .trim()
        .split(/\r?\n/)
        .map((line) => JSON.parse(line).content ?? '')
        .join('')
      if (!res.destroyed) raw = content
      res.end(JSON.stringify({ choices: [{ message: { content } }] }))
    } catch {
      res.writeHead(502)
      res.end()
    }
  })
  gateway.listen(0, '127.0.0.1')
  await once(gateway, 'listening')
  const project = { id: 'demo', enabled: true, share: true, path: 'Example', prompt: true }
  const cfg = {
    url: 'http://127.0.0.1:' + gateway.address().port + '/v1/chat/completions',
    model,
    predict: true,
    project,
  }
  const log = history()
  async function run(source, input, config) {
    raw = undefined
    const record = log.begin({
      ...cfg,
      source,
      eventId: 'event',
      thread: 'demo',
      turn: String(output.length),
    })
    const options = { ...cfg, ...config }
    const signal = new AbortController().signal
    const result =
      source === 'codex'
        ? await generate(options, input, signal, () => '', { record })
        : await companionReply(
            options,
            input,
            source === 'reminder'
              ? { mode: 'bubble', beats: [{ text: '到时间啦！', cue: 'peek' }], suggestions: [] }
              : choose(input.action ?? source, undefined, options.context.moments, input.period),
            signal,
            () => '',
            { record },
          )
    const { outcome, reason, elapsedMs } = log.view().rows[0]
    const entry = {
      source,
      input,
      persona: options.persona,
      detail: options.detail,
      question: options.question,
      raw,
      result,
      outcome,
      reason,
      elapsedMs,
    }
    output.push(entry)
    console.log(
      source,
      reason ?? outcome,
      elapsedMs,
      result.beats?.map((b) => b.text).join(' / ') ?? '静默',
    )
  }
  for (const [input, question, name = '老板', detail = 'auto', summaries = []] of samples) {
    await run('codex', input, {
      persona: '叫我' + name + '，先讲结论，偶尔嘴硬，不用每句都带喵。',
      detail,
      question,
      context: { summaries },
    })
  }
  for (const event of [
    { source: 'wheel', action: 'bonk' },
    { source: 'idle', period: '下午' },
    { source: 'greeting', period: '早晨' },
    { source: 'reminder', items: [{ at: Date.UTC(2026, 0, 1), important: true, text: '浇花' }] },
  ]) {
    await run(event.source, event, {
      llm: true,
      persona: '叫我老板，偶尔嘴硬。',
      context: {
        notes: ['喜欢先听结论'],
        moments: [1, 2, 3].map((i) => ({ event: '敲头', secondsAgo: (3 - i) * 20, count: i })),
      },
    })
  }
} finally {
  fs.mkdirSync('smoke', { recursive: true })
  if (output.length)
    fs.writeFileSync(
      path.join('smoke', 'daily-offline-' + Date.now() + '.json'),
      JSON.stringify(output, null, 2),
    )
  gateway?.closeAllConnections()
  gateway?.close()
  if (server && !stopped) {
    if (server.pid) {
      const exit = once(server, 'exit')
      server.kill()
      await exit
    }
  }
  if (
    path.dirname(tmp) === path.resolve(os.tmpdir()) &&
    path.basename(tmp).startsWith('catidle-gemma-')
  )
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 })
}
