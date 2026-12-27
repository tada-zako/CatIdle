import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const creditLinks = [
  'https://space.bilibili.com/4168597',
  'https://x.com/shino_ojisan',
  'https://x.com/shino_ojisan/status/2135037455304982661',
  'https://github.com/shino369',
]
for (const file of [
  'README.md',
  'README.zh.md',
  'assets/models/README.md',
  'THIRD_PARTY_NOTICES.md',
  'docs/desktop.zh-CN.md',
  'docs/release.md',
  'desktop/main.cjs',
]) {
  test('Gemini-chan design and reference credit and source links in ' + file, () => {
    const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8')
    for (const name of ['ZipZipPipe', 'SHINO', 'CatIdle', 'Google', 'Gemini'])
      assert.ok(source.includes(name), 'Missing ' + name)
    for (const url of creditLinks) {
      assert.ok(
        ['"', "'", ')'].some((end) => source.includes(url + end)),
        'Missing credit ' + url,
      )
    }
  })
}

test('the guide keeps two short credits and links to full notices', () => {
  const html = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8')
  const guide = html.split('<dialog')[1].split('</dialog>')[0]
  assert.equal(guide.match(/<div>/g)?.length, 2)
  for (const url of [...creditLinks.slice(0, 3), './licenses.txt'])
    assert.ok(guide.includes('href="' + url + '"'))
  assert.doesNotMatch(guide, /Google|AI 重绘/)
})

test('public guides describe visible interactions in both languages', () => {
  const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
  const en = read('README.md'),
    zh = read('README.zh.md')
  assert.ok(en.includes('[简体中文](README.zh.md)') && zh.includes('[English](README.md)'))
  for (const file of [
    'README.md',
    'README.zh.md',
    'docs/desktop.zh-CN.md',
    'web/main.mjs',
    'web/index.html',
  ]) {
    assert.doesNotMatch(read(file), /左右脸|脸颊|左脸|右脸|单击托腮的手|cheeks?|tap (?:her |the )?hand/i)
  }
  for (const file of ['web/main.mjs', 'web/index.html'])
    assert.ok(read(file).includes('Gemini 娘，已就绪待摸头'))
})
