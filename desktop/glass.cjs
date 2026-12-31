// 只在主进程的 Windows UI 线程使用，接口及槽位来自 Windows.UI 和 Windows.System 的 WinRT 元数据
const ffi = require('koffi')
const runtime = ffi.load('combase.dll')
const createString = runtime.func(
  'long __stdcall WindowsCreateString(str16, uint32_t, _Out_ void**)',
)
const deleteString = runtime.func('long __stdcall WindowsDeleteString(void*)')
const activate = runtime.func('long __stdcall RoActivateInstance(void*, _Out_ void**)')
const factory = runtime.func('long __stdcall RoGetActivationFactory(void*, void*, _Out_ void**)')
const parseId = runtime.func('long __stdcall IIDFromString(str16, void*)')
const pointer = 'void*'
const out = '_Out_ void**'
const stride = ffi.sizeof(pointer)
const vector = ffi.struct({ x: 'float', y: 'float' })

function check(result) {
  if (result < 0) throw Error('Windows Composition HRESULT 0x' + (result >>> 0).toString(16))
}

function iid(value) {
  const bytes = Buffer.alloc(16)
  check(parseId('{' + value + '}', bytes))
  return bytes
}

// 仅调用下方列出的固定 COM 方法，接口指针和参数都不向网页开放
function bind(index, result, ...types) {
  const signature = ffi.proto('__stdcall', result, [pointer, ...types])
  return (self, ...args) => {
    const table = ffi.decode(self, pointer)
    const entry = ffi.decode(table, index * stride, pointer)
    return ffi.call(entry, signature, self, ...args)
  }
}
function method(index, ...types) {
  const call = bind(index, 'long', ...types)
  return (...args) => check(call(...args))
}

const query = method(0, pointer, out)
const release = bind(2, 'uint32_t')
const currentQueue = method(6, out) // IDispatcherQueueStatics
const shutdown = method(7, out) // IDispatcherQueueController
const status = method(7, '_Out_ int32_t*') // IAsyncInfo
const windowTarget = method(3, 'uintptr_t', 'int', out) // ICompositorDesktopInterop
const createSprite = method(22, out) // ICompositor
const hostBackdrop = method(6, out) // ICompositor3
const rectangle = method(8, out) // ICompositor7
const setRoot = method(7, pointer) // ICompositionTarget
const setBrush = method(7, pointer) // ISpriteVisual
const setClip = method(15, pointer) // IVisual
const setSize = method(36, vector) // IVisual
const setRight = method(15, 'float') // IRectangleClip
const setBottom = method(7, 'float')
const setRadii = [9, 11, 19, 21].map((index) => method(index, vector))

function withString(name, fn) {
  const text = [null]
  check(createString(name, name.length, text))
  try {
    return fn(text[0])
  } finally {
    deleteString(text[0])
  }
}

// 自建队列要求主线程继续处理消息直至关闭完成，系统异常时限制退出等待时间
async function closeQueue(controller) {
  const pending = [null],
    info = [null],
    state = [0]
  try {
    shutdown(controller, pending)
    query(pending[0], iid('00000036-0000-0000-c000-000000000046'), info)
    const deadline = performance.now() + 500
    do {
      status(info[0], state)
      if (state[0] !== 0) return
      await new Promise((resolve) => setTimeout(resolve, 10))
    } while (performance.now() < deadline)
  } finally {
    if (info[0]) release(info[0])
    if (pending[0]) release(pending[0])
    release(controller)
  }
}

// 线程已有调度队列时借用它，只有自己创建的队列才需要在退出时关闭
let queueReady = false
function ensureDispatcher() {
  if (queueReady) return
  const statics = [null]
  const queue = [null]
  withString('Windows.System.DispatcherQueue', (name) =>
    check(factory(name, iid('a96d83d7-9371-4517-9245-d0824ac12c74'), statics)),
  )
  try {
    currentQueue(statics[0], queue)
  } finally {
    release(statics[0])
  }
  if (queue[0]) {
    release(queue[0])
  } else {
    const options = ffi.struct({ size: 'int', thread: 'int', apartment: 'int' })
    const create = ffi
      .load('CoreMessaging.dll')
      .func('CreateDispatcherQueueController', 'long', [options, out])
    const controller = [null]
    check(create({ size: ffi.sizeof(options), thread: 2, apartment: 0 }, controller))
    const { app } = require('electron')
    app.once('will-quit', async (event) => {
      event.preventDefault()
      try {
        await closeQueue(controller[0])
      } catch (error) {
        if (process.argv.includes('--pet-smoke')) console.warn(error)
      } finally {
        // 所有窗口及托盘都已关闭，不重复执行 before-quit
        app.exit(0)
      }
    })
  }
  queueReady = true
}

function createBackdrop(hwnd) {
  ensureDispatcher()
  // 每次成功取得一个接口都拥有一次引用，初始化中途失败时也按相反顺序归还
  const references = []
  function take(fn, ...args) {
    const result = [null]
    fn(...args, result)
    if (!result[0]) throw Error('Windows Composition 接口不可用')
    references.push(result[0])
    return result[0]
  }
  const as = (obj, id) => take(query, obj, iid(id))
  function dispose() {
    while (references.length) release(references.pop())
  }
  try {
    const compositor = withString('Windows.UI.Composition.Compositor', (name) =>
      take((result) => check(activate(name, result))),
    )
    const desktop = as(compositor, '29e691fa-4567-4dca-b319-d0f207eb6807')
    // 使用下层目标，上层留给 Chromium 绘制文字、控件及交互
    const target = as(take(windowTarget, desktop, hwnd, 0), 'a1bea8ba-d726-4663-8129-6b5e7927ffa6')
    const sprite = take(createSprite, as(compositor, 'b403ca50-7f8c-4e83-985f-cc45060036d8'))
    const visual = as(sprite, '117e202d-a859-4c89-873b-c2aa566788e3')
    const brush = take(hostBackdrop, as(compositor, 'c9dd8ef0-6eb1-4e3c-a658-675d9c64d4ab'))
    const clip = take(rectangle, as(compositor, 'd3483fad-9a12-53ba-bfc8-88b7ff7977c6'))
    setBrush(sprite, as(brush, 'ab0d7608-30c0-40e9-b568-b60a6bd1fb46'))
    setClip(visual, as(clip, '1ccd2a52-cfc7-4ace-9983-146bb8eb6a3c'))
    setRoot(target, visual)
    return {
      resize(width, height, radius) {
        setRight(clip, width)
        setBottom(clip, height)
        for (const set of setRadii) set(clip, { x: radius, y: radius })
        setSize(visual, { x: width, y: height })
      },
      dispose,
    }
  } catch (error) {
    dispose()
    throw error
  }
}

module.exports = { createBackdrop }
