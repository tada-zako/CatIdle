# CatIdle v0.7.0 · Windows x64

[English guide](https://github.com/tada-zako/CatIdle/blob/v0.7.0/README.md#using-on-windows) · [中文使用与升级指南](https://github.com/tada-zako/CatIdle/blob/v0.7.0/docs/desktop.zh-CN.md) · [Browser demo](https://tada-zako.github.io/CatIdle/web/)

**Try the wheel.** Hover over Gemini-chan and click the ✦ beside her. Choose **你好** to say hello, send a heart with **示爱**, or choose **敲头** three times in a row. Open **便签** to jot down a task and set a reminder. All of this works offline.

- Adjust how often she speaks. When you connect a model, a single editable persona shapes greetings, wheel reactions, reminders and Codex summaries.
- Opt in by project to get Codex notifications and optional summaries. You can copy a suggested next instruction yourself. Weekly quota alerts are read-only.
- Review and edit saved memories. Model requests for companionship, sharing Codex prompts, sharing reminder text and quota checks are off by default.

**Install or upgrade.** Download `CatIdle-Pet-0.7.0-win-x64.zip` and compare its SHA-256 with `SHA256SUMS.txt`. Quit the previous copy from the tray. **Back up the entire `%APPDATA%\CatIdle` folder.** Extract to a new folder and run `CatIdle.exe`. The portable app is unsigned. Desktop controls are in Chinese. Only the optional Codex hooks need a separate Node.js runtime.

If you used a trial build, check your project permissions and Hook paths. Existing sharing permissions carry over. Projects allowed to send replies now save summaries locally.

---

**先试试轮盘。** 鼠标移到猫猫身上，点旁边浮出的 ✦。打个招呼、送颗爱心，或者连续三次选「敲头」，看看她会怎么回应。打开「便签」记下要做的事，定个时间让她提醒你。这些都能离线使用。

- 搭话频率独立可调。接入模型后，日常互动、问候、提醒和 Codex 口述共用你写的人设。
- 按项目接收 Codex 通知，可选模型总结和下一句建议。建议可自行复制。周额度提醒只读。
- 可以查看、修改和删除记忆。陪伴生成、发送本轮提问、发送到期便签正文和周额度提醒默认关闭。

**安装与升级**　下载 `CatIdle-Pet-0.7.0-win-x64.zip`，用 `SHA256SUMS.txt` 核对校验值。从托盘退出旧版，**备份整个 `%APPDATA%\CatIdle`**，再把 ZIP 完整解压到新目录，打开 `CatIdle.exe`。便携版未签名。仅可选的 Codex Hook 需要另装 Node.js。

试用版已开启的项目外发授权会保留，获准发送回复的项目会在本机保存总结。升级后请核对项目权限和 Hook 路径。

## 角色来源与许可 / Credits

**Gemini 娘**是社区同人角色，非 Google 官方角色。

- **角色原案**由 B 站 UP 主 [ZipZipPipe](https://space.bilibili.com/4168597) 创作。
- **参考图作者 / 二创衍生设计来源**为 [SHINO · @shino_ojisan](https://x.com/shino_ojisan)。SHINO 在上述形象基础上用 AI 进行二创。[参考图原帖](https://x.com/shino_ojisan/status/2135037455304982661) · [GitHub · shino369](https://github.com/shino369)
- **CatIdle** 参考 SHINO 的二创图进行 AI 重绘，再分层、绑定模型并制作互动动画。

**Gemini-chan (Gemini 娘)** is a community-created fan character. She is not an official Google character.

- **Original character design** by [ZipZipPipe on Bilibili](https://space.bilibili.com/4168597).
- **Reference Artwork / Derivative Design Source** by [SHINO · @shino_ojisan](https://x.com/shino_ojisan), who used AI to create a derivative illustration of ZipZipPipe’s design. [Reference post](https://x.com/shino_ojisan/status/2135037455304982661) · [GitHub · shino369](https://github.com/shino369)
- **CatIdle** used AI to redraw the character based on SHINO’s reference, then separated the layers, rigged the model and animated it.

SHINO 同意在这个非商用桌宠项目的公开 GitHub 仓库中署名收录二创模型。这份许可不代表 ZipZipPipe 或 Google 的授权。MIT 仅适用于原创程序代码，详见[素材说明](https://github.com/tada-zako/CatIdle/blob/v0.7.0/assets/models/README.md)。

SHINO permitted inclusion of the adapted model with attribution in the public repository for this non-commercial project. That permission does not represent authorization from ZipZipPipe or Google. The MIT code license excludes artwork and models. See the [asset notice](https://github.com/tada-zako/CatIdle/blob/v0.7.0/assets/models/README.md).
