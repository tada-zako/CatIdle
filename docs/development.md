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

## 维护者发布流程

1. 确认 Git 提交身份和邮箱适合公开，检查源码、预览和模型的跟踪清单。不要附带私信、原插画、生产工程或本地配置。确认 [二创说明](../assets/models/README.md) 与发布用途一致。
2. 在 GitHub 仓库的 Pages 设置中选择 GitHub Actions。主分支推送和拉取请求触发 [构建检查](../.github/workflows/check.yml)，不会发布。
3. 核对 package.json、锁文件和 [版本说明](release.md)。推送与版本一致的标签（例如 `v0.3.0`）后，[Windows 工作流](../.github/workflows/release.yml) 会构建便携 ZIP 与 SHA256SUMS.txt 并创建草稿。检查文件和署名后，手动发布 Release。
4. 通过 Actions 手动运行 [Deploy CatIdle demo](../.github/workflows/pages.yml)。它只部署静态目录，不上传桌面 ZIP。若同版本 Release 还没有公开或缺少对应附件，网页会隐藏下载入口。发布附件后可以重新运行。
5. 公开后核对站点的模型、交互、作者链接和下载，按约定把项目链接告知参考图作者 SHINO。

[GitHub Pages 工作流文档](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [GitHub Release 草稿](https://cli.github.com/manual/gh_release_create)
