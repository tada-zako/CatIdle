# CatIdle

一只托着腮陪你工作的猫娘桌宠。她会追着鼠标看，戳脸时往另一边歪，摸头时冒出爱心。桌面端使用 Electron 和 PSD2Live Web 运行时，日常互动、语录和动画都在本地完成。

**当前为 Windows x64 本地开发版 v0.3.0。** 代码与模型分开管理。源码包含播放器，角色模型暂不公开。没有模型时可运行核心测试，启动和打包需要另行导入获准使用的 CatIdle v3 模型。

[桌宠操作说明](docs/desktop.zh-CN.md) · [架构与验证](docs/development.md) · [素材状态](assets/models/README.md) · [第三方声明](THIRD_PARTY_NOTICES.md)

## 快速开始

在项目根目录使用 Node.js 24 和 npm。首次安装或运行 Electron 时可能需要联网下载依赖。

```powershell
npm ci
npm test
```

没有本地模型时，动作测试使用参数替身，真实模型集成测试会明确跳过。若你有 CatIdle v3 的 Web 导出目录，首次使用时执行以下导入命令。已导入的工作区可以直接运行 `npm start`。

```powershell
npm run assets:import -- "X:\export_web"
npm start
```

同一用户会话只运行一个 CatIdle 实例。切换开发版与便携版前，请从托盘退出原实例。两个版本共用本机偏好和语录。

## 验证与本地构建

| 命令 | 用途 |
| --- | --- |
| `npm run assets:check` | 检查模型版本和 SHA-256 |
| `npm run test:model` | 要求真实模型并执行全部测试 |
| `npm run smoke` | 隔离配置的隐藏 Electron 窗口，验证 WebGL、交互、窗口和设置 |
| `npm run build` | 用 Windows 自带的 tar.exe 生成本地便携版和 ZIP |

每次构建使用独立的 `dist/build-*/` 目录，便携压缩包在 `dist/`。构建结果未签名，包含待授权模型，仅供本地验证。运行和构建无需安装 PSD2Live 编辑器、Blender 或 Python。

## 许可

CatIdle 的原创程序代码采用 [MIT](LICENSE)。第三方组件保留原许可。角色、美术、纹理、模型和衍生画面不包含在代码授权中。公开演示、发布程序包和提供可提取模型前需分别确认相应的使用范围。
