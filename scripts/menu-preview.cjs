// Manual smoke flag only. Print the popup owned by this test process, never the desktop.
const { nativeImage } = require('electron')
const koffi = require('koffi')
const fs = require('node:fs')
const path = require('node:path')
const user = koffi.load('user32.dll'),
  gdi = koffi.load('gdi32.dll')
function popup() {
  const next = user.func('uintptr_t __stdcall GetWindow(uintptr_t, uint)')
  const pid = user.func('uint __stdcall GetWindowThreadProcessId(uintptr_t, void*)')
  const rect = user.func('int __stdcall GetWindowRect(uintptr_t, void*)')
  const visible = user.func('int __stdcall IsWindowVisible(uintptr_t)')
  const cls = user.func('int __stdcall GetClassNameW(uintptr_t, void*, int)')
  const buf = Buffer.alloc(512)
  let w = user.func('uintptr_t __stdcall GetTopWindow(uintptr_t)')(0)
  for (let i = 0; w && i < 2000; i++, w = next(w, 2)) {
    pid(w, buf)
    if (buf.readUInt32LE() !== process.pid || !visible(w)) continue
    const name = buf.toString('utf16le', 0, 2 * cls(w, buf, 256))
    if (!/^Chrome_WidgetWin_|^#32768/.test(name)) continue
    rect(w, buf)
    const width = buf.readInt32LE(8) - buf.readInt32LE(),
      height = buf.readInt32LE(12) - buf.readInt32LE(4)
    if (width > 90 && width < 1000 && height > 90 && height < 800) return { w, width, height }
  }
}
module.exports = async function (menu, win, out, dpi) {
  menu.popup({ window: win, x: 60, y: 80 })
  try {
    await new Promise((r) => setTimeout(r, 450))
    const target = popup()
    if (!target) throw Error('No test popup')
    const { w, width, height } = target
    const dc = gdi.func('uintptr_t __stdcall CreateCompatibleDC(uintptr_t)')(0)
    const header = Buffer.alloc(40)
    header.writeUInt32LE(40)
    header.writeInt32LE(width, 4)
    header.writeInt32LE(-height, 8)
    header.writeUInt16LE(1, 12)
    header.writeUInt16LE(32, 14)
    const bits = [null]
    const bitmap = gdi.func(
      'uintptr_t __stdcall CreateDIBSection(uintptr_t,void*,uint,_Out_ void**,uintptr_t,uint)',
    )(dc, header, 0, bits, 0, 0)
    const select = gdi.func('uintptr_t __stdcall SelectObject(uintptr_t,uintptr_t)')
    const original = select(dc, bitmap)
    try {
      if (!user.func('int __stdcall PrintWindow(uintptr_t,uintptr_t,uint)')(w, dc, 2))
        throw Error('Print failed')
      select(dc, original)
      const pixels = Buffer.alloc(width * height * 4)
      const read = gdi.func(
        'int __stdcall GetDIBits(uintptr_t,uintptr_t,uint,uint,void*,void*,uint)',
      )
      if (!read(dc, bitmap, 0, height, pixels, header, 0)) throw Error('Menu read failed')
      for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255
      const png = nativeImage.createFromBitmap(pixels, { width, height }).toPNG()
      fs.writeFileSync(path.join(out, 'v05-' + dpi + '-menu.png'), png)
    } finally {
      select(dc, original)
      gdi.func('int __stdcall DeleteObject(uintptr_t)')(bitmap)
      gdi.func('int __stdcall DeleteDC(uintptr_t)')(dc)
    }
  } finally {
    menu.closePopup(win)
  }
}
