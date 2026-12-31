# CatIdle v0.7.3 · Windows x64

[English guide](https://github.com/tada-zako/CatIdle/blob/v0.7.3/README.md#using-on-windows) · [中文使用与升级指南](https://github.com/tada-zako/CatIdle/blob/v0.7.3/docs/desktop.zh-CN.md) · [Browser demo](https://tada-zako.github.io/CatIdle/web/)

## What’s new since v0.7.0

Drag Gemini-chan to the right edge of your desktop. When space gets tight, the ✦ button and its fan of actions move to her left. When a little triangle appears in a speech bubble, click the text to read the next line.

- **Notes and settings** have a compact dark layout with large rounded corners and live background blur on supported Windows 11 systems.
- **便签** separates pending and completed tasks into tabs. Click the bell to pick today, tomorrow or a date on the calendar, then choose a preset or enter a time. A pink dot on the wheel marks pending tasks. It turns amber when something is due soon or overdue.
- **人设与记忆** brings together recent actions, project summaries by folder and general long-term preferences. Project-specific preferences and milestones are hidden here. CatIdle can still save and use them for authorized requests in the same project.
- **Codex 接入** lets you set a read-only weekly quota alert from 5% to 95% remaining. The default threshold is 30%. Alerts are off by default.

**Before changing the model service URL**, check that you trust the new provider. Saving a new URL keeps the API key and existing sharing permissions without a second prompt. Future authorized requests will use the new address. Before saving, replace or clear the key if needed and review the permissions for companionship, reminder text and project data.

**Install or upgrade** by downloading `CatIdle-Pet-0.7.3-win-x64.zip` and checking its SHA-256 against `SHA256SUMS.txt`. Quit the previous copy from the tray and **back up the entire `%APPDATA%\CatIdle` folder**. Extract to a new folder, run `CatIdle.exe` and check any Codex hook paths. The portable app is unsigned. Desktop controls are in Chinese. Only the optional Codex hooks need a separate Node.js runtime.

---

## 从 v0.7.0 升级后有什么变化

试着把猫猫拖到桌面右边。右侧空间不够时，耳旁的 ✦ 和扇形轮盘会一起移到左侧。气泡里出现小三角时，点正文就能读下一句。

- **便签和设置**换上更紧凑的深色布局，支持的 Windows 11 环境下可看到大圆角和实时毛玻璃效果。
- **便签**顶部可切换「待办」与「已完成」。点铃铛可选今天、明天或月历上的日期，再选预设时间或手动输入。轮盘上的粉点表示还有待办，临期或逾期时变成琥珀色。
- **人设与记忆**集中展示近期动作、按目录划分的项目总结和通用长期偏好。项目专属的偏好和重要节点不在界面显示，后台仍可保存这些记录，供同一项目的授权请求引用。
- **Codex 接入**可调整周额度提醒线，范围为剩余 5%～95%，默认值为 30%。提醒默认关闭，启用后只读查询。

**更换模型服务地址前，请确认新服务可信。** 保存新地址会沿用 API 密钥和已有外发授权，不再二次确认。后续获准的请求将发往新地址。若不想沿用，请在保存前替换或清除密钥，并检查陪伴模式、便签正文和项目外发开关。

**安装与升级**　下载 `CatIdle-Pet-0.7.3-win-x64.zip`，用 `SHA256SUMS.txt` 核对校验值。从托盘退出旧版，**备份整个 `%APPDATA%\CatIdle` 文件夹**，再把 ZIP 完整解压到新目录，打开 `CatIdle.exe`。接入过 Codex 的用户请核对 Hook 路径。便携版未签名，仅可选的 Codex Hook 需要另装 Node.js。

## 角色来源与许可 / Credits

**Gemini 娘**是社区同人角色，非 Google 官方角色。

- **角色原案**由 B 站 UP 主 [ZipZipPipe](https://space.bilibili.com/4168597) 创作。
- **参考图作者 / 二创衍生设计来源**为 [SHINO · @shino_ojisan](https://x.com/shino_ojisan)。SHINO 在上述形象基础上用 AI 进行二创。[参考图原帖](https://x.com/shino_ojisan/status/2135037455304982661) · [GitHub · shino369](https://github.com/shino369)
- **CatIdle** 参考 SHINO 的二创图进行 AI 重绘，再分层、绑定模型并制作互动动画。

**Gemini-chan (Gemini 娘)** is a community-created fan character. She is not an official Google character.

- **Original character design** by [ZipZipPipe on Bilibili](https://space.bilibili.com/4168597).
- **Reference Artwork / Derivative Design Source** by [SHINO · @shino_ojisan](https://x.com/shino_ojisan), who used AI to create a derivative illustration of ZipZipPipe’s design. [Reference post](https://x.com/shino_ojisan/status/2135037455304982661) · [GitHub · shino369](https://github.com/shino369)
- **CatIdle** used AI to redraw the character based on SHINO’s reference, then separated the layers, rigged the model and animated it.

SHINO 同意在这个非商用桌宠项目的公开 GitHub 仓库中署名收录二创模型。这份许可不代表 ZipZipPipe 或 Google 的授权。MIT 仅适用于原创程序代码，详见[素材说明](https://github.com/tada-zako/CatIdle/blob/v0.7.3/assets/models/README.md)。

SHINO permitted inclusion of the adapted model with attribution in the public repository for this non-commercial project. That permission does not represent authorization from ZipZipPipe or Google. The MIT code license excludes artwork and models. See the [asset notice](https://github.com/tada-zako/CatIdle/blob/v0.7.3/assets/models/README.md).
