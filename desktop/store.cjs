const fs = require('node:fs')
const path = require('node:path')
const { atomic } = require('./hooks.cjs')
function problem(message) {
  return Object.assign(new Error('Local data unavailable'), { public: message })
}
// 单写入者只在提交成功后切换内存快照，外部恢复过的文件也不直接覆盖
function localStore(dir, name, initial, validate, write = atomic) {
  const file = path.join(dir, name)
  let value,
    raw,
    invalid = false,
    error = ''
  function read() {
    try {
      const stat = fs.lstatSync(file)
      if (!stat.isFile() || stat.isSymbolicLink()) throw Error('Invalid file')
      return fs.readFileSync(file, 'utf8')
    } catch (e) {
      if (e.code === 'ENOENT') return null
      throw e
    }
  }
  function block() {
    invalid = true
    error = name + ' 不可读、版本不兼容或已被其他程序修改。已保留原件，请恢复文件后重新载入。'
  }
  function reload() {
    try {
      const source = read()
      const data = source === null ? structuredClone(initial) : JSON.parse(source)
      validate(data)
      value = data
      raw = source
      error = ''
      invalid = false
    } catch {
      value = structuredClone(initial)
      block()
    }
  }
  function commit(next) {
    if (invalid) throw problem(error)
    validate(next)
    try {
      if (read() !== raw) block()
    } catch {
      block()
    }
    if (invalid) throw problem(error)
    try {
      write(file, next)
      raw = JSON.stringify(next, null, 2) + '\n'
      value = next
      error = ''
    } catch {
      error = name + ' 保存失败，请检查目录写权限或可用空间后重试。'
      throw problem(error)
    }
  }
  reload()
  return { get: () => value, status: () => ({ invalid, error }), commit, reload }
}
module.exports = { problem, localStore }
