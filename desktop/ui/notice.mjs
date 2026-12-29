export function mountNotice(show) {
  const box = document.querySelector('#notice')
  const get = (s) => box.querySelector(s)
  const actions = get('footer')
  let page
  function act(action) {
    if (page) window.desktop.send('notice', { action, rev: page.rev })
  }
  box.onclick = (e) => {
    const action = e.target.closest('button')?.dataset.action
    if (action && e.detail < 2) act(action)
  }
  window.addEventListener('keydown', (e) => {
    if (!page || !document.hasFocus() || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return
    let action = {
      ArrowRight: 'next',
      ArrowLeft: 'back',
      Escape: page.stage === 'saved' ? 'cancel' : 'close',
    }[e.key]
    if (e.key === 'Tab' && page.choice && !page.stage) action = 'adopt'
    if (!action) return
    e.preventDefault()
    if (!e.repeat) act(action)
  })
  function add(action, label, primary = false) {
    const b = document.createElement('button')
    b.dataset.action = action
    b.textContent = label
    if (primary) b.className = 'primary'
    actions.append(b)
  }
  window.desktop.on('notice', (next) => {
    const arrived = !page || next?.target !== page.target
    page = next
    box.hidden = !page
    if (!page) return
    show(arrived)
    const { title, text, index, total, choice, count, stage, demo, target, copied, auto } = page
    get('b').textContent = (demo ? '演示 · ' : '') + title
    get('span').textContent = choice ? choice + ' / ' + count : index + 1 + ' / ' + total
    const link = get('.target')
    link.textContent = target
    link.title = target
    get('.message').textContent = text
    get('.message').scrollTop = 0
    const status = {
      saved: '已暂存，未发送',
      done: '已模拟发送，未连接 Codex',
      expired: '新一轮已开始，建议已失效',
    }[stage]
    get('.state').textContent = [status, copied].filter(Boolean).join(' · ')
    actions.replaceChildren()
    if (stage === 'saved') add('cancel', '取消')
    if (!stage) {
      if (!choice) add('auto', auto ? 'Auto ✓' : '手动')
      if (index) add('back', choice > 1 ? '上一条' : '◀')
      if (index + 1 < total) add('next', choice ? '下一条' : '▼', !choice)
    }
    if (choice && stage !== 'done') add('copy', '复制')
    if (choice && !stage) add('adopt', '采纳', true)
    if (stage === 'saved' && demo) add('confirm', '确认模拟发送', true)
    if (stage === 'done' || stage === 'expired' || (!stage && !choice && index === total - 1))
      add('close', '收起', true)
  })
  window.desktop.on('conflicts', (keys) => {
    get('small').hidden = !keys.length
    get('small').textContent = keys.length ? '快捷键冲突，请点击操作' : ''
  })
  return {
    visible: () => !!page,
    hit(x, y) {
      if (!page) return false
      const r = box.getBoundingClientRect()
      return x >= r.left && x < r.right && y >= r.top && y < r.bottom
    },
  }
}
