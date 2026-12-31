// Development-only deterministic video from the live rig and its particle layer.
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const path = require('node:path')

function makePreview() {
  const { pet, p, draw, sparks } = window.testPet
  const c = document.createElement('canvas')
  c.width = 600
  c.height = 768
  const ctx = c.getContext('2d')
  const backdrop = ctx.createLinearGradient(0, 0, 240, 768)
  backdrop.addColorStop(0, '#161832')
  backdrop.addColorStop(1, '#494479')
  pet.setMode(true)
  pet.setMode(false)
  pet.blink = pet.clock + 1.65
  const stops = [
    [0, 100, 1120],
    [21, 0, 820],
    [42, 1720, 710],
    [53, 1780, 666],
    [73, 730, 500, true],
    [87, 730, 500],
    [115, 90, 740],
    [152, 1155, 575, true],
    [164, 1155, 575],
    [190, 1660, 1240],
    [234, 590, 1070, true],
    [248, 590, 1070],
    [267, 180, 1350],
    [302, 1005, 1030, true],
    [312, 1005, 1030],
    [344, 1450, 1290],
    [361, 1720, 1370],
  ]
  let click = -100
  window.previewFrame = (i) => {
    const next = stops.findIndex((s) => s[0] > i)
    const [a, ax, ay, tap] = stops[next - 1],
      [b, bx, by] = stops[next]
    const k = (1 - Math.cos((Math.PI * (i - a)) / (b - a))) / 2
    const x = ax + (bx - ax) * k,
      y = ay + (by - ay) * k
    if (a === i && tap) {
      window.hitRig(x, y)
      click = i
    }
    for (let j = 0; j < 2; j++)
      pet.tick(1 / 60, { gx: Math.tanh((x - 795) / 1030), gy: Math.tanh((944 - y) / 1190), near: true })
    draw(1 / 30)
    ctx.fillStyle = backdrop
    ctx.fillRect(0, 0, c.width, c.height)
    const r = p.canvas.getBoundingClientRect()
    const scale = 658 / p.canvas.clientHeight
    const left = 300 - (p.canvas.clientWidth * scale) / 2
    const top = 730 - (86 + p.canvas.clientHeight) * scale
    ctx.drawImage(
      p.canvas,
      left + (r.left - p.canvas.offsetLeft) * scale,
      top + (r.top - sparks.canvas.offsetTop) * scale,
      r.width * scale,
      r.height * scale,
    )
    ctx.drawImage(
      sparks.canvas,
      left,
      top,
      sparks.canvas.clientWidth * scale,
      sparks.canvas.clientHeight * scale,
    )
    ctx.save()
    ctx.translate(300 + ((x - 864) * 658 * 0.985) / 2304, 401 + ((y - 1152) * 658 * 0.985) / 2304)
    const t = (i - click) / 12
    if (t < 1) {
      ctx.globalAlpha = 1 - t
      ctx.beginPath()
      ctx.arc(0, 0, 9 + 38 * t, 0, 2 * Math.PI)
      ctx.lineWidth = 3
      ctx.strokeStyle = '#fff8fe'
      ctx.stroke()
    }
    ctx.globalAlpha = 0.95
    ctx.fillStyle = '#fff8fc'
    ctx.strokeStyle = '#361d49'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 2.6
    const cursor = new Path2D('M0 0L3 31L10 24L16 36L23 32L17 21L27 20Z')
    ctx.fill(cursor)
    ctx.stroke(cursor)
    ctx.restore()
    return c.toDataURL('image/jpeg', 0.96).split(',')[1]
  }
}
module.exports = async (run, out) => {
  await run('(' + makePreview.toString() + ')()')
  const target = path.join(out, 'CatIdle-v' + require('../package.json').version + '-preview.mp4')
  const encoder = spawn(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      '30',
      '-vcodec',
      'mjpeg',
      '-i',
      'pipe:0',
      '-an',
      '-c:v',
      'libx264',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      target,
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const done = once(encoder, 'close')
  try {
    for (let i = 0; i < 360; i++) {
      const frame = await run('previewFrame(' + i + ')')
      if (!encoder.stdin.write(Buffer.from(frame, 'base64'))) await once(encoder.stdin, 'drain')
    }
  } finally {
    encoder.stdin.end()
  }
  const [code] = await done
  if (code !== 0) throw Error('Preview encode failed')
}
