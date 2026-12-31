# CatIdle

[English](README.md) · [网页演示](https://tada-zako.github.io/CatIdle/web/) · [下载 Windows 版](https://github.com/tada-zako/CatIdle/releases/latest)

**Gemini 娘，已就绪待摸头**。她会追着鼠标看，摸摸头就会冒出爱心，点一下星星发饰还有小彩蛋。

![Gemini 娘托腮趴在云端的 CatIdle 互动网页](docs/images/preview.zh.png)

## 选择你的猫猫

| 🐾 CatIdle Classic | ✨ CatIdle |
| --- | --- |
| **我只是想养一只猫猫。** | **我想养一只会记住我的猫猫。** |
| 摸摸头，看她追着鼠标转，或是趴在桌角打盹。完全离线，打开就能玩。 | 她会主动找你搭话，记住你的小习惯，提醒你别忘了待办。还可以按需接入 AI 和 Codex。 |
| [下载经典版 v0.3.0](https://github.com/tada-zako/CatIdle/releases/tag/v0.3.0) | [CatIdle v0.7.3](https://github.com/tada-zako/CatIdle/releases/tag/v0.7.3) |

## 在 Windows 上使用

从 [Releases](https://github.com/tada-zako/CatIdle/releases) 下载 `CatIdle-Pet-0.7.3-win-x64.zip`，完整解压后双击 `CatIdle.exe`。猫猫会出现在主屏右下角。便携版未签名，离线互动和便签无需安装 Node.js 或配置 API。

**升级前请从托盘退出旧版，备份整个 `%APPDATA%\CatIdle`，再解压到新目录。** 新版沿用原有的设置、语录、便签、记忆和项目授权。接入过 Codex 的用户请核对外发授权，安装位置有变化时按提示修复 Hook。

## 试试桌面陪伴

把鼠标移到猫猫身上，点击耳旁浮出的 ✦ 打开扇形轮盘。靠右放不下时，星钮和轮盘会一起换到左侧。头发上的星星另有彩蛋。

支持原生背景模糊的 Windows 11 电脑上，设置和便签采用大圆角毛玻璃面板。实际效果会随图形加速和系统辅助功能设置调整。

| 想做什么 | 试试这里 |
| --- | --- |
| 和猫猫打招呼 | 在轮盘点「你好」。连续三次选「敲头」，看看她记不记得刚才发生了什么 |
| 记一件待办 | 从轮盘或托盘打开「便签」，写下待办。点铃铛选「今天」「明天」或月历上的日期，需要提醒再加上时间。点「确定」后按回车保存 |
| 调整搭话频率 | 右键打开「设置… → 陪伴」，选关、偶尔、适中或常常。每日问候默认开启，升级保留原选择 |
| 查看她记住了什么 | 「人设与记忆」可查看近期动作、按目录浏览项目总结、管理通用长期记忆。在「Codex 接入」选中目录后，点「查看项目记忆」直达该目录的总结 |

### 可选的模型服务与 Codex 接入

在「模型服务」配置兼容 Chat Completions 的接口，在「人设与记忆」写下喜欢的口吻与详略。开启「陪伴 LLM 模式」后，轮盘互动、主动搭话、每日问候和到期提醒共用这份人设。点击、摸头和拖动可离线使用，之后的轮盘互动和主动搭话可能把近期动作发给模型。

**只保存你信任的服务地址。** 换址时沿用密钥和授权，后续获准的请求将发往新地址，不再弹窗确认。需要更换或清除密钥、调整授权时，请在保存前操作。

在「Codex 接入」按项目开启轮次通知。使用 Hook 需确保 Codex 能调用 Node.js，并在 Codex 中审核命令。允许发送最终回复后，猫猫会用文字气泡总结进展，有时也会给出一条可复制的建议。每个项目保留最近 30 份总结，下次最多带 3 份。发送本轮提问和便签正文分别授权，默认关闭。只读周额度提醒可单独开启，默认在剩余 30% 或更低时提示，提醒线可调。

项目记忆页只显示总结。后台还可能保存项目专属的偏好和重要节点，供同一项目的授权请求引用。清空总结会保留这些记录。接入、授权、数据位置与撤销步骤见[使用与升级指南](docs/desktop.zh-CN.md)。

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

右键猫猫或托盘图标打开菜单。左击托盘图标可以隐藏或显示猫猫。

- **逗逗她**可以打开轮盘，也能直接试播几个小动作。
- **桌面与互动**里可以调大小、位置、特效和播放模式。默认是「互动待机」，选「完整 v3 循环」可连续播放 20 秒动画。
- 开启全部点击穿透后，请从托盘右键菜单取消「桌面与互动 → 全部点击穿透」。找不到猫猫时在同一菜单选「恢复默认大小和位置」。
- **编辑语录…**会打开本地语录文件。每行一句，保存即生效。空行和以 `#` 开头的行会被忽略。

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

Codex 事件与角色互动的设计也受到了 SHINO 的 [echan](https://github.com/shino369/echan) 启发。

## 许可

代码采用 [MIT](LICENSE) 许可。角色、美术与模型不适用 MIT 许可，详见[素材使用说明](assets/models/README.md)与[第三方声明](THIRD_PARTY_NOTICES.md)。
