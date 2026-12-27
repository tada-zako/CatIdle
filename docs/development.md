# 开发与验证

## 模块

| 路径 | 职责 |
| --- | --- |
| `packages/core/player.mjs` | 创建 WebGL 场景，加载 WASM 和指定模型，渲染、透明度检测与资源释放 |
| `packages/core/motion.mjs` | CatIdle v3 参数、视线、阻尼弹簧、待机、表情和循环模式 |
| `packages/core/interaction.mjs` | 命中部位、触摸手势、拖动速度和指针到模型坐标的转换 |
| `packages/core/effects.mjs` | 角色底边回弹、星光和爱心粒子 |
| `desktop/` | 透明窗口、托盘、原生拖动、语录、偏好、IPC 与渲染器适配 |
| `desktop/files.cjs` | 桌面协议和封装脚本共用的渲染资源白名单 |
| `vendor/psd2live/` | 已核对的 Web 播放器、WASM 及许可 |
| `tests/` | 无界面测试，可在没有模型时运行 |
| `scripts/` | 私有模型导入、打包和本地演示录像 |

## 复用核心

桌面适配器见 [desktop/ui/pet.mjs](../desktop/ui/pet.mjs)。核心不引用 Electron 或 Node。宿主提供两个底边对齐的画布、模型 URL、帧时钟和客户端坐标。角色画布使用底部中心作为变换原点，特效画布不接收指针事件。

```js
import { createScene } from './packages/core/player.mjs'

const scene = await createScene({ canvas, effects, modelUrl })
scene.advance(1 / 60, { x, y }, { follow: true, dragging: false, hover: false })
const hit = scene.opaque(x, y)
if (hit) scene.input.tap(scene.targetAt(x, y), x, y, true)
```

上面是单帧调用顺序。实际宿主用 requestAnimationFrame 传入秒为单位的帧间隔，在绘制后立即判断命中，在点击事件中才调用 tap。挂载结束时调用 `scene.dispose()`。网页宿主可在后续直接复用这些模块，浏览器需通过 HTTP(S) 加载资源，WASM 文件使用 `application/wasm`。不要将本地开发目录整体发布为站点。

## 测试与发布前检查

- 单元测试默认支持无图运行，真实资产可用时使用 WASM 播放器。需要真实模型的检查请执行 `npm run test:model`。
- `npm run smoke` 不移动系统鼠标，结果和测试截图写入 `smoke/`。安装 FFmpeg 后可以额外执行 `npm run smoke -- --pet-preview` 生成本地模拟交互短片。
- 升级运行时需重新核对两个模块的许可、上游第三方声明和锁定依赖，同时更新运行时校验值。不要从任意模型目录自动执行播放器脚本。
- 确认美术许可是否包含改绘、网页展示、录屏、向终端用户分发程序、随包可提取的模型、再分发和署名。当前模型、截图和发布产物均排除在 Git 之外。
- 公开前检查 Git 跟踪清单、提交身份和历史。未来若授权允许提供模型，再决定通过仓库或独立资源包分发，并在干净环境验证完整构建。
