// Hook 不持有凭据，出站前在主进程再次按实际密钥清理
const credential =
  /(?:\b(?:sk|rk|pk|gh[pousr]|github_pat|xox[baprs]|glpat)[_-][\w.-]{6,}|\b(?:AIza|AKIA|ASIA)[\w-]{14,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+)/gi
const labeled =
  /(?:\b(?:authorization|x-api-key|api[-_ ]?key|access[-_ ]?token|token|secret|password|client_secret)|密钥|令牌|口令)["']?\s*[:=：]\s*["']?(?:(?:bearer|basic)\s+)?[^\s,;，。；！？”"'<>}\]]+|\b(?:bearer|basic)\s+[a-z0-9_+./=-]+/gi
const quoted =
  /(["'“])(?:file:\/\/|[a-z]:[\\/]|\\\\|\/|~[\\/]|%userprofile%[\\/]|\$home[\\/])[^"”'\r\n]+["'”]/gi
const absolute =
  /(?:file:\/\/|(?<![a-z])[a-z]:[\\/]|\\\\|(?<!:)\/\/(?=[^/\s]+\/)|(?:~|%userprofile%|%appdata%|%localappdata%|\$home|\$env:userprofile)[\\/]|(?<![\w./<])\/(?=[^/\s]))[^\s"'<>|，。；！、（）()\[\]“”‘’]+/gi
function clean(value, key) {
  if (typeof value !== 'string') return ''
  const text = key ? value.replaceAll(key, () => '[已隐去密钥]') : value
  return text
    .replace(labeled, '[已隐去密钥]')
    .replace(credential, '[已隐去密钥]')
    .replace(quoted, '[路径]')
    .replace(absolute, '[路径]')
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
module.exports = { clean, clipped }
