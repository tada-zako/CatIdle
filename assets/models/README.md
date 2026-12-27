# CatIdle v3 · 本地模型

本项目的 MIT 许可仅覆盖 CatIdle 原创代码。角色形象、纹理、模型、原插画及衍生画面不随代码授权。原插画相关的公开展示、再分发和署名条件仍待确认。当前仓库不提供下载链接，构建出的桌宠和录屏仅供本地验证。

使用已获准使用的 CatIdle v3 Web 导出文件。在项目根目录运行下列命令，参数可以是模型文件或包含它的目录。

```powershell
npm run assets:import -- "X:\export_web\CatIdle.p2lrt"
npm run assets:check
```

也可以先设置环境变量 `CATIDLE_WEB`，然后执行 `npm run assets:import`。导入器只读取指定的模型文件，不导入额外 JS、WASM 或网页。模型放在 `assets/models/CatIdle/CatIdle.p2lrt`。如果已存在不同的文件，请先另行备份，本命令不会覆盖。

本版锁定 CatIdle v3 的参数、动作和点击区域。替换角色需要同时适配动作、坐标、校验值与集成测试。
