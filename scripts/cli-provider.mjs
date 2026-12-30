// Dev-only adapter for the isolated, loopback CLI probe. Not bundled in the pet.
import { spawn } from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'
import { prompt, cues } from '../desktop/generate.cjs'

const string = { type: 'string' }
const object = (properties) => ({
  type: 'object',
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
})
const schema = object({
  kind: { type: 'string', enum: ['answer', 'chat', 'done', 'blocked', 'open'] },
  beats: { type: 'array', items: object({ text: string, cue: { type: 'string', enum: cues } }) },
  suggestion: { anyOf: [{ type: 'null' }, object({ text: string, evidence: string })] },
})

export function cliFixture({ home, env, executable = 'codex' }) {
  const file = path.join(home, 'schema.json')
  fs.writeFileSync(file, JSON.stringify(schema))
  let busy = false
  return async (cfg, source, signal, _secret, record) => {
    if (busy) throw Error('No nested generation')
    signal.throwIfAborted()
    const cwd = fs.mkdtempSync(path.join(home, 'empty-'))
    const args = [
      'exec',
      '--ephemeral',
      '--skip-git-repo-check',
      '--sandbox',
      'read-only',
      '--output-schema',
      file,
      ...[
        'apps',
        'multi_agent',
        'goals',
        'default_mode_request_user_input',
        'hooks',
        'plugins',
        'shell_tool',
        'view_image',
        'image_generation',
        'skill_mcp_dependency_install',
      ].flatMap((f) => ['--disable', f]),
      '-c',
      'web_search="disabled"',
      '-c',
      'mcp_servers={}',
      '-c',
      'project_doc_max_bytes=0',
      '-',
    ]
    busy = true
    try {
      return await new Promise((resolve, reject) => {
        const p = spawn(executable, args, {
          cwd,
          env: { ...env, CODEX_HOME: home, CATIDLE_SUMMARY: '1' },
          signal,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'ignore'],
        })
        let out = ''
        p.once('spawn', () => record('cli_started'))
        p.once('error', () => reject(Error('Cannot start CLI')))
        p.stdin.on('error', () => {})
        p.stdin.end(prompt(cfg) + '\n' + source)
        p.stdout.setEncoding('utf8')
        p.stdout.on('data', (chunk) => {
          out += chunk
          if (out.length > 64000) p.kill()
        })
        p.once('close', (code) => {
          if (code || out.length > 64000 || signal.aborted) return reject(Error('CLI failed'))
          try {
            resolve(JSON.parse(out))
          } catch {
            reject(new SyntaxError('Invalid CLI data'))
          }
        })
      })
    } finally {
      busy = false
      fs.rmdirSync(cwd)
    }
  }
}
