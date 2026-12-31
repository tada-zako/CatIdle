const fs = require('node:fs')
const path = require('node:path')
const { setTimeout: wait } = require('node:timers/promises')
const assert = require('node:assert/strict')
const { atomic } = require('../hooks.cjs')
module.exports = async function ({
  companion,
  menu,
  config,
  capture,
  dpi,
  win,
  click,
  noticeText,
}) {
  const { tasks, fixture } = companion
  const { store } = tasks.fixture
  const file = path.join(path.dirname(config), 'todos.json')
  menu.items.find((i) => i.label.startsWith('便签')).click()
  const w = tasks.fixture.window()
  await wait(250)
  const run = (code) => w.webContents.executeJavaScript(code)
  await run(
    `window.field=(id,value)=>{const input=document.getElementById(id);input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}))};void 0`,
  )
  const tap = async (q) => {
    await run(`document.querySelector('${q}').click()`)
    await wait(100)
  }
  assert.match(await run("document.getElementById('empty').textContent"), /还没有/)
  const today = new Date()
  const tomorrow = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + 1,
  ).toLocaleDateString('sv-SE')
  await run(`field('title','   ')`)
  assert.ok(await run("document.querySelector('#save').disabled"))
  await run(
    `field('title','种一盆薄荷');document.querySelector('#title').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true}))`,
  )
  await wait(100)
  assert.equal(store.view().items.length, 0)
  await run(
    "document.querySelector('#title').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))",
  )
  await wait(120)
  assert.equal(store.view().items.length, 1)
  await run("field('title','复查 <em>菜单</em> 的边距')")
  await tap('#schedule')
  await run("field('hour','09')")
  assert.ok(await run("document.querySelector('#when .confirm').disabled"))
  assert.match(
    await run("document.querySelector('#when .decide [role=status]').textContent"),
    /请填完整时分/,
  )
  assert.equal(store.view().items.length, 1)
  assert.match(await run("document.getElementById('title').value"), /复查/)
  await run("field('minute','30')")
  await tap('#when [data-offset="1"]')
  await capture(w, 'daily-' + dpi + '-calendar')
  await tap('#when .confirm')
  await tap('#important')
  await tap('#save')
  assert.equal(store.view().items[0].important, true)
  assert.equal(store.view().items[0].date, tomorrow)
  assert.equal(await run("document.querySelector('#active em')"), null)
  await tap('#active li:last-child .check')
  assert.equal(fixture.recent.view().at(-1).type, 'complete')
  await tap('#doneTab')
  await tap('#done .check')
  await tap('#pendingTab')
  await tap('#active li:last-child .check')
  await tap('#active li:first-child .edit')
  await run("field('title','复查菜单在 150% 缩放下的间距')")
  assert.ok(
    await run("document.querySelector('#active li:first-child .check').disabled"),
    '编辑中的事项还能被完成',
  )
  assert.ok(
    await run("document.querySelector('#active li:first-child .danger').disabled"),
    '编辑中的事项还能被删除',
  )
  await capture(w, 'daily-' + dpi + '-todos-edit')
  assert.ok(await run('document.body.scrollWidth<=innerWidth'))
  await tap('#save')
  assert.match(store.view().items[0].text, /150%/)
  assert.ok(await run("!document.querySelector('#active li:first-child .check').disabled"))
  assert.ok(await run("!document.querySelector('#active li:first-child .danger').disabled"))
  await run("field('title','临时事项')")
  await tap('#save')
  await tap('#active li:last-child .danger')
  await tap('#active li:last-child .danger')
  assert.equal(store.view().items.length, 2)
  assert.equal(fixture.history.view().rows.length, 0)
  const prior = store.view().items
  const items = structuredClone(prior)
  items[0].reminder.at = Date.now() - 10000
  atomic(file, { version: 1, items })
  store.reload()
  await run("field('title','还在编辑这一行');document.querySelector('#title').focus()")
  tasks.check()
  await wait(130)
  assert.equal(await run('document.activeElement.id'), 'title')
  assert.equal(await run("document.querySelector('#title').value"), '还在编辑这一行')
  assert.equal(companion.hasNotice(), false)
  await capture(w, 'daily-' + dpi + '-todos-due')
  await tap('#cancel')
  w.close()
  await wait(150)
  await capture(win, 'daily-' + dpi + '-due')
  assert.match(await noticeText(), /到时间/)
  assert.ok(store.view().items[0].reminder.shownAt)
  assert.equal(fixture.history.view().rows.length, 1)
  await click('complete')
  assert.equal(store.view().items.filter((i) => i.done).length, 2)
  assert.equal(companion.hasNotice(), false)
  fixture.history.clear()
  const next = await tasks.open()
  await wait(150)
  const check = (code) => next.webContents.executeJavaScript(code)
  assert.equal(await check("document.querySelectorAll('#done li').length"), 2)
  const saved = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, '{')
  await check(
    `(()=>{const f=document.querySelector('#title');f.value='断写时保留';f.dispatchEvent(new Event('input'));document.getElementById('save').click()})()`,
  )
  await wait(150)
  assert.equal(await check("document.getElementById('title').value"), '断写时保留')
  assert.equal(fs.readFileSync(file, 'utf8'), '{')
  assert.equal(await check("document.getElementById('reload').hidden"), false)
  fs.writeFileSync(file, saved)
  await check("document.getElementById('reload').click()")
  await wait(120)
  assert.equal(await check("document.getElementById('title').value"), '断写时保留')
  await check("document.getElementById('save').click()")
  await wait(120)
  assert.equal(store.view().items.length, 3)
  next.close()
  await wait(100)
  return { ime: true, edit: true, focus: true, due: true, retry: true }
}
