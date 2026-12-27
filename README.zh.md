# CatIdle

[English](README.md) · [网页演示](https://tada-zako.github.io/CatIdle/) · [下载 Windows 版](https://github.com/tada-zako/CatIdle/releases/latest)

**Gemini 娘，已就绪待摸头**。她会追着鼠标看，摸摸头就冒出爱心。试试点一下她的星星发饰。

![Gemini 娘托腮趴在云端的 CatIdle 互动网页](docs/preview.zh.png)

## 在 Windows 上使用

在 [Releases](https://github.com/tada-zako/CatIdle/releases) 下载 Windows x64 便携包 `CatIdle-Pet-0.3.0-win-x64.zip`。可对照同一版本的 `SHA256SUMS.txt` 校验 ZIP。

这一版增加了点击回弹、分层视线跟随和新的待机小动作。升级前请从托盘退出旧版。大小、位置、语录和偏好会沿用。如果之前选了「完整 v3 循环」，在「播放模式」中切换到「互动待机」即可体验新动作。

解压整个文件夹，双击 `CatIdle.exe`。首次启动时，猫猫会出现在主屏幕右下角。保留程序旁边的 resources、locales 和其他运行文件。此便携版未签名。桌宠使用 Electron、WebGL 和 PSD2Live 的 v3 实时模型，运行时无需安装 Node、连接服务器或配置 API。

### 和猫猫互动

| 操作 | 反应 |
| --- | --- |
| 靠近、移动鼠标 | 眼睛先看过去，头和肩膀随后跟上，发梢和挂饰轻晃。鼠标停在远处几秒后，视线慢慢放松 |
| 单击猫耳或呆毛 | 对应耳朵连弹两下，或呆毛摇摆 |
| 单击星星发饰 | Wink 吐舌，散开彩色星星 |
| 单击头顶，或在头顶来回移动鼠标 | 猫猫闭眼脸红，飘出爱心。单击还会让她往下压一压再弹起 |
| 约 1.5 秒内连续点两下或四下 | Wink 吐舌或害羞挤眼 |
| 按住角色拖动 | 上下或左右拖动时头部有惯性，松开后轻弹，窗口留在松手位置并限制在工作区内 |
| 滚轮 | 调节大小，松手后记住位置 |
| 系统闲置三分钟 | 慢慢合眼，有键鼠活动就醒来 |

透明区域自动穿透。右键单击猫猫或系统托盘里的异色瞳猫咪图标可以打开菜单。托盘图标可能收在 Windows 任务栏的上箭头里。左击托盘图标可以隐藏或显示。选中「全部点击穿透」后，请从托盘右键菜单取消。找不到猫猫时，选择「恢复默认大小和位置」。退出也在菜单里。

默认模式是互动待机。选择「逗逗她」可以直接试播好奇张望、打个盹儿和摇摇脑袋。取消勾选「星光和爱心特效」可以单独关闭粒子。回弹只影响角色和模型参数，窗口使用原有的 Windows 原生拖动方式，长按不会持续放大。

选择「播放模式 → 完整 v3 循环」会连续播放 20 秒的 v3 动画，期间暂停跟随、打盹、回弹、粒子和触摸表情，保留单击语录、拖动和缩放。

### 修改语录

选择「编辑语录…」，在打开的 UTF-8 文件中每行写一句，保存后下次单击即生效。空行和以 # 开头的行会被忽略。至少两条不同内容时，相邻两次会避开重复。建议每句 20 字以内，最多显示 42 个字符。可在菜单关闭气泡。

语录和偏好分别位于 `%APPDATA%\CatIdle\quotes.txt` 和 `%APPDATA%\CatIdle\settings.json`。退出后可以备份这两个文件。桌宠不调用 LLM、不使用摄像头、麦克风或截屏，不注册开机自启。

## 从源码运行

仓库包含 CatIdle v3 模型和 PSD2Live Web 运行时。在项目根目录使用 Node.js 24 和 npm。首次安装依赖和启动 Electron 可能需要联网。

```powershell
npm ci
npm start
```

只想在浏览器体验时，运行 `npm run dev:web`，打开[本地演示](http://127.0.0.1:4173/web/)。支持触屏和中英文切换。使用键盘时，按 Tab 选中猫猫，再按空格或回车。

执行 `npm run build` 可构建 Windows 便携版，`npm run build:web` 可生成静态网页。二次开发建议阅读 [development.md](docs/development.md)。

## 角色与作品来源

**Gemini 娘**是社区同人角色，非 Google 官方角色。

- **角色原案**由 B 站 UP 主 [ZipZipPipe](https://space.bilibili.com/4168597) 创作。
- **参考图作者 / 二创衍生设计来源**为 [SHINO · @shino_ojisan](https://x.com/shino_ojisan)。SHINO 在上述形象基础上用 AI 进行二创。[参考图原帖](https://x.com/shino_ojisan/status/2135037455304982661) · [GitHub · shino369](https://github.com/shino369)
- **CatIdle** 参考 SHINO 的二创图进行 AI 重绘，再分层、绑定模型并制作互动动画。

SHINO 同意 CatIdle 在这个非商用项目的公开 GitHub 仓库中署名收录二创模型。此许可不代表 ZipZipPipe 或 Google 的授权。

桌宠和网页共用 [PSD2Live](https://github.com/tsunehimatoi/psd2live) 模型与交互代码。制作流程也参考了 SHINO 的 [live2d-from-image](https://github.com/shino369/live2d-from-image)。

## 许可

CatIdle 原创程序代码采用 [MIT](LICENSE)。角色、美术与模型不适用代码许可，详见[素材使用说明](assets/models/README.md)及[第三方声明](THIRD_PARTY_NOTICES.md)。
