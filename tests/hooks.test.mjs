import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { eventFor, updateHooks, installationIssue } from '../desktop/hooks.cjs'

const temp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'CatIdle hooks '))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}
test('merge, reinstall and detach only our handlers, keep unrelated edits', (t) => {
  const dir = temp(t)
  const original = {
    description: 'example',
    hooks: { Stop: [{ hooks: [{ command: 'echo ok', type: 'command' }] }] },
  }
  const file = path.join(dir, '.codex', 'hooks.json')
  fs.mkdirSync(path.dirname(file))
  fs.writeFileSync(file, JSON.stringify(original))
  for (let i = 0; i < 2; i++) updateHooks(dir, 'test', true)
  const project = { path: dir, id: 'test' }
  assert.equal(installationIssue(project), '')
  const config = JSON.parse(fs.readFileSync(file))
  assert.equal(config.hooks.Stop.length, 2)
  assert.equal(config.hooks.UserPromptSubmit[0].hooks[0].async, true)
  config.hooks.Stop[1].hooks[0].command = 'node "old/hook.cjs" --catidle-v4 test'
  config.description = 'edited'
  fs.writeFileSync(file, JSON.stringify(config))
  assert.match(installationIssue(project), /其他安装目录/)
  updateHooks(dir, 'test', false)
  assert.match(installationIssue(project), /Hook/)
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), { ...original, description: 'edited' })
  fs.writeFileSync(file, '{')
  assert.throws(() => updateHooks(dir, 'test', true))
  assert.equal(fs.readFileSync(file, 'utf8'), '{')
})
test('only selected project Stop can carry bounded assistant text with permission', (t) => {
  const project = { enabled: true, path: temp(t) }
  const raw = {
    cwd: project.path,
    session_id: 'a',
    turn_id: 'one',
    prompt: 'private',
    hook_event_name: 'UserPromptSubmit',
    last_assistant_message: 's'.repeat(7000),
  }
  assert.deepEqual(eventFor(raw, project, true), {
    thread: 'a',
    turn: 'one',
    stop: false,
    text: '',
  })
  raw.hook_event_name = 'Stop'
  assert.equal(eventFor(raw, project, true).text.length, 6000)
  assert.equal(eventFor(raw, project, false).text, '')
  assert.equal(eventFor({ ...raw, last_assistant_message: null }, project, true).text, '')
  for (const changes of [
    { agent_id: 'x' },
    { cwd: project.path + 'x' },
    { turn_id: '' },
    { hook_event_name: 'Other' },
  ])
    assert.equal(eventFor({ ...raw, ...changes }, project, true), undefined)
})
test('inactive desktop exits silently with neutral JSON', (t) => {
  const result = spawnSync(process.execPath, ['desktop/hook.cjs', '--catidle-v4', 'test'], {
    input: '{"prompt":"private"}',
    encoding: 'utf8',
    timeout: 2000,
    env: { ...process.env, APPDATA: temp(t) },
  })
  assert.equal(result.status, 0)
  assert.equal(result.stderr, '')
  assert.equal(result.stdout, '{}')
})
test(
  'Windows namespaced project paths accept the same tree, never siblings',
  { skip: process.platform !== 'win32' },
  () => {
    const project = { enabled: true, path: 'D:/workspace/pet' }
    const raw = { session_id: 'test', turn_id: 'one', hook_event_name: 'Stop' }
    const accepted = (cwd) => !!eventFor({ ...raw, cwd }, project, false)
    for (const cwd of ['D:/workspace/pet', 'D:/workspace/PET/sub'])
      assert.ok(accepted(path.toNamespacedPath(cwd)))
    for (const cwd of ['E:/workspace/pet', 'D:/workspace/pet-other', 'D:/workspace/pet/../other'])
      assert.ok(!accepted(path.toNamespacedPath(cwd)))
    project.path = path.toNamespacedPath('//host/share/pet')
    assert.ok(accepted('//host/share/pet/sub'))
    assert.ok(!accepted('//host/other/pet'))
  },
)
