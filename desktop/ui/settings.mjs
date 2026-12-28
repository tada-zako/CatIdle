const $ = (id) => document.getElementById(id)
const api = window.preferences
const output = document.querySelector('output')
let saved
api.onStatus((text) => {
  $('status').textContent = text
})
function fill(value) {
  saved = value
  for (const name of ['url', 'model', 'keys']) $(name).value = value[name]
  for (const input of document.querySelectorAll('[name=style]'))
    input.checked = input.value === value.style
  $('predict').checked = value.predict
  $('key').value = ''
  $('key').placeholder = value.hasKey ? '已加密保存，留空沿用' : '可选，使用系统加密保存'
  $('remove').hidden = !value.hasKey
  $('forget').checked = false
  const p = value.project
  $('attached').hidden = !p
  $('offline').hidden = !!p
  $('project').textContent = p ? '撤销接入' : '选择并接入项目'
  $('path').textContent = p?.path || ''
  $('issue').hidden = !value.issue
  $('issue').textContent = value.issue
  $('status').textContent = p?.enabled ? value.status || '等待接收 Codex 事件…' : '已暂停接收'
  $('enabled').checked = !!p?.enabled
  $('share').disabled = !p
  $('share').checked = !!p?.share
}
async function run(op) {
  for (const b of document.querySelectorAll('button')) b.disabled = true
  try {
    const input =
      op === 'apply'
        ? {
            style: document.querySelector('input[name=style]:checked').value,
            predict: $('predict').checked,
            keys: $('keys').value,
            url: $('url').value,
            model: $('model').value,
            key: $('key').value,
            forget: $('forget').checked,
            enabled: $('enabled').checked,
            share: $('share').checked,
          }
        : undefined
    const value = await api[op](input)
    if (value.error) {
      output.textContent = value.error
      return
    }
    if (op === 'attach' || op === 'detach') {
      // Keep unfinished provider fields when choosing a project.
      const pending = ['url', 'model', 'keys', 'key'].map((id) => [id, $(id).value])
      const style = document.querySelector('input[name=style]:checked').value
      const predict = $('predict').checked
      fill(value)
      for (const [id, text] of pending) $(id).value = text
      document.querySelector('input[value="' + style + '"]').checked = true
      $('predict').checked = predict
    } else fill(value)
    if (value.invalid) {
      output.textContent = 'companion.json 无法读取，已离线。请恢复配置后重启。'
      return
    }
    output.textContent = value.failed
      ? '接收失败，请保存重试。'
      : {
          get: '',
          apply: '已保存',
          attach: value.project ? '已写入 Hook，请在 Codex 审核。' : '',
          detach: '已撤销项目接入',
        }[op]
  } catch {
    output.textContent = '设置不可用，请重试。'
  } finally {
    for (const b of document.querySelectorAll('button')) b.disabled = !!saved?.invalid
  }
}
$('project').onclick = () => run(saved.project ? 'detach' : 'attach')
$('apply').onclick = () => run('apply')
$('url').oninput = () => {
  $('share').checked = false
  if (saved.hasKey) {
    $('key').placeholder = '更改地址会清除原密钥'
    output.textContent = '新地址需重新授权与配置密钥。'
  }
}
document.onchange = () => {
  if (output.textContent === '已保存') output.textContent = '有未保存的设置'
}
await run('get')
