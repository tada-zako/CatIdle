// 在仓库根目录运行 node docs/archive/companion-preview/offline.mjs，双击 dist 下的本地预览即可试用实时模型
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'

const here = import.meta.url
const output = 'dist/CatIdle-ux.html'
const read = (path) => readFileSync(new URL(path, here), 'utf8')
const data = (mime, bytes) => 'data:' + mime + ';base64,' + bytes.toString('base64')
const asset = (path, mime) => data(mime, readFileSync(new URL(path, here)))

// 浏览器直接打开本地 HTML 时不能跨文件导入模块，把现有播放器的小型依赖树嵌进草稿
function embed(url) {
  const code = read(url)
    .replace(/from '(\.[^']+\.m?js)'/g, (_, path) => "from '" + embed(new URL(path, url)) + "'")
    .replace('../../vendor/psd2live/p2l_runtime.wasm', () =>
      asset(new URL('../../vendor/psd2live/p2l_runtime.wasm', url), 'application/wasm'),
    )
  return data('text/javascript', Buffer.from(code))
}
const player = '../../../packages/core/player.mjs'
const model = '../../../assets/models/CatIdle/CatIdle.p2lrt'
const actor = read('actor.js')
  .replace(player, () => embed(new URL(player, here)))
  .replace(model, () => asset(model, 'application/octet-stream'))
const folder = '../../../vendor/psd2live/licenses/'
const credits = [
  '../../../assets/models/README.md',
  '../../../LICENSE',
  '../../../vendor/psd2live/LICENSE',
  ...readdirSync(new URL(folder, here)).map((item) => folder + item),
]
  .map(read)
  .join('\n\n')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')

const scripts = ['schedule.js', 'preview.js', 'settings.js'].map(read).concat(actor)
const html = read('index.html')
  .replace(
    /<link rel="stylesheet" href="(preview|interactions|schedule|settings)\.css">/g,
    (_, name) => '<style>' + read(name + '.css') + '</style>',
  )
  .replace(/\s*<script defer src="[^"]+"><\/script>/g, '')
  .replace(/<pre>[\s\S]*?<\/pre>/, () => '<pre>' + credits + '</pre>')
  .replace(/night\.webp|cat\.webp/g, (path) => asset(path, 'image/webp'))
  .replace(/(?:\.\.\/){3}web\/(cat|lettering)\.svg/g, (path) => asset(path, 'image/svg+xml'))
  .replace('</body>', () => '<script>' + scripts.join('</script><script>') + '</script></body>')

mkdirSync(new URL('../../../dist/', here), { recursive: true })
writeFileSync(new URL('../../../' + output, here), html)
console.log(output)
