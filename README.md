# CatIdle

[English](README.en.md) · [桌宠操作说明](docs/desktop.zh-CN.md) · [开发与发布](docs/development.md)

一只住在 Windows 桌面上的猫娘。她会追着鼠标看，戳左脸时往右歪，摸摸头就冒出爱心。点一下星星发饰，还有个小彩蛋。

**原作插画 · SHINO**　[X @shino_ojisan](https://x.com/shino_ojisan) · [原帖](https://x.com/shino_ojisan/status/2135037455304982661) · [GitHub shino369](https://github.com/shino369)

感谢 SHINO 同意 CatIdle 在这个非商用项目的公开仓库中署名收录二创模型。

![CatIdle 星月夜空互动网页，猫娘托腮趴在云端](docs/preview.png)

## 在桌面上使用

1. 在仓库的 **Releases** 中选择 Windows x64 便携 ZIP，下载文件名以 `CatIdle-Pet-` 开头的附件。
2. 完整解压，保留所有文件，双击 `CatIdle.exe`。当前构建未签名。可对照同一版本的 `SHA256SUMS.txt` 校验 ZIP。
3. 拖动猫猫调整位置，滚轮调节大小。右键猫猫或托盘图标可以切换播放模式、编辑语录或退出。

桌宠可离线运行，不需要 API 密钥、摄像头或麦克风。语录和偏好保存在 `%APPDATA%\CatIdle`。升级前请先从托盘退出旧版。

## 从源码运行

完整仓库已包含 CatIdle v3 模型和 PSD2Live Web 运行时。在项目根目录使用 Node.js 24 和 npm。首次安装依赖和启动 Electron 可能需要联网。

```powershell
npm ci
npm start
```

只想在浏览器摸摸猫猫？用 Node.js 24 执行 `npm run dev:web`，打开 [本地演示](http://127.0.0.1:4173/web/)。支持触屏和中英文切换，无需启动桌面客户端。使用键盘时，按 Tab 选中猫猫，再按空格或回车。

| 命令 | 用途 |
| --- | --- |
| `npm run test:model` | 校验模型并测试动作、点击、窗口和署名 |
| `npm run smoke` | 在 Windows 隐藏窗口测试 WebGL 和交互，使用临时配置 |
| `npm run build` | 生成 Windows 便携 ZIP 和 SHA-256 校验清单 |
| `npm run verify:release` | 检查压缩包内模型和署名，并校验 ZIP |
| `npm run build:web` | 生成可通过 HTTP 访问的静态站点 `dist/site/` |

## 作品与许可

我们参考 SHINO 的原插画，用 AI 辅助重绘和分层，再用 [PSD2Live](https://github.com/tsunehimatoi/psd2live) 绑定、制作动作。桌宠和网页共用同一套动画与交互代码。制作流程也参考了 SHINO 的 [live2d-from-image](https://github.com/shino369/live2d-from-image)。

- CatIdle 原创程序代码采用 [MIT](LICENSE)。第三方组件保留各自的[许可与声明](THIRD_PARTY_NOTICES.md)。
- 角色、美术、纹理、模型和衍生画面不适用代码的 MIT 许可。本项目未代原作者授权商用、单独分发模型或用于其他项目。请保留原作署名，详见[素材说明](assets/models/README.md)。
