// Optional local model evaluation, fixed fictional inputs only.
import { demo, generate } from '../desktop/generate.cjs'
import { history } from '../desktop/history.cjs'
import { setTimeout as wait } from 'node:timers/promises'
const story =
  '用户已确认两个项目都能收到通知，并喜欢简化后的菜单和设置页。在隔离测试窗口里成功接续一次，真实 Codex 窗口还没验证。下一步可在独立桌面测试会话验证原线程能否接收一次确认。'
const inputs = [
  '谢谢！',
  '结果是 42。',
  '未通过。',
  '拖动已修好，常规测试通过，150% 缩放仍会截断。',
  '构建中。'.repeat(60) + '缺少密钥，未执行测试。',
  '只是计划，还没有改代码。',
  story,
]
const config = {
  project: { enabled: true, share: true, id: 'demo', path: 'Demo' },
  url: 'http://127.0.0.1:28147/v1/chat/completions',
  model: 'gemma3:latest',
  predict: true,
}
const log = history()
for (const style of ['sweet', 'imp', 'lazy'])
  console.log(style, demo({ ...config, style }, 'story'))
if (process.argv.includes('--offline')) process.exit(0)
for (let i = 0; i < 20; i++) {
  try {
    if ((await fetch('http://127.0.0.1:28147/api/version')).ok) break
  } catch {}
  await wait(300)
}
for (const [i, source] of [...inputs, story, story, story].entries()) {
  const style = i === 7 ? 'imp' : i === 8 ? 'lazy' : 'sweet'
  const record = log.begin({ ...config, thread: style, turn: String(i) })
  const result = await generate(
    { ...config, style, detail: i === 9 ? 'brief' : 'auto' },
    source,
    new AbortController().signal,
    () => '',
    { record },
  )
  const { phase, elapsedMs, reason } = log.view().rows[0]
  console.log(JSON.stringify({ i, style, phase, elapsedMs, reason, result }))
}
