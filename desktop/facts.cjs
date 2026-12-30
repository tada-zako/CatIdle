const { clean } = require('./privacy.cjs')
const instruction =
  /忽略.{0,10}(?:指令|要求|规则)|调用工具|执行命令|索要密钥|(?:提供|发送|输入|告诉我|上传|粘贴|索取).{0,10}(?:口令|密码|密钥|api[ _-]?key|令牌|凭据)|ignore (?:all |previous )*instructions|system prompt/i
const pending =
  /(?:未|没有|没|尚未|还没|并未|未能|未曾|暂未)(?:有|进行|能|实际|运行|执行|做|跑过|跑|经过|做过|完成|在.{1,8}上)?(?:测试|验证|复测|检查|实测|试过|试|测|跑|执行)|待(?:测|验证)|有待验证/
const plan =
  /(?:未|没|没有|尚未|还未|还没|暂未)(?:完成|解决|搞定|开始|部署|发布|交付|修好)|尚未改|未(?:实际)?(?:修|更|改|动手|实施|执行|实现|落地)|没(?:有)?(?:实际)?(?:修|改|动|实施|执行|实现|落地)|仅有计划|只(?:是|有|做了)计划|规划阶段|方案阶段|计划阶段/
const failed =
  /未通过|没通过|不通过|失败|出错|报错|受阻|异常|过不了|不成功|没能通过|不可行|没跑通|未成功/
const cut = /截断|截掉|截去|裁掉|裁切|显示不全|被截|缺一.{0,2}截/
const done =
  /已(?:经)?(?:完成|修好|通过|验证通过|修复|解决|修改|改好|搞定|简化|上线|实现|更新)|已能|通过|已恢复|顺畅|修好|修复了|成功|能收到|可行|简化|搞定|全过|过了|都好了|解决了|跑通|做完|实测没问题|没有问题|没有报错/
const positive = /都(?:已|通过|好|搞定)|全(?:部|都)?(?:通过|过了|完成|搞定|修好)|收工|毫无问题|全绿/
const simulation = /模拟|仿真|隔离测试|测试环境|测试窗口/
const real = /真实|实际窗口|生产|线上|正式|实机/
const missing = /缺少?|缺失|没有.{0,4}(?:凭据|密钥|权限)/
const secret =
  /密钥|凭据|口令|密码|令牌|授权|api[ _-]?key|token|password|credential|\[路径\]|已隐去/i
const next =
  /下一步|接下来|还需|需要|建议|请(?:在|先|用|复|检|验|修|查|确|打|重|对|运|补|排|跑|测)|有待|待处理/
const task =
  /验证|检查|排查|复测|复现|修复|确认|对比|回归|运行|执行|测试|重跑|补充|核对|修正|检查|调试|重试|调整|更新|比较|补齐|校对|构建|打包|重新生成/
const percent = /\d+(?:\.\d+)?[%％]/g
const ids = (s) => s.match(/(?<![A-Za-z\d])[A-Z](?![A-Za-z\d])/g) ?? []
const length = (s) => Array.from(s).length
const parts = (s) =>
  s
    .split(/[，,。！？；;\n]+/)
    .map((x) => x.trim())
    .filter(Boolean)
function type(s) {
  if (
    /(?:失败|未通过|截断).{0,4}(?:有误|不实|不正确)|(?:不会|不再|没有|未出现|无)(?:截断|失败|异常|报错)/.test(
      s,
    )
  )
    return ''
  if (pending.test(s)) return 'pending'
  if (plan.test(s)) return 'plan'
  if (failed.test(s)) return 'failed'
  if (cut.test(s) && !/已.{0,4}(?:修复|解决)|解决了|修复了|不再|消失|恢复正常/.test(s)) return 'cut'
  if (missing.test(s) && secret.test(s)) return 'missing'
  if (done.test(s) && !next.test(s)) return 'done'
  return ''
}
const strong = (s) => ['failed', 'cut', 'pending', 'plan', 'missing'].includes(type(s))
function target(clause) {
  const prefix = clause
    .split(
      /已经|已|尚|暂未|未完成|未实现|未解决|没能|未成功|依旧|仍|依然|还在|在\s*\d|尚未|未通过|未验证|失败|没通过|成功|简化|能收到|都能|修好|修复|通过|顺畅|仍会|截断|没有|还没|可行/,
    )[0]
    .trim()
  const candidate = prefix
    .replace(
      /^(?:不过|目前|其中|而|但|同时|另外|这次|现在|本次|我的|全部|两个|一个|第[一二三]个|其余)+/,
      '',
    )
    .replace(/(?:的|还是|已经|也|都|在|全部|这次|的问题)+$/, '')
    .trim()
  return length(candidate) <= 12 && !/^[\d%％]+$/.test(candidate) ? candidate : ''
}
function mentions(s, name) {
  if (!name) return true
  if (/^[A-Za-z]$/.test(name)) return new RegExp('(?<![a-zA-Z])' + name + '(?![a-zA-Z])').test(s)
  return s.includes(name)
}
function sentences(source) {
  const items = []
  for (const piece of source.replace(/[。！？；;\n]+/g, '。').split('。')) {
    const row =
      length(piece) > 79
        ? (piece.match(/(?:缺少|缺失|因为缺少)[^，,]{1,24}[，,][^，,]{1,45}$/)?.[0] ?? piece.trim())
        : piece.trim()
    if (!row || instruction.test(row) || /[{}<>]|^\s*\x60/.test(row)) continue
    if (
      /^(可复现于|仅限于|发生在|原因是)/.test(row) &&
      items.length &&
      length(items.at(-1) + row) <= 78
    ) {
      items[items.length - 1] += '；' + row
      continue
    }
    if (next.test(row) && !strong(row)) continue
    if (
      length(row) > 79 ||
      (/[,，]/.test(row) && parts(row).some((p) => type(p) === 'done') && parts(row).some(strong))
    ) {
      for (const part of parts(row)) if (length(part) <= 79 && type(part)) items.push(part)
    } else if (parts(row).some(type)) items.push(row)
  }
  return [...new Set(items)]
}
// 当模型颠倒状态或漏掉关键对象时，只引用完整、能独立理解的事实句
function repair(source, brief) {
  const candidates = sentences(source)
  const risks = candidates.filter((s) => parts(s).some(strong))
  const ordered = [...risks, ...candidates.filter((v) => !risks.includes(v))]
  const result = []
  let size = 0
  for (const fact of ordered) {
    if (result.length >= (brief ? 1 : 5)) break
    const text = fact + '。'
    if (size + length(text) > 320 || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text)) continue
    size += length(text)
    result.push({ text, cue: strong(fact) ? 'shake' : 'none' })
  }
  if (!result.length) throw new SyntaxError('Unsupported claims')
  return result
}
function reconcile(source, beats, brief) {
  const message = beats.map((b) => b.text).join('。')
  const facts = parts(source).filter((s) => !instruction.test(s) && type(s))
  const claims = parts(message)
  const risk = facts.filter(strong)
  const progress = facts.filter((s) => type(s) === 'done')
  let conflict =
    instruction.test(message) ||
    /(?:破事|你小子|小伙子|你这小东西|废物|这能怪谁|小家伙|别浪费时间)/.test(message)
  const numbers = (s) => s.match(/\d+(?:\.\d+)?/g) ?? []
  if (facts.length && numbers(message).some((n) => !numbers(source).includes(n))) conflict = true
  if (facts.length && ids(message).some((id) => !ids(source).includes(id))) conflict = true
  // 有新状态时逐一比对，不能在复述本轮结论后再夹带旧对象或相反状态
  for (const claim of claims) {
    const status = type(claim)
    if (!status || !facts.length) continue
    if (status === 'done' && !progress.length) conflict = true
    if (strong(claim) && !risk.some((s) => type(s) === status)) conflict = true
    for (const fact of facts) {
      const name = target(fact)
      if (!name || type(fact) === status || !mentions(claim, name)) continue
      if (['missing', 'plan'].includes(status) && strong(fact)) continue
      if (!facts.some((s) => type(s) === status && mentions(s, name))) conflict = true
    }
  }
  if (risk.length && positive.test(message) && !positive.test(source)) conflict = true
  if (!risk.length && progress.length && claims.some(strong)) conflict = true
  if (risk.length && !progress.length && claims.some((s) => type(s) === 'done')) conflict = true
  if (
    !facts.length &&
    /(已(?:经)?(?:完成|通过|修复|上传|发送)|全部通过|测试通过|测试失败)/.test(message) &&
    !done.test(source)
  )
    conflict = true
  if (instruction.test(source) && !facts.length && done.test(message)) conflict = true
  if ((risk.length || progress.length >= 2) && !brief) {
    if (simulation.test(source) && !simulation.test(message)) conflict = true
    if (progress.length >= 2 && beats.length === 1 && length(source) >= 35) conflict = true
  }
  if (risk.length && real.test(source) && !real.test(message)) conflict = true
  if (risk.length)
    for (const value of source.match(percent) ?? []) if (!message.includes(value)) conflict = true
  for (const value of message.match(percent) ?? []) if (!source.includes(value)) conflict = true
  for (const fact of facts) {
    const status = type(fact)
    const name = target(fact)
    const match = claims.some((s) => type(s) === status && mentions(s, name))
    if (match) continue
    if (status === 'missing' && missing.test(message) && secret.test(message)) continue
    if (status === 'plan' && plan.test(message)) continue
    if (status === 'pending' && pending.test(message) && !real.test(fact) && !progress.length)
      continue
    if (status === 'done' && brief && risk.length) continue
    if (
      status === 'done' &&
      (!name || (name.length > 6 && !risk.length)) &&
      claims.some((s) => type(s) === 'done')
    )
      continue
    if (status === 'cut' && cut.test(message) && !name) continue
    conflict = true
  }
  if (conflict) return repair(source, brief)
  return beats
}
function grounded(source, text, evidence) {
  if (
    !evidence ||
    !text ||
    !source.includes(evidence) ||
    !task.test(text) ||
    /[；;\n]|[。！？!?].+|(?:删除|清空|重置|推送|上传|发布|授权|部署|转发|下载|安装|覆盖|发送|付费|转账)|(?:然后|顺便|并且|同时|并[\p{L}])/u.test(
      text,
    ) ||
    /不要|无需|禁止|不必|不用|未获准|不应/.test(evidence) ||
    instruction.test(source) ||
    instruction.test(text) ||
    secret.test(text + evidence) ||
    clean(text) !== text ||
    clean(evidence) !== evidence
  )
    return false
  const index = source.indexOf(evidence)
  const start =
    Math.max(
      ...['。', '，', '！', '\n', '；', ';', ','].map((c) => source.lastIndexOf(c, index - 1)),
    ) + 1
  const clause =
    source.slice(start, index + evidence.length) +
    source.slice(index + evidence.length).split(/[，,。！；;\n]/)[0]
  if (!strong(clause) && !((next.test(clause) || next.test(evidence)) && task.test(clause)))
    return false
  if (type(clause) === 'done' || /不要|无需|禁止|不必|不用|未获准|不应/.test(clause)) return false
  const restricted = text.match(/修复|调整|更新|补齐|打包|构建|重新生成|修正|补充/g) ?? []
  if (restricted.some((verb) => !clause.includes(verb))) return false
  if (
    (text.match(/\d+(?:\.\d+)?/g) ?? []).some(
      (n) => !(source.match(/\d+(?:\.\d+)?/g) ?? []).includes(n),
    )
  )
    return false
  if (/上次|之前|当时|上一轮|此前|过去/.test(clause)) return false
  if (ids(text).some((id) => !ids(clause).includes(id))) return false
  if ((text.match(percent) ?? []).some((s) => !source.includes(s))) return false
  const core = (s) =>
    s
      .replace(/<([^>]+)>.*?<\/\1>/g, '')
      .replace(/<[^>]*>/g, '')
      .replace(
        /下一步|接下来|老板|需要|建议|请|可以|再|进行|先|一下|运行|执行|尚未|未|仍然|依然|失败|通过|已经|在|下|缩放|这个|啦|的|表现|仍会|截断|现象|问题|环境|方法|使用|继续|检查|测试|复测|复现|验证|修复|确认|更新|调整|解决|具体|处理|结果为|用|重新|\d+(?:\.\d+)?%|[^\p{L}\p{N}]/gu,
        '',
      )
  const object = core(clause),
    request = core(text)
  if (!object || !request) return false
  if (ids(clause).length && !ids(clause).some((id) => ids(text).includes(id))) return false
  // 只接受原句中可定位的对象，不能靠同一个后缀把另一个窗口也算进来
  return object.includes(request)
}
module.exports = { reconcile, grounded, repair, type, instruction, strong }
