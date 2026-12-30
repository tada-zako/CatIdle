# 开发与验证

当前为 v0.6 本地试用版的实现记录。日用候选版按 [根计划](../PLAN.md) 执行，未验收的功能不要提前写成已实现。优先从[续跑交接](handoff.md)找到下一项，再读对应模块。

## 现在该看哪里

| 需要 | 入口 |
| --- | --- |
| 目标、排除项、测试权限、停止条件 | [PLAN.md](../PLAN.md) 第 1～3、11 节 |
| 用户如何和桌宠相处 | [陪伴交互约定](companion.md) |
| 当前版本如何运行、接入或撤销 | [桌宠指南](desktop.zh-CN.md) |
| 当前分支、完成证据和未解决项 | [交接表](handoff.md) |
| 复查过去的结论 | 本文末尾历史索引，按需查阅 |

本轮沿用 v0.6 成果，启动时不读取用户自己的桌宠数据做验证。现有版本只为 Stop 记请求，UserPromptSubmit 不带正文。候选版的统一人设、四类陪伴请求、三层记忆、可选提问和只读周额度提醒见[计划第 4～10 节](../PLAN.md)，验证用回环服务与模拟 App Server。下文为当前实现与可用命令，**不需要逐条执行历史实验**。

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
| `desktop/preferences.cjs`、`desktop/generate.cjs` | 外发授权、系统加密凭据、Chat Completions 请求与校验 |
| `desktop/history.cjs`、`desktop/ui/history.mjs` | 按 Stop 建立仅内存的调用记录、脱敏、筛选与清空 |
| `desktop/notices.cjs`、`desktop/ui/notice.mjs` | 按线程作废、消息队列、分页与暂存、纯文本渲染 |
| `desktop/files.cjs` | 桌面协议和封装脚本共用的渲染资源白名单 |
| `vendor/psd2live/` | 已核对的 Web 播放器、WASM 及许可 |
| `tests/` | 无界面测试，可在没有模型时运行 |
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
- `npm run build` 后执行 `npm run verify:release`，验证 ZIP 的校验和、模型与作者署名。

## v0.6 桌面集成

### 数据和权限

- 操作步骤见[桌宠指南](desktop.zh-CN.md)。`companion.json` 使用 v2。读取 v1 时在内存迁移，首次成功写入再落盘。损坏或未知版本保留原件。项目列表只能由主进程的目录选择、修复和撤销操作改变。保存时按现有 ID 全量匹配开关，新根默认仅本地。密钥用 Electron safeStorage 加密，界面只知道是否已保存。切换服务地址撤销所有外发授权并清除旧凭据。只接受 HTTPS 或回环 HTTP，禁止跳转。
- 逐项目模式在每个根的 `.codex/hooks.json` 追加两组异步命令。保留 `--catidle-v4` 安装标记，以便识别旧命令。检查并发修改和路径，失败回滚。暂停只改变接收开关。修复和撤销只改所选 ID。移动程序后先修复再由用户审核，参见 [Codex Hooks](https://developers.openai.com/codex/hooks)。
- 统一接入由用户选择 Node 的绝对路径，在有效 CODEX_HOME 写入两组异步命令，安装 ID 与项目 ID 分开。旧目录继续用原命令，统一入口只回传该已授权目录的两种验证信号，不传正文。用户切换前要求本次运行收到两种信号，重新检查静态信任，再提示确认。批量添加仅修改授权表。统一入口用 PowerShell 调用，用户提供的运行程序应可信。撤销统一安装前要求先切回或移除对应目录。
- 诊断分为安装文件、CLI 静态审核、最近收到的事件和生成结果。点核对后短暂启动 `codex.exe app-server`，用 `hooks/list({cwds:[path]})` 核对来源、两类命令、启用及信任。不能确认则保留未知。实际线程加载需同一持有者的 `hooks/list({threadId})`，仅在隔离实验中查询。不要据静态结果推断现有桌面会话已加载命令。
- 监听期间共用临时命名管道。Hook 和接收端核对安装 ID 与会话 cwd，按完整路径段取最深根，再检查暂停及外发。拒绝无法可靠归属的链接或别名。子根暂停时仍占位。UserPromptSubmit 不传正文，Stop 只在授权时携带最终回复末尾最多 6000 字符。一次授权覆盖这个 cwd 下的整段回复。无离线队列，诊断不落盘。

### 生成和交互

- `generate` 先检查授权、取消及空文本。已授权的整句问候等可本地静默。其余最多一次兼容 Chat Completions 的请求，25 秒超时，响应文本超过 64000 字符拒绝。口述最多 6 段，各 80 码点，合计不超过 320 码点。旧 line 可转单段。只保留白名单动作和至多一条有连续原文证据的建议。保持纯文本显示。失败仅报轮次结束。证据和模型控制字段不传给气泡。
- 通过根和轮次检查后为每个 Stop 绑定一行。设置页经校验的 IPC 读取快照，按行 ID 保持展开状态。记录启动调用、HTTP 头、usage 和最终状态的回调仅能改原行，行被清除或淘汰后回调失效。仅存最近 100 条，不向磁盘写内容。记录开关单独写入偏好，不重启监听器。
- 先按线程作废旧轮次再处理静默。UUIDv7 按顺序过滤，其他 ID 只辨识最近见过的轮次。当前项之外最多排队 8 条，溢出淘汰最早等待项。设置改动会取消受影响的请求和消息。按页维护 rev 和可用动作，一轮按语义段和排版页浏览。小窗口优先按标点分屏，返回保持阅读位置。段落首次显示时才触发动效，触摸与循环优先。Auto 按可见页字数等待 2.6～8 秒，悬停和回看暂停。建议页不自动采纳。采纳只在内存暂存。没有生产回写通道。
- v0.5.1 用 `petFrame` 在隐藏窗口创建时预留透明通知区，靠近屏幕顶边且下方空间足够时改在下方。设置文件只保留角色和语录区的基准坐标。气泡开合、翻页和暂存仅更新内容，此时调用 `setBounds` 会让旧画面短暂出现在新位置。缩放、复位或拖动后再根据基准区域重算边界，同时检查画布、命中、视线和透明穿透。快捷键仅在可用时注册，Tab 需气泡聚焦。

### 本次持续执行的验证路径

- Windows x64、Node 24。先用 `node --test tests/story.test.mjs` 等直接相关测试定位问题。新增用例使用注入的时钟、随机数、临时存储和虚构输入。离线交互收包应为零。生成场景按服务器收包数对账。
- `npm run smoke` 走 `--pet-smoke` 临时目录。新增设置、便签和记忆模块必须共用传入的临时目录，避免在模块导入时直接读写个人 AppData。启动真实主程序的 `npm start` 留给用户试用。设置中的重播属于固定演示，不能当成真实生成效果。
- 集成测试用回环服务、临时快捷键和非激活测试窗口。测试完成释放窗口、注册、监听和定时器。保留 v0.6 的焦点、命中、录屏与缩放检查，加入 [C7 验收](../PLAN.md)的混合场景。截图只包含测试界面，证据留在 `smoke/` 等忽略目录。
- `node scripts/probe-codex.mjs --unified` 是已存在的隔离统一入口检查。仅在触及接入路由且隔离环境满足时运行。默认命令末尾会执行共享写入实验，不作为本次常规验证。
- `node scripts/probe-voice.mjs --offline` 仅打印演示，不会验证真实模型。无参数会访问回环 28147 端口。只有确认已有本地 Ollama、模型已装、无云端转发且使用虚构内容时才任选抽测，不取用个人配置。不得为测试新开收费服务。
- 最终在源码外完整解压，使用包内程序 `--pet-smoke --pet-integration`。必要时增加隔离升级用例验证重启与旧配置。按实际程序提交记录证据。构建脚本会重写同名 ZIP 与 `dist/SHA256SUMS.txt`，保留用户原有产物，新产物使用独立位置。

### Windows 复测命令

- `npm run smoke -- --force-device-scale-factor=1 --pet-menu` 和 `npm run smoke -- --force-device-scale-factor=1.5 --pet-menu --pet-integration` 生成两组 `smoke/v05-*.png` 和 `smoke/v06-*.png`。菜单截图由开发脚本 `scripts/menu-preview.cjs` 限定到本进程弹出菜单。设置样例与演示使用虚构数据。
- `npm run smoke -- --pet-integration` 额外短暂显示非激活窗口，使用临时配置、回环 HTTP、独立目录、合成 Hook 输入和临时 Ctrl+Alt 组合键。测试时避免切窗。解压 ZIP 后在可写目录运行 `CatIdle.exe --pet-smoke --pet-integration` 并等待退出，检查工作目录的 `smoke/result.json`。
- `npm run smoke -- --pet-integration --force-device-scale-factor=2 --pet-replay-frames` 还会把演示过程中收到的桌宠窗口合成帧保存到 `smoke/replay-*/`。不加 `--pet-replay-frames` 也会在集成测试中检查 Win32 窗口边界与模型下部不透明像素。前者捕捉窗口瞬移，后者检查半身截断。另用 196 和 344 高度核对开合与点击穿透。

## 历史验证索引

| 基线 | 适用证据 |
| --- | --- |
| v0.4 / v0.4.1 | [接入与双线程实验](execution-v0.4.md)，含路径匹配和安装诊断 |
| v0.5 / v0.5.1 | [当时规范](plan-v0.5.md)和[执行报告](execution-v0.5.md)，多根、菜单、窗口回归。单句要求已由 v0.6 自适应口述替代 |
| v0.6 | [当时规范](plan-v0.6.md)、[接入实验](integration-v0.6.md)、[执行报告](execution-v0.6.md)，含日志对账、口述、缩放、统一 Hook 和未开放的实验 |

v0.6 旧探针 `--stop`、`--shared-only`、`--cli` 分别用于同步等待、共享线程写入与独立 CLI。它们只作历史证据。本次计划不以这些探针或安装 Skill 为验收条件。源码冒烟内置单动作替身可照常运行。

## 维护者发布流程（本次本地交付不执行）

1. 确认 Git 提交身份和邮箱适合公开，检查源码、预览和模型的跟踪清单。不要附带私信、原插画、生产工程或本地配置。确认 [二创说明](../assets/models/README.md) 与发布用途一致。
2. 在 GitHub 仓库的 Pages 设置中选择 GitHub Actions。主分支推送和拉取请求触发 [构建检查](../.github/workflows/check.yml)，不会发布。
3. 核对 package.json、锁文件和 [版本说明](release.md)。推送与版本一致的标签（例如 `v0.3.0`）后，[Windows 工作流](../.github/workflows/release.yml) 会构建便携 ZIP 与 SHA256SUMS.txt 并创建草稿。检查文件和署名后，手动发布 Release。
4. 通过 Actions 手动运行 [Deploy CatIdle demo](../.github/workflows/pages.yml)。它只部署静态目录，不上传桌面 ZIP。若同版本 Release 还没有公开或缺少对应附件，网页会隐藏下载入口。发布附件后可以重新运行。
5. 公开后核对站点的模型、交互、作者链接和下载，按约定把项目链接告知参考图作者 SHINO。

[GitHub Pages 工作流文档](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [GitHub Release 草稿](https://cli.github.com/manual/gh_release_create)
