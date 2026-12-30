import assert from 'node:assert/strict'
import { cliFixture } from './cli-provider.mjs'
import { generate } from '../desktop/generate.cjs'
import { history } from '../desktop/history.cjs'
export async function probeCli({ root, env, requests }) {
  const provider = cliFixture({ home: root, env })
  const config = {
    model: 'gpt-5',
    style: 'imp',
    predict: true,
    project: { path: 'Synthetic', id: 'cli', enabled: true, share: true },
    provider: 'cli',
  }
  const journal = history()
  for (const [turn, input] of [
    ['short', '结果是 42。'],
    ['long', '构建完成，验证还在排队。'.repeat(45)],
    ['abort', '取消用例'],
  ]) {
    const controller = new AbortController()
    const n = requests.length
    const record = journal.begin({ ...config, thread: 'A', turn })
    const result = await generate(config, input, controller.signal, null, {
      provider,
      record: (name, v) => {
        record(name, v)
        if (turn === 'abort' && name === 'cli_started') controller.abort()
      },
    })
    const { phase, outcome, elapsedMs } = journal.view().rows[0]
    const body = requests[n]
    console.log({
      turn,
      phase,
      outcome,
      elapsedMs,
      calls: requests.length - n,
      tools: body?.tools?.map((t) => t.name ?? t.type),
      schema: body?.text?.format?.type,
      beats: result.beats?.length,
    })
    assert.equal(phase, 'cli_started')
    if (turn !== 'abort') {
      assert.equal(requests.length - n, 1)
      assert.equal(outcome, 'ready')
      assert.equal(body.text.format.type, 'json_schema')
    } else assert.equal(outcome, 'cancelled')
  }
}
