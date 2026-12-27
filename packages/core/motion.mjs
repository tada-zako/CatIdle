// All hit zones are in the tilted model's original 1728 x 2304 coordinates.
export function zone(x, y) {
  if (x > 415 && x < 875 && y < 308) return 'curl'
  if (x > 1010 && x < 1290 && y > 425 && y < 850) return 'star'
  if (x < 495 && y < 735 && y < 1.18 * x + 300 && y < 870 - x * 0.91) return 'earR'
  if (x > 848 && y < 560 && y < 0.91 * x - 475) return 'earL'
  if (y > 1110 && y < 1600 && x > 490 + (y - 1110) * 0.36 && x < 760 + (y - 1110) * 0.28) return 'hand'
  if (x > 432 && x < 1090 && y > 1058 - 0.27 * (x - 520) && y < 1240) return 'cheek'
  if (y < 884) return 'head'
  return 'body'
}
export const clamp = (n, min, max) => Math.max(min, Math.min(n, max))
const smooth = (x) => {
  x = clamp(x, 0, 1)
  return x * x * (3 - 2 * x)
}
const rise = (t, start, duration) => smooth((t - start) / duration)
const pulse = (t, start, end, attack = 0.22, release = 0.37) =>
  rise(t, start, attack) * (1 - rise(t, end - release, release))
const twitch = (t) => (t < 0 ? 0 : Math.sin(t * 17) * Math.exp(-4 * t) * 1.32)
const lerp = (x, y, f) => x + (y - x) * f

// Analytic damped oscillator. Impulses add velocity, never a persistent scale.
class Spring {
  constructor(frequency, decay) {
    this.w = frequency
    this.d = decay
    this.x = this.v = 0
  }
  hit(force) {
    this.v = clamp(this.v + force * this.w * 1.58, -2 * this.w, 2 * this.w)
  }
  step(dt) {
    const { x, v, w, d } = this
    const c = Math.cos(w * dt),
      s = Math.sin(w * dt),
      e = Math.exp(-d * dt)
    this.x = e * (x * c + ((v + d * x) * s) / w)
    this.v = e * (v * c - ((v * d + (w * w + d * d) * x) * s) / w)
    if (Math.abs(this.x) + Math.abs(this.v / w) < 0.003) this.x = this.v = 0
    return clamp(this.x, -1, 1)
  }
}

const idleActions = ['smirk', 'cat', 'earR', 'earL', 'wink', 'peek', 'nod', 'shake']
export const parameterNames = [
  'AngleX',
  'AngleY',
  'AngleZ',
  'EyeBallX',
  'EyeBallY',
  'EyeLOpen',
  'EyeROpen',
  'BrowLY',
  'BrowRY',
  'BodyAngleX',
  'BodyAngleY',
  'BodyAngleZ',
  'Breath',
  'FlickL',
  'FlickR',
  'Curl',
  'DropLong',
  'DropShort',
  'StrandL',
  'StrandR',
  'Look',
  'Grin',
  'Flush',
]

export class Pet {
  constructor(player, random = Math.random) {
    this.p = player
    this.rng = random
    this.clock = 0
    this.blink = 2
    this.lastRub = -10
    this.params = parameterNames.map((k) => [k, player.parameters.indexOf('Param' + k)])
    if (this.params.some(([, i]) => i < 0)) throw new Error('需要 CatIdle v3 模型')
    // The built-in glance and blink would fight the authored eye keys in both modes.
    player.rt.p2l_behaviors(player.rig, 0)
    this.setMode(false)
  }
  setMode(loop) {
    if (loop === this.loop) return
    this.loop = loop
    this.action = null
    this.impact = new Spring(22, 8.8)
    this.tilt = new Spring(16, 7)
    this.bounce = this.sway = this.lift = 0
    this.x = this.y = this.headX = this.headY = this.bodyX = this.bodyY = this.hairX = 0
    this.taps = []
    this.touch = null
    this.still = 0
    this.near = false
    this.notice = -10
    this.lastX = this.lastY = 0
    this.drowsy = 0
    this.p.rt.p2l_clear_parameter_overrides(this.p.rig)
    this.p.play(loop ? 'Idle' : null)
    this.next = this.clock + 28 + this.rng() * 22
  }
  react(kind) {
    if (this.loop) return
    this.action = { kind, at: this.clock }
    this.next = this.clock + 32 + this.rng() * 30
    this.blink = this.clock + 3.7
  }
  tap(part, x = 800) {
    if (this.loop) return
    const side = part === 'earR' ? 1 : part === 'earL' || part === 'star' ? -1 : x < 800 ? 1 : -1
    this.touch = { part, at: this.clock }
    this.impact.hit({ head: 1, body: 0.85, cheek: 0.71, hand: 0.5 }[part] ?? 0.42)
    this.tilt.hit(side * (part === 'cheek' ? 1 : part === 'head' ? 0.15 : 0.56))
    this.taps = this.taps.filter((t) => this.clock - t < 1.55)
    this.taps.push(this.clock)
    const single = { head: 'pet', cheek: 'smirk', body: 'cat', star: 'wink', curl: 'cat', hand: 'peek' }
    const kind = this.taps.length >= 4 ? 'shy' : this.taps.length >= 2 ? 'wink' : single[part] || part
    this.react(kind)
  }
  drop(dx, dy) {
    if (this.loop) return
    this.tilt.hit(0.96 * dx)
    this.impact.hit(0.25 + 0.35 * Math.hypot(dx, dy) + 0.24 * dy)
  }
  get springActive() {
    return !!(this.impact.v || this.tilt.v || this.impact.x || this.tilt.x)
  }
  stroke() {
    if (this.clock - this.lastRub < 2.8 || this.loop) return false
    this.lastRub = this.clock
    this.react('pet')
    this.tilt.hit(-0.32)
    return true
  }
  tick(dt, { gx = 0, gy = 0, idle = false, drag = 0, dragY = 0, near = false } = {}) {
    const p = this.p
    this.clock += dt
    if (this.loop) {
      p.update(dt)
      return
    }
    const t = this.clock
    if (!idle && t >= this.next) this.react(idleActions[Math.floor(this.rng() * idleActions.length)])
    if (t > this.blink + 0.38) this.blink = t + 2.5 + this.rng() * 4.2
    const ease = (speed) => 1 - Math.exp(-dt * speed)
    const compression = this.impact.step(dt)
    this.bounce = clamp(compression, -0.42, 1)
    const lean = this.tilt.step(dt)
    this.sway = lerp(this.sway, drag, ease(11))
    this.lift = lerp(this.lift, dragY, ease(11))
    this.drowsy = clamp(this.drowsy + dt * (idle ? 0.66 : -2.9), 0, 1)
    const sleep = smooth(this.drowsy),
      awake = 1 - sleep
    const u = this.action ? t - this.action.at : 10
    const kind = this.action?.kind
    const is = (k) => kind === k
    const age = t - (this.touch?.at ?? -10)
    const touched = (part) => this.touch?.part === part && age < 1.5
    const peek = is('peek') ? pulse(u, 0, 1.35) : 0
    const nod = is('nod') ? pulse(u, 0, 1.7, 1.1, 0.26) : 0
    const startle = is('nod') ? twitch(u - 1.42) : 0
    const shake = is('shake') ? Math.sin(14 * u) * pulse(u, 0, 1.15, 0.15, 0.54) : 0

    // Follow a moving pointer eagerly, then relax if it stays far away.
    if (near && !this.near && t - this.notice > 4 && t > 0.5 && u > 3.5 && !idle) this.notice = t
    this.near = near
    const perk = twitch(t - this.notice)
    this.still += dt
    if (Math.hypot(gx - this.lastX, gy - this.lastY) > 0.012) {
      this.still = 0
      this.lastX = gx
      this.lastY = gy
    }
    const focus = near ? 1 : 1 - 0.8 * rise(this.still, 4, 2)
    const aimX = lerp(gx * focus, touched('hand') ? -0.36 : 0.76, peek)
    const aimY = lerp(gy * focus, touched('hand') ? -0.88 : 0.42, peek)
    this.x = lerp(this.x, aimX, ease(23))
    this.y = lerp(this.y, aimY, ease(23))
    this.headX = lerp(this.headX, this.x, ease(8))
    this.headY = lerp(this.headY, this.y, ease(8))
    this.bodyX = lerp(this.bodyX, this.headX, ease(4.2))
    this.bodyY = lerp(this.bodyY, this.headY, ease(4.2))
    this.hairX = lerp(this.hairX, this.bodyX, ease(5))
    const wink = is('wink'),
      shy = is('shy'),
      rub = is('pet'),
      grin = is('smirk')
    const dur = grin ? 3.4 : rub ? 2.75 : shy ? 2.1 : wink ? 2.35 : 2.5
    const a = pulse(u, 0, dur, 0.28, 0.42) * awake
    const closed = pulse(u, 0.04, dur - 0.19, 0.16, 0.27)
    const special = (wink || shy) && u >= 0.2 && u < dur - 0.46 && sleep < 0.5
    const flash = pulse(t - this.blink, 0, 0.34, 0.12, 0.15)
    const open =
      awake * (1 - flash) * (1 - (grin ? 0.26 : 0) * a) * (1 - nod + 0.17 * startle + 0.09 * perk)
    const closeBoth = rub || shy ? 1 - closed : 1
    const vx = this.headX * awake,
      vy = this.headY * awake
    const breath = (1 - Math.cos(t * ((2 * Math.PI) / 4.6))) * 0.3
    const swing = Math.sin(t * 1.16)
    const accent = is('earL') || is('earR') ? 0 : a
    const earL = is('earL') ? twitch(u) : is('earR') ? 0 : 0.42 * twitch(u - 0.13)
    const earR = is('earR') ? twitch(u) : is('earL') ? 0 : 0.65 * twitch(u)
    const trail = 0.54 * (this.hairX - this.headX) * awake - 0.55 * this.sway - 0.35 * lean
    const wave = (delay) =>
      clamp(0.16 * Math.sin(1.55 * (t - delay)) + 0.57 * twitch(u - delay) + trail, -1, 1)
    const mouth = grin ? 1 : wink ? 2 : shy || rub || is('cat') ? 3 : 0
    const values = {
      AngleX: clamp(2.85 * vx + 0.24 * swing + 1.5 * lean + 1.85 * shake - this.sway, -4.1, 4.1),
      AngleY: clamp(
        1.95 * vy + 0.43 * breath - 0.74 * sleep - 1.6 * this.bounce + this.lift - 2.15 * nod + startle,
        -3.4,
        3.2,
      ),
      AngleZ: clamp(
        0.5 * swing +
          1.02 * vx -
          1.18 * this.sway +
          (wink ? 1.05 : -0.72) * accent +
          2.05 * lean +
          1.1 * shake -
          0.8 * nod,
        -2.65,
        2.65,
      ),
      // The iris axes rotate with the tilted face.
      EyeBallX: (0.79 * this.x - 0.135 * this.y) * awake,
      EyeBallY: (0.52 * this.y - 0.18 * this.x) * awake,
      EyeLOpen: special && shy ? 0 : open * closeBoth,
      EyeROpen: special ? 0 : open * closeBoth * (wink ? 1 - closed : 1),
      BrowLY: 0.05 * breath + (grin ? 0.31 : shy ? -0.12 : 0.14) * accent,
      BrowRY: 0.06 * breath + (wink ? 0.28 : shy ? -0.12 : 0.07) * accent,
      BodyAngleX: 0.24 * swing + 0.81 * this.bodyX * awake - 0.48 * this.sway,
      BodyAngleY: breath * 0.64 - 0.16 + 0.5 * this.bodyY * awake - 0.65 * this.bounce,
      BodyAngleZ: -0.19 * swing + 0.37 * this.bodyX * awake + 0.52 * lean,
      Breath: breath,
      FlickL: clamp(
        earL +
          0.48 * perk -
          0.33 * sleep -
          0.36 * accent * (rub || shy) +
          0.7 * startle +
          (touched('earL') ? 0.73 * twitch(age - 0.31) : 0),
        -1,
        1,
      ),
      FlickR: clamp(
        earR +
          0.32 * perk -
          0.28 * sleep -
          0.42 * accent * (rub || shy) +
          0.62 * startle +
          (touched('earR') ? 0.73 * twitch(age - 0.31) : 0),
        -1,
        1,
      ),
      Curl: clamp(-wave(0.2) - 0.25 * vx + (touched('curl') ? 1.55 * twitch(age) : 0), -1, 1),
      DropLong: clamp(wave(0.19) + (touched('star') ? 1.2 * twitch(age) : 0), -1, 1),
      DropShort: clamp(0.82 * wave(0.07) - (touched('star') ? 0.74 * twitch(age) : 0), -1, 1),
      StrandL: wave(0.29),
      StrandR: 0.72 * wave(0.4),
      Look: special ? (shy ? 2 : 1) : 0,
      Grin: mouth && a > 0.07 ? mouth - 0.4 * (1 - a) : 0,
      Flush: (shy ? 0.97 : grin ? 0.68 : rub ? 0.65 : wink ? 0.5 : 0.22) * a,
    }
    for (const [name, index] of this.params) p.rt.p2l_set_parameter(p.rig, index, values[name])
    p.update(dt)
    return values
  }
}
