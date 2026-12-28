# 开发与验证

接手新一轮开发时，先看[当前进度与试用目标](handoff.md)和[陪伴交互约定](companion.md)。本文记录已实现的模块与验证方式。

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
| `desktop/hooks.cjs`、`desktop/hook.cjs` | 项目 Hook 合并与撤销、进程间命名管道、异步命令入口 |
| `desktop/preferences.cjs`、`desktop/generate.cjs` | 外发授权、系统加密凭据、Chat Completions 请求与校验 |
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

## v0.4 桌面集成

- 接入步骤见[桌宠指南](desktop.zh-CN.md)。用户确认目录后向该项目追加独立的异步 Stop 和 UserPromptSubmit 组，以安装 ID 标识。暂停只关闭监听，撤销按 ID 移除命令。修改前会解析现有配置，遇到无法解析的 JSON 或符号链接停止写入。Codex 的信任审核由用户完成，参见 [Codex Hooks](https://developers.openai.com/codex/hooks)。
- 多目录工作区需要分别核对会话根和单次命令的工作目录。可用 App Server `hooks/list` 分别查询两者，核对安装命令、enabled 与 trustStatus。Windows 下 Hook 端和接收端对项目与事件目录均先调用 `path.toNamespacedPath`，再比较相对路径。设置页只保留最近一次事件的时间和摘要处理状态，保存配置或退出即重置，不展示服务返回体。跨安装目录升级时会提示用户重新接入，程序不会改写已信任的命令。
- Hook 通过 Node.js 读取标准输入，过滤项目范围和事件类型。仅在允许外发时携带 Stop 的有限末尾文本，UserPromptSubmit 仅传标识和作废事件。主进程另做校验。桌宠退出或暂停后没有有效监听，命令快速结束，无离线队列。主进程的 `listener.json` 只含临时管道标识和项目设置。
- `companion.json` 使用版本 1，独立于旧配置。凭据用 Electron safeStorage 异步加密，设置窗口只拿到是否已有密钥。改地址清除旧密钥，换项目重置外发。地址允许 HTTPS 或本机回环 HTTP，禁止跳转。生成函数可注入替代 provider。25 秒超时、格式非法或失败时仅本地报结束。模型不给目标，提醒必须能在原文找到。
- 主进程用线程和轮次去重，当前 Codex UUIDv7 按时间排序，其他格式只识别近期见过的轮次。新轮取消同线程待处理请求，晚到结果丢弃。最多排队 8 条，溢出丢最早的排队项。气泡每次重绘更新版本，旧版操作无效。保存设置会清空当前队列和暂存。Auto 是本次运行的开关。没有生产投递通道。
- `npm run smoke -- --pet-integration` 在 Windows 临时配置中额外短暂显示非激活窗口，使用回环 HTTP、独立项目、合成 Hook 输入和临时 Ctrl+Alt 组合键。校验前台窗口、密钥解密、纯文本显示和旧建议失效。测试时避免切窗。包内可用 `CatIdle.exe --pet-smoke --pet-integration`，检查当前目录的 `smoke/result.json`。
- `node scripts/probe-codex.mjs` 为可选 Windows 实验，要求 Node 24、Codex CLI 和本机回环连接。脚本在临时目录创建独立 CODEX_HOME、项目和模拟 Responses 服务，只为该临时环境中刚生成的两条命令写入测试信任。两个 App Server 分别验证线程路由、写入占用和释放后恢复。桌宠不包含这段探针。参见 [Codex App Server](https://developers.openai.com/codex/app-server/)。

## 维护者发布流程

1. 确认 Git 提交身份和邮箱适合公开，检查源码、预览和模型的跟踪清单。不要附带私信、原插画、生产工程或本地配置。确认 [二创说明](../assets/models/README.md) 与发布用途一致。
2. 在 GitHub 仓库的 Pages 设置中选择 GitHub Actions。主分支推送和拉取请求触发 [构建检查](../.github/workflows/check.yml)，不会发布。
3. 核对 package.json、锁文件和 [版本说明](release.md)。推送与版本一致的标签（例如 `v0.3.0`）后，[Windows 工作流](../.github/workflows/release.yml) 会构建便携 ZIP 与 SHA256SUMS.txt 并创建草稿。检查文件和署名后，手动发布 Release。
4. 通过 Actions 手动运行 [Deploy CatIdle demo](../.github/workflows/pages.yml)。它只部署静态目录，不上传桌面 ZIP。若同版本 Release 还没有公开或缺少对应附件，网页会隐藏下载入口。发布附件后可以重新运行。
5. 公开后核对站点的模型、交互、作者链接和下载，按约定把项目链接告知参考图作者 SHINO。

[GitHub Pages 工作流文档](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [GitHub Release 草稿](https://cli.github.com/manual/gh_release_create)
