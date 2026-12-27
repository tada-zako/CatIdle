import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const creditLinks = [
  'https://x.com/shino_ojisan',
  'https://x.com/shino_ojisan/status/2135037455304982661',
  'https://github.com/shino369',
]
for (const file of [
  'README.md',
  'README.en.md',
  'assets/models/README.md',
  'THIRD_PARTY_NOTICES.md',
  'docs/desktop.zh-CN.md',
  'docs/release.md',
  'web/index.html',
  'desktop/main.cjs',
]) {
  test('SHINO credit and source links in ' + file, () => {
    const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8')
    assert.match(source, /SHINO/)
    for (const url of creditLinks) {
      assert.ok(
        ['"', "'", ')'].some((end) => source.includes(url + end)),
        'Missing credit ' + url,
      )
    }
  })
}
