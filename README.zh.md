# CatIdle

[English](README.md) · [网页演示](https://tada-zako.github.io/CatIdle/web/) · [下载 Windows 版](https://github.com/tada-zako/CatIdle/releases/latest)

**Gemini 娘，已就绪待摸头**。她会追着鼠标看，摸摸头就会冒出爱心，点一下星星发饰还有小彩蛋。

![Gemini 娘托腮趴在云端的 CatIdle 互动网页](docs/images/preview.zh.png)

## 在 Windows 上使用

公开版本可在 [Releases](https://github.com/tada-zako/CatIdle/releases) 下载。完整解压 Windows x64 ZIP 后双击 `CatIdle.exe`。

本分支的日用候选版另有互动轮盘、主动搭话、便签提醒和可管理的记忆。可选模型口述、按项目接入 Codex 和只读周额度提醒。详见[试用与升级指南](docs/desktop.zh-CN.md)。候选包仅在本地验证。

- 离线便携、免安装，无需配置 API、摄像头或麦克风，也不会自动开机启动。
- 便携包未签名。升级前请从托盘退出旧版，备份 `%APPDATA%\CatIdle`，位置、大小和语录等配置会自动保留。

> 默认出现在主屏幕右下角，透明区域自动穿透鼠标。

## 互动与菜单

| 操作                     | 反应                             |
| ------------------------ | -------------------------------- |
| 移动鼠标                 | 眼睛会跟随鼠标，头和肩膀也会跟上 |
| 单击猫耳 / 呆毛          | 对应耳朵连弹两下，或呆毛轻晃     |
| 单击星星发饰             | Wink 吐舌，散开彩色星星          |
| 单击或抚摸头顶           | 闭眼脸红、飘出爱心（单击带回弹） |
| 1.5 秒内连点 2 下 / 4 下 | Wink 吐舌 / 害羞挤眼             |
| 拖动 / 滚轮              | 拖动带惯性，滚轮缩放并记住位置   |
| 闲置 3 分钟              | 慢慢合眼打盹，动动鼠标就会醒     |

右键猫猫或系统托盘图标可打开菜单（左键托盘可隐藏/显示，找不到猫猫时可点「恢复默认大小和位置」）：

- **播放模式**：默认为「互动待机」；切换至「完整 v3 循环」可连续播放 20 秒原始动画（期间暂停互动表情和粒子）。
- **逗逗她 / 特效**：支持手动试播待机动作，也可单独开关星光和爱心特效。
- **全部点击穿透**：开启后如需恢复，请在托盘右键菜单中取消勾选。
- **编辑语录…**：每行一句（忽略空行和 `#` 注释），保存即生效。

配置文件位于 `%APPDATA%\CatIdle\`（`quotes.txt` 与 `settings.json`）。

## 从源码运行

需要 Node.js 24 和 npm（仓库已包含模型与 PSD2Live Web 运行时）：

```powershell
npm ci
npm start        # 启动桌面端
npm run dev:web  # 启动本地网页演示：http://127.0.0.1:4173/web/
```

构建与打包：

- `npm run build`：生成 Windows 便携版 ZIP
- `npm run build:web`：生成静态网页
- 更多细节见 [development.md](docs/development.md)

## 角色来源与致谢

**Gemini 娘**是社区同人角色，非 Google 官方角色。

- **角色原案**：B 站 UP 主 [ZipZipPipe](https://space.bilibili.com/4168597)
- **参考图 / 二创设计来源**：[SHINO · @shino_ojisan](https://x.com/shino_ojisan)（[原帖](https://x.com/shino_ojisan/status/2135037455304982661) · [GitHub](https://github.com/shino369)）
- **CatIdle**：参考 SHINO 老师的二创图进行 AI 重绘、分层与绑定，使用 [PSD2Live](https://github.com/tsunehimatoi/psd2live) 驱动（流程同样参考了 SHINO 老师的 [live2d-from-image](https://github.com/shino369/live2d-from-image)）。

感谢 SHINO 老师同意 CatIdle 在本项目的公开仓库中收录二创模型。

## 许可

代码采用 [MIT](LICENSE) 许可。角色、美术与模型不适用 MIT 许可，详见[素材使用说明](assets/models/README.md)与[第三方声明](THIRD_PARTY_NOTICES.md)。
