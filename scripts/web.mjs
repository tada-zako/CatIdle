import { createServer } from 'node:http'
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  writeFileSync,
  createReadStream,
  existsSync,
  readFileSync,
  statSync,
} from 'node:fs'
import { extname } from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const files = require('../desktop/files.cjs')
const { version } = require('../package.json')
const root = new URL('../', import.meta.url)
const archive = 'CatIdle-Pet-' + version + '-win-x64.zip'
const zip = new URL('dist/' + archive, root)
const model = 'assets/models/CatIdle/CatIdle.p2lrt'
const routes = new Map(Object.entries(files).filter(([p]) => !p.startsWith('desktop/')))
for (const file of ['index.html', 'night.css', 'main.mjs', 'sky.mjs', 'cat.svg', 'lettering.svg']) {
  routes.set(
    'web/' + file,
    { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.mjs': 'text/javascript' }[
      extname(file)
    ],
  )
}

const readText = (name) => readFileSync(new URL(name, root), 'utf8')
const licenseFolder = 'vendor/psd2live/licenses/'
const licenseFiles = [
  'LICENSE',
  'vendor/psd2live/LICENSE',
  ...readdirSync(new URL(licenseFolder, root))
    .sort()
    .map((file) => licenseFolder + file),
]
const notices = [
  'CatIdle · source code and web runtime licenses',
  readText('assets/models/README.md'),
  'PSD2Live 4.0.0 · https://github.com/tsunehimatoi/psd2live/tree/v4.0.0',
  ...licenseFiles.map((file) => file + '\n\n' + readText(file)),
].join('\n\n')
// Only show GitHub links when a repository and a published release are known.
const slug = process.env.CATIDLE_REPOSITORY
if (slug && !/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(slug))
  throw Error('Expected CATIDLE_REPOSITORY=owner/repo')
const repository = slug ? 'https://github.com/' + slug : null
const release =
  repository && process.env.CATIDLE_RELEASE_TAG === 'v' + version
    ? repository + '/releases/download/v' + version + '/' + archive
    : null
function config(download = release) {
  return JSON.stringify({
    version,
    available: existsSync(new URL(model, root)),
    repository,
    download,
    quotes: readText('desktop/quotes.txt')
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter((t) => t && !t.startsWith('#')),
  })
}
if (process.argv.includes('--build')) {
  const output = new URL('dist/site/', root)
  for (const key of routes.keys()) {
    const dest = new URL(key, output)
    mkdirSync(new URL('.', dest), { recursive: true })
    copyFileSync(new URL(key, root), dest)
  }
  writeFileSync(new URL('web/local.json', output), config())
  writeFileSync(new URL('web/licenses.txt', output), notices)
  writeFileSync(
    new URL('index.html', output),
    '<!doctype html><html lang="en"><meta charset="utf-8"><title>CatIdle</title><meta http-equiv="refresh" content="0; url=./web/"><a href="./web/">CatIdle</a></html>',
  )
  console.log('Static site: dist/site/ (CatIdle model and credits included)')
  process.exit(0)
}
const port = Number(process.env.PORT || 4173)
const host = '127.0.0.1'
const server = createServer((req, res) => {
  const address = host + ':' + server.address().port
  const end = (status, body = '') => {
    res.writeHead(status)
    res.end(body)
  }
  if (req.headers.host !== address || (req.headers.origin && req.headers.origin !== 'http://' + address))
    return end(403)
  if (!['GET', 'HEAD'].includes(req.method)) return end(405)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  )
  const path = req.url.split('?')[0]
  if (path === '/' || path === '/web') {
    res.setHeader('Location', '/web/')
    return end(302)
  }
  if (path === '/web/local.json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return end(200, config(existsSync(zip) ? '/download/' + archive : release))
  }
  if (path === '/web/licenses.txt') {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    return end(200, notices)
  }
  const key = path === '/web/' ? 'web/index.html' : path.slice(1)
  const download = path === '/download/' + archive
  if (!download && !routes.has(key)) return end(404)
  const file = download ? zip : new URL(key, root)
  const stat = statSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile()) return end(404)
  if (download) res.setHeader('Content-Disposition', 'attachment; filename="' + archive + '"')
  res.setHeader('Content-Length', stat.size)
  res.setHeader('Content-Type', download ? 'application/zip' : routes.get(key))
  if (req.method === 'HEAD') return end(200)
  const stream = createReadStream(file)
  res.on('close', () => stream.destroy())
  stream.on('error', () => res.destroy())
  stream.pipe(res)
})
server.on('error', (err) => {
  console.error(
    err.code === 'EADDRINUSE'
      ? 'Port already in use. Set PORT to select a different port.'
      : err.message,
  )
  process.exitCode = 1
})
server.listen(port, host, () =>
  console.log('CatIdle  http://' + host + ':' + server.address().port + '/web/'),
)
