# 开发与验证

本文说明 v0.7.3 的 Windows 桌宠、共享动画和 Web 宿主。当前验证范围和待复测项见[维护交接](handoff.md)，旧版设计示例见[交互原型归档](archive/companion-preview/README.md)。

## 现在该看哪里

| 需要 | 入口 |
| --- | --- |
| 产品边界和界面入口 | [维护交接](handoff.md) |
| 用户如何和桌宠相处 | [陪伴交互约定](companion.md) |
| 当前版本如何运行、接入或撤销 | [桌宠指南](desktop.zh-CN.md) |
| 便携包发布说明 | [版本说明](release.md) |
| 复查过去的结论 | [历史计划与验证](archive/README.md) |

日常生成与项目授权各自独立，周额度单独只读。验证只用临时目录、虚构输入、回环服务、模拟 App Server 和已有离线模型。保留个人配置、Hook、账号、系统剪贴板和前台任务原状。

## 模块

| 路径 | 职责 |
| --- | --- |
| `packages/core/player.mjs` | 创建 WebGL 场景，加载 WASM 和指定模型，渲染、透明度检测与资源释放 |
| `packages/core/motion.mjs` | CatIdle v3 参数、视线、阻尼弹簧、待机、表情和循环模式 |
| `packages/core/interaction.mjs` | 命中部位、触摸手势、拖动速度和指针到模型坐标的转换 |
| `packages/core/effects.mjs` | 角色底边回弹、星光和爱心粒子 |
| `web/` | 浏览器宿主、双语文案、星月夜空与响应式布局 |
| `desktop/` | 透明窗口、托盘、原生拖动、语录、偏好、IPC 与渲染器适配 |
| `desktop/companion.cjs` | 托盘动作、设置窗口、条件注册的组合键与主进程协调 |
| `desktop/hooks.cjs`、`desktop/hook.cjs` | 项目级与用户级 Hook 合并、修复与撤销、进程间命名管道、异步命令入口 |
| `desktop/trust.cjs` | 用户触发的 Codex 命令与审核状态核对 |
| `desktop/preferences.cjs`、`desktop/ui/settings.mjs` | 人设与旧配置迁移、服务地址、系统加密凭据、独立的陪伴和项目授权 |
| `desktop/context.cjs`、`desktop/privacy.cjs`、`desktop/generate.cjs`、`desktop/facts.cjs` | 按来源选择并清理模型字段、一次性 Chat Completions 请求、口述与建议校验 |
| `desktop/daily.cjs`、`desktop/lines.cjs`、`desktop/chatter.cjs`、`desktop/ui/wheel.mjs` | 陪伴事件、离线台词、近期互动、随机闲聊与每日问候、轮盘命中 |
| `desktop/questions.cjs`、`desktop/notices.cjs`、`desktop/ui/notice.mjs` | 线程和轮次的提问配对、单气泡调度、段落动作、标记、暂存和复制 |
| `desktop/todos.cjs`、`desktop/reminders.cjs`、`desktop/todo-panel.cjs`、`desktop/ui/todos.mjs`、`desktop/ui/schedule.mjs` | 清单与角标、月历和时分草稿、批次、提醒展示回执与编辑窗口 |
| `desktop/store.cjs`、`desktop/memory.cjs`、`desktop/ui/memory.mjs` | 便签和记忆各自的原子存储、总结原文、长期记录的来源与权限、修正与清空 |
| `desktop/history.cjs`、`desktop/ui/history.mjs` | 仅内存的五来源事件、请求和展示记录、脱敏、筛选与清空 |
| `desktop/quota-client.cjs`、`desktop/quota.cjs` | 独立的标准流读取客户端、周窗口识别、更新合并、失效和提醒去重 |
| `desktop/files.cjs`、`scripts/portable-files.mjs` | 前者仅公开可渲染资源。后者为 Windows 包增加主进程、预加载、原生依赖、署名和自检入口 |
| `vendor/psd2live/` | 已核对的 Web 播放器、WASM 及许可 |
| `desktop/selftest/` | 随包提供的隔离自检，仅在冒烟模式加载，覆盖安装、升级、窗口、提醒、记忆与额度 |
| `tests/` | Node 测试和便携包重启验证 |
| `scripts/` | 模型校验、打包、站点生成与发布验证 |

## 复用核心

桌面适配器见 [desktop/ui/pet.mjs](../desktop/ui/pet.mjs)。核心不引用 Electron 或 Node。宿主提供两个底边对齐的画布、模型 URL、帧时钟和客户端坐标。角色画布使用底部中心作为变换原点，特效画布不接收指针事件。

```js
import { createScene } from './packages/core/player.mjs'

const scene = await createScene({ canvas, effects, modelUrl })
scene.advance(1 / 60, { x, y }, { follow: true, dragging: false, hover: false })
const hit = scene.opaque(x, y)
if (hit) scene.input.tap(scene.targetAt(x, y), x, y, true)
```

上面是单帧调用顺序。实际宿主用 requestAnimationFrame 传入秒为单位的帧间隔，在绘制后立即判断命中，在点击事件中才调用 tap。挂载结束时调用 `scene.dispose()`。[网页宿主](../web/main.mjs) 与桌面共享同一套模块，浏览器需通过 HTTP(S) 加载资源，WASM 文件使用 `application/wasm`。不要将本地开发目录整体发布为站点。

## Web 预览和静态导出

[网页脚本](../scripts/web.mjs) 从渲染资源白名单中选取运行时、模型和共享模块。开发服务器按请求生成网页配置与许可文本。静态构建使用相同的资源清单，输出只包含网页运行所需的文件。预览使用项目内的默认语录，不读取用户桌宠配置。

静态站点的根入口跳转到相对路径 `web/`。`CATIDLE_REPOSITORY` 使用 GitHub 仓库的 `owner/name` 格式。仅在 `CATIDLE_RELEASE_TAG` 与 package.json 版本对应时生成该版本的 Windows ZIP 链接。Pages 工作流会查询已发布的附件。手动预览不需要设置这些变量。

## 测试

- `npm run test:model` 核对模型 SHA-256 并执行真实 WASM 测试。请保留角色原案与参考图署名、模型说明和模型对应的参数映射。
- `npm run smoke` 使用独立的临时配置与隐藏窗口。截图写入 `smoke/`。有 FFmpeg 时可用 `npm run smoke -- --pet-preview` 录制交互短片。
- 升级运行时请复核许可、第三方依赖和运行时校验值。不要直接加载任意模型目录中的脚本。
- 本地验证使用下方独立目录命令。在同一目录执行 `npm run build` 与 `npm run verify:release`，验证 ZIP、依赖、模型与署名。

## 桌面集成

### 数据和权限

- 设置分「陪伴」「人设与记忆」「Codex 接入」「模型服务」四页。操作见[桌宠指南](desktop.zh-CN.md)。`companion.json` 仍用 v2。v1 在内存迁移，缺少人设时将旧版性格转换为文本，首次成功写入再落盘。口吻和详略统一写入人设，旧详略字段仅供兼容。主动搭话默认「偶尔」，每日问候缺省开启，保留旧用户的显式选择。新增外发和周额度默认关。损坏或未知版本保留原件。
- 只有主进程能添加、修复或撤销目录，保存时按现有 ID 全量匹配开关，新根默认仅本地。密钥用 Electron safeStorage 加密，界面只知道是否已保存。换址只做有效性校验，保存时沿用密钥、陪伴、便签及项目授权，无额外提示或确认。后续获准的请求发往新服务，保存前须核对接收方。仅在明确替换或清除时停用原密钥。服务变更取消在途请求，换址更新服务标识，旧服务的总结不会进入新请求。只接受 HTTPS 或回环 HTTP，禁止跳转。
- 逐项目模式在每个根的 `.codex/hooks.json` 追加两组异步命令。保留 `--catidle-v4` 安装标记，以便识别旧命令。检查并发修改和路径，失败回滚。暂停保留本机 Hook，停止接收并取消该根提问授权。修复和撤销只改所选 ID。移动程序后先修复再由用户审核，参见 [Codex Hooks](https://learn.chatgpt.com/docs/hooks)。
- 统一接入由用户选择 Node 的绝对路径，在有效 CODEX_HOME 写入两组异步命令，安装 ID 与项目 ID 分开。旧目录继续用原命令，统一入口只回传该已授权目录的两种验证信号，不传正文。用户切换前要求本次运行收到两种信号，重新检查静态信任，再提示确认。批量添加仅修改授权表。统一入口用 PowerShell 调用，用户提供的运行程序应可信。撤销统一安装前要求先切回或移除对应目录。
- 诊断分为安装文件、CLI 静态审核、最近收到的事件和生成结果。点核对后短暂启动 `codex.exe app-server`，用 `hooks/list({cwds:[path]})` 核对来源、两类命令、启用及信任。不能确认则保留未知。实际线程加载需同一持有者的 `hooks/list({threadId})`，仅在隔离实验中查询。不要据静态结果推断现有桌面会话已加载命令。
- 监听期间共用临时命名管道。Hook 和接收端核对安装 ID 与会话 cwd，按完整路径段取最深根，再检查暂停及外发。拒绝无法可靠归属的链接或别名。子根暂停时仍占位。每个根单独保存接收、发送最终回复及同时发送本轮提问的选择。无离线队列，诊断不落盘。

### 生成、提醒和显示

- `UserPromptSubmit` 与 `Stop` 以项目 ID、线程及轮次配对。只有该项目同时允许接收、发送回复与发送提问时，Hook 才向本地管道交付提问前 4000 字符。授权回复取末尾 6000 字符。接收端与发送前重验权限，子 Agent 与验证信号不带入生成。同一轮只消费一次。提问只在内存保留，最长 2 小时、至多 32 份。允许提问而结果先到时最多等 300 毫秒，之后仅用已有事实。参见 [Codex Hooks 的 UserPromptSubmit](https://learn.chatgpt.com/docs/hooks#userpromptsubmit)。
- 每条模型消息只组装该来源需要的字段。Hook 在截断前先清常见鉴权串与系统路径。主进程按实际密钥和截断边界再清理，服务鉴权仅进 HTTP 头。更换密钥后，本次运行用带随机盐的 HMAC 识别再次粘贴的旧值，不持久保存旧密钥。任意无标识的未知密钥和私人信息无法可靠识别。接口只接受 HTTPS 或回环 HTTP，拒绝重定向。
- 四种陪伴事件先备好本地话术。动作立刻反馈，轮盘、搭话、每日问候、便签到期的生成预算依次为 2.5、5、5、2 秒。无配置或失败用一次本地反馈。普通触摸、展开轮盘、清单、回看和额度提醒不生成。固定重播只用于隔离自检，设置中已移除入口。随机延迟和概率见[桌宠指南](desktop.zh-CN.md)。挂起清计时器，恢复重新安排。问候按本地日期在可用时占位。
- 有权生成的 Codex 轮次最多一次请求，预算 25 秒，响应超过 64000 字符拒绝。整句寒暄可本地静默。口述最多 6 段、单段 80、总计 320 码点。动作限白名单。只有进行中或受阻且有连续原文依据的后续动作才可给一条建议。遇到对象、否定、计划或未测条件错配，优先保留可核对的原句，必要时仅提示本轮结束。无依据的建议与记忆各自丢弃。
- 记录覆盖 `codex / idle / wheel / greeting / reminder`，只在内存保留最近 100 条。一个事件一行，区分本地过滤、已发、响应、展示、回退、取消和过期。清空、关闭和淘汰后旧回调无效。只记元数据，排查请求时用虚构样例核对回环服务收包。项目权限、日志开关、陪伴模式互相独立。
- 主进程按事件 ID 与页版本校验动作。普通队列至多 8 条，问候与搭话不排队。到期提醒和额度不占普通队列。切去处理提醒时保留原阅读位置，回页重验线程、轮次与授权。暂存只留内存，显式复制成功才显示回执。段落首次可见时才触发动效及空语音接口，回看不重播。Auto 按可见页字数等待 2.6～8 秒，悬停与回看暂停。快捷键只在可用时注册，Tab 需气泡聚焦。
- 按角色的可见宽度限制左右贴边，贴边缩放保留所在侧。`petFrame` 在两侧预留透明区，贴顶时气泡可改在下方。右侧放不下且左侧更宽时，星钮与扇形一起移到左侧。两边都窄时可沿上方排成浅弧。动画只移动按钮图形，命中区固定。口述可点正文翻页，日常回应可点末句收起。开合轮盘、翻页和暂存都不调用 `setBounds`，避免旧画面短暂出现在新位置。
- 设置默认 490 × 560，滚动条预留固定空间。支持原生毛玻璃的系统上，Electron 不预留外侧缩放边框，窗口显示前恢复 Win32 拖边样式。[窗口边界](../desktop/window.cjs)把 22 个逻辑像素换算成合成层的物理半径。背景就绪后再给网页内容及确认遮罩设置相同的逻辑半径，避免仅裁内容而残留整窗材质。关闭系统外阴影以免出现矩形阴影缺口。
- [原生合成](../desktop/glass.cjs)通过 Koffi 在 Windows UI 线程创建下层目标，使用 HostBackdropBrush 与 RectangleClip，保留 Chromium 的上层绘制。接口与槽位对应 Windows SDK 中的 Windows.UI.Composition、ICompositorDesktopInterop 和 Windows.System。窗口关闭后按逆序释放接口，退出时只关闭自己创建的调度队列。不要将主进程的合成模块放入渲染器白名单。
- 关闭硬件加速、开启高对比度或减少透明度、合成不可用时，回到系统整窗材质与系统圆角。旧系统继续用不透明底和窗口区域裁切。可在隔离自检中加 `--disable-gpu` 复核回退外观。
- 复查面板请在有明显纹理的测试底图上看 Windows 合成后的窗口。比较缩放前后的窗口和内容区物理坐标，查看四角、两侧、底边、确认遮罩和月历。纹理应在面板外保持清晰。网页截图只覆盖渲染内容，无法判断原生毛玻璃是否溢出。还要核对拖边、编辑焦点、角色不透明像素和透明区穿透。

### 本地数据与周额度

- `todos.json` 保存本地日期与解析后的提醒时刻。夏令时缺失或歧义拒绝。清单使用记录 ID、修订号和独立提醒 ID。调度器在启动、恢复、修改、空闲及定时复查时筛选，合并同批有效事项。展示前核对版本，实际显示或用户查看相应到期清单后再确认。落盘失败允许重试。退出期间由下一次启动补报。
- 月历先编辑草稿，「确定」后带回输入栏，保存时由主进程校验。切换待办和已完成页保留输入，完成落盘后才播放划线动画。轮盘只接收无正文的角标状态。待办显示粉点，仅日期的事项到当天或提醒进入未来 24 小时改为琥珀点，逾期仍保留，全部完成则清除。
- 「人设与记忆」展示短期事件、按目录选择的项目总结和通用长期记录。短期事件仅在内存中保留最近 12 条，完成事件不带便签正文。Codex 项目详情只进入当前目录的总结。`memory.json` 按项目 ID 存 30 份有效总结原文，按授权与服务筛选后引用最近 3 份。
- **界面与存储的差异**仍待处理。`desktop/ui/memory.mjs` 过滤有项目 ID 的长期记录，已移除目录也只展示总结。`desktop/memory.cjs` 仍会按项目保存偏好和重要节点，授权有效时同一项目仍可引用。清空总结或通用偏好不会删除项目长期记录。长期记录每个范围最多 50 条，单次最多引用 4 条，保留来源及派生权限。手工修正、删除、清空或撤权会让旧请求失去写回资格。便签和记忆分别校验版本、原子替换，出错保留原件并在界面报告。
- [Codex App Server](https://learn.chatgpt.com/docs/app-server) 的只读连接只在用户启用时启动。标准流握手后用 `account/read`（不刷新令牌）核对账号，再用 `account/rateLimits/read` 读取。轮询 5 分钟，读数 15 分钟过期，重置与账号切换均需复核。推送按额度项合并，旧连接与迟到回包无效。只接受可归属 codex 且唯一的 10080 分钟窗口。用未舍入的剩余百分比与提醒线比较，小于等于时提醒。提醒线在 5%～95% 之间按 5 个百分点调整，缺省 30%。真正显示后 `quota.json` 保存去重摘要和到期时刻。沿用旧版回执标识，同一账号同一周期改提醒线也不重复。缺重置时仅本连接去重。关闭释放本连接和计时器。

### Windows 复测命令

在 Windows x64、Node 24 和锁文件依赖下先跑相关用例，例如 `node --test tests/todos.test.mjs tests/arbitration.test.mjs`。Hook 路由测试会在临时目录创建联接点。虚拟时钟见 `tests/lifecycle.test.mjs`，四来源回环失败矩阵见 `tests/daily-cross.test.mjs`。固定重播、可控服务响应和真实离线抽测应分别计数。

`--pet-smoke` 在初始化时创建临时 userData。接入目录与密钥均为虚构数据，剪贴板使用替身。集成额外短暂显示非激活窗口、注册临时组合键、拉起回环 HTTP 服务和模拟 App Server 标准流子进程。各档串行执行，避免切换前台。不要用 `npm start` 代替隔离检查。设置 `CATIDLE_SMOKE_DIR` 后会在 `smoke/` 下分目录保存报告和本应用截图，省略则直接写入 `smoke/`。以下示例在新的 PowerShell 会话中运行。每次选择未用过的目录名。

```powershell
npm run test:model
$env:CATIDLE_SMOKE_DIR = 'daily-check-basic'
npm run smoke
$env:CATIDLE_SMOKE_DIR = 'daily-check-100'
npm run smoke -- --pet-integration --force-device-scale-factor=1
$env:CATIDLE_SMOKE_DIR = 'daily-check-150'
npm run smoke -- --pet-integration --force-device-scale-factor=1.5
$env:CATIDLE_SMOKE_DIR = 'daily-check-200'
npm run smoke -- --pet-integration --force-device-scale-factor=2 --pet-replay-frames
Remove-Item Env:CATIDLE_SMOKE_DIR
```

每步等进程正常退出。核对各目录 `result.json` 的 `passed`、实际缩放、窗口边界和回环账目。集成包含两种角色高度与顶边、底边、矮工作区，核对建议与轮盘页画布像素尺寸，检查重播时的 Win32 边界与角色下部不透明像素。`--pet-replay-frames` 追加保存测试窗口的合成帧。`--pet-cross-only` 可配合集成参数定位混合场景，仅写 `cross.json`，完整验收仍用上述命令。可选 `--pet-upgrade` 在隔离配置写入虚构 v0.6 偏好，只与冒烟、集成一起生效。源码另可用 `--pet-menu` 查看本进程菜单。

触及 Hook 路由时，在核实 `scripts/probe-codex.mjs` 使用临时 CODEX_HOME、用户目录和虚构回环服务后，只运行 `node scripts/probe-codex.mjs --unified`。无参数会附带旧实验。隔离检查不修改个人信任或接管会话。

可选 `node scripts/probe-daily.mjs` 只适用于本机已安装的 Gemma 3 和兼容的 Ollama runner。本机验证环境为 Ollama 0.9.6。脚本仅复制已有 GGUF 到临时目录，用独立本地 runner 与回环适配服务测试虚构样例，退出时回收进程和权重副本，不拉取模型。输出 `smoke/daily-offline-*.json` 供对照原始返回与最终口述。内部参数随版本变化，参考 [Ollama runner](https://github.com/ollama/ollama/blob/v0.9.6/runner/ollamarunner/runner.go) 和 [加载端](https://github.com/ollama/ollama/blob/v0.9.6/llm/server.go)。

### 生成和独立运行便携包

`CATIDLE_OUTPUT` 是 `dist/` 内的单层子目录名。构建和校验使用同一值，省略时仍写 `dist/` 并覆盖同名包。用最后一个程序提交区分同版本产物。校验器从 ZIP 读取清单、SHA-256、程序文件、原生依赖、模型、指南与署名，拒绝额外条目和路径越界。在临时目录独立解压，使用包内程序运行两遍。以下示例中 `$revision` 应取本次程序提交。

```powershell
$revision = git log -1 --format=%h -- desktop scripts packages package.json package-lock.json docs/desktop.zh-CN.md
$env:CATIDLE_OUTPUT = "daily-$revision"
$target = Join-Path 'dist' $env:CATIDLE_OUTPUT
if (Test-Path -LiteralPath $target) { throw '请为本次验证选用空目录' }
npm run build
if ($LASTEXITCODE) { throw '构建失败' }
npm run verify:release
if ($LASTEXITCODE) { throw '校验失败' }
$zip = Get-ChildItem -LiteralPath $target -Filter '*.zip' -File
$base = Join-Path $env:TEMP ('CatIdle-check-' + [guid]::NewGuid())
foreach ($mode in 'fresh', 'upgrade') {
  $dir = Join-Path $base $mode
  $work = Join-Path $dir 'run'
  New-Item -ItemType Directory -Path $work | Out-Null
  tar.exe -xf $zip.FullName -C $dir
  if ($LASTEXITCODE) { throw '解压失败' }
  $exe = Join-Path (Join-Path $dir $zip.BaseName) 'CatIdle.exe'
  $flags = @('--pet-smoke', '--pet-integration')
  if ($mode -eq 'upgrade') { $flags += '--pet-upgrade' }
  $p = Start-Process -FilePath $exe -ArgumentList $flags -WorkingDirectory $work -WindowStyle Hidden -PassThru -Wait
  if ($p.ExitCode) { throw '进程失败' }
  $report = Get-Content -Raw -Encoding UTF8 (Join-Path $work 'smoke/result.json') | ConvertFrom-Json
  if (!$report.passed -or !$report.companion.integration) { throw '缺少通过证据' }
  $report
}
node tests/portable-restart.cjs $exe
if ($LASTEXITCODE) { throw '跨进程存储复测失败' }
```

核对两个工作目录的 `smoke/result.json`、升级断言、角色及便签截图。最后一项 `tests/portable-restart.cjs` 使用包内 EXE 的 Node 模式，依次启动三个独立进程，在同一新临时目录写入、模拟次日恢复、再次打开。它核对便签、总结、近期互动和问候的落盘边界，界面仍由前两次完整启动验证。共享资源清单有改动时另在干净副本运行 `npm run build:web`，检查 `dist/site/` 无桌面文件或个人数据。此步骤仅做本地回归。

## 维护者发布流程

1. 确认 Git 提交身份和邮箱适合公开，检查源码、预览和模型的跟踪清单。不要附带私信、原插画、生产工程或本地配置。确认 [二创说明](../assets/models/README.md) 与发布用途一致。
2. 统一 package.json、锁文件、[桌宠指南](desktop.zh-CN.md)与[版本说明](release.md)里的版本。按上文从同一份源码构建并验证 Windows ZIP 和 SHA256SUMS.txt。确认分支合并未改变已测试的文件。
3. 先推送 develop 时，可在 GitHub 创建草稿，目标指定已验证的完整提交号，附上这两个文件。也可以推送版本标签，由 [Windows 工作流](../.github/workflows/release.yml) 自动构建并创建草稿。同一版本只走一条路径，避免重复建稿。
4. 核对草稿的目标、附件、校验值与署名，待主分支包含同样的改动再手动公开。拉取请求和主分支推送只触发[构建检查](../.github/workflows/check.yml)。
5. 如需更新演示页，在 Pages 设置中选择 GitHub Actions，手动运行 [Deploy CatIdle demo](../.github/workflows/pages.yml)。它只部署静态内容，同版公开附件可用时才添加下载链接。部署后检查模型、互动、作者链接和下载。

[GitHub Pages 工作流文档](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [GitHub Release 草稿](https://cli.github.com/manual/gh_release_create)
