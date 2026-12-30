const { createHmac, randomBytes } = require('node:crypto')

// 仅在本次运行识别重复粘贴的旧密钥，清除后不持有原值，摘要和随机盐均不落盘
function retiredKeys() {
  let salt
  const sizes = new Map()
  const tag = (value) => createHmac('sha256', salt).update(value).digest('hex')
  function retire(value) {
    if (!value) return
    salt ??= randomBytes(32)
    const n = value.length
    if (!sizes.has(n)) sizes.set(n, { ascii: true, tags: new Set() })
    const row = sizes.get(n)
    row.ascii &&= /^[!-~]+$/.test(value)
    row.tags.add(tag(value))
  }
  function hide(value, ...active) {
    if (typeof value !== 'string') return value
    const matches = []
    for (const key of active) {
      if (!key) continue
      for (let i = value.indexOf(key); i >= 0; i = value.indexOf(key, i + 1))
        matches.push([i, i + key.length])
    }
    for (const [n, { ascii, tags }] of sizes) {
      const checked = new Map()
      function scan(part, offset) {
        for (let i = 0; i <= part.length - n; i++) {
          const candidate = part.slice(i, i + n)
          if (!checked.has(candidate)) checked.set(candidate, tags.has(tag(candidate)))
          if (checked.get(candidate)) matches.push([offset + i, offset + i + n])
        }
      }
      // 常见密钥只含可见 ASCII，中文段落和短片段可以直接跳过
      if (ascii) for (const m of value.matchAll(/[!-~]+/g)) scan(m[0], m.index)
      else scan(value, 0)
    }
    if (!matches.length) return value
    // 新旧密钥有公共前后缀时合并原文区间，先替换短串会漏掉长串的剩余部分
    let start = 0,
      result = ''
    for (const [a, b] of matches.sort((x, y) => x[0] - y[0])) {
      if (a >= start) result += value.slice(start, a) + '[已隐去密钥]'
      start = Math.max(start, b)
    }
    return result + value.slice(start)
  }
  return { retire, hide }
}

// Hook 不持有凭据，出站前在主进程再次按实际密钥清理
const credential =
  /(?:\b(?:sk|rk|pk|gh[pousr]|github_pat|xox[baprs]|glpat)[_-][\w.-]{6,}|\b(?:AIza|AKIA|ASIA)[\w-]{14,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+)/gi
const labeled =
  /(?:\b(?:authorization|x-api-key|api[-_ ]?key|access[-_ ]?token|token|secret|password|client_secret)|密钥|令牌|口令)["']?\s*[:=：]\s*["']?(?:(?:bearer|basic)\s+)?[^\s,;，。；！？”"'<>}\]]+|\b(?:bearer|basic)\s+[a-z0-9_+./=-]+/gi
const quoted =
  /(["'“])(?:file:\/\/|[a-z]:[\\/]|\\\\|\/|~[\\/]|%(?:userprofile|appdata|localappdata)%[\\/]|\$(?:home|env:userprofile)[\\/])[^"”'\r\n]+["'”]/gi
const absolute =
  /(?:file:\/\/|(?<![a-z])[a-z]:[\\/]|\\\\|(?<!:)\/\/(?=[^/\s]+\/)|(?:~|%userprofile%|%appdata%|%localappdata%|\$home|\$env:userprofile)[\\/]|(?<![\w./<])\/(?=[^/\s]))(?:\[已隐去密钥\]|[^\s"'<>|，。；！、（）()\[\]“”‘’])+/gi
// 未加引号的空格只有在后面还有目录分隔符或文件扩展名时才延长路径
const continuation =
  /^(?: +(?:[\w.-]+ +){0,3}(?:\((?:x86|x64)\)|[^\s"'<>|，。；！、（）()\[\]“”‘’\\/]+)(?:[\\/](?:\[已隐去密钥\]|[^\s"'<>|，。；！、（）()\[\]“”‘’])+|\.[a-z0-9]{1,10}(?=$|[\s，。；！])))/i
function paths(value) {
  let result = '',
    end = 0
  for (const match of value.matchAll(absolute)) {
    if (match.index < end) continue
    result += value.slice(end, match.index) + '[路径]'
    end = match.index + match[0].length
    for (;;) {
      const extra = continuation.exec(value.slice(end))
      if (!extra || /(?:^|\s)(?:[a-z]\/[a-z]|\d+\/\d+)$|:\/\//i.test(extra[0])) break
      end += extra[0].length
    }
  }
  return result + value.slice(end)
}
function clean(value, key) {
  if (typeof value !== 'string') return ''
  const text = key ? value.replaceAll(key, () => '[已隐去密钥]') : value
  return paths(
    text
      .replace(labeled, '[已隐去密钥]')
      .replace(credential, '[已隐去密钥]')
      .replace(quoted, '[路径]'),
  )
}
function clipped(value, max, tail, key, alreadyCut = false) {
  let text = clean(value, key)
  // 管道另一端只知道通用格式，裁剪点跨过私有密钥时还要抹掉残片
  if (alreadyCut && key) {
    for (let n = Math.min(key.length - 1, text.length); n > 0; n--) {
      if (tail ? text.startsWith(key.slice(-n)) : text.endsWith(key.slice(0, n))) {
        text = tail ? '[已隐去密钥]' + text.slice(n) : text.slice(0, -n) + '[已隐去密钥]'
        break
      }
    }
  }
  const chars = Array.from(text)
  return {
    text: (tail ? chars.slice(-max) : chars.slice(0, max)).join(''),
    truncated: alreadyCut || chars.length > max,
  }
}
module.exports = { clean, clipped, retiredKeys }
