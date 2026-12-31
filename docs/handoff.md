# CatIdle · 维护交接

**Windows x64 · v0.7.3**　设置、便签、气泡和扇形轮盘的界面改版已完成。[桌宠指南](desktop.zh-CN.md) · [交互约定](companion.md) · [开发与验证](development.md) · [版本说明](release.md)

## 版本交接

- `develop` 是本次交付分支。维护者在 GitHub 将其合入 `main`，确认合并后的程序、依赖、模型和随包指南与验证版本一致，再检查草稿目标、附件和署名，手动公开 v0.7.3。若合并时调整了这些文件，应重新构建并替换附件。
- 草稿直接指向已验证的提交。附件为 `CatIdle-Pet-0.7.3-win-x64.zip` 和 `SHA256SUMS.txt`。不要另推同名标签创建第二份草稿。演示页单独部署。
- 本版程序提交为 `83c19fd`。使用 `$env:CATIDLE_OUTPUT='release-0-7-3'` 后按[开发与验证](development.md)构建，输出在 `dist/release-0-7-3/`。不同版本共用用户数据，升级前退出旧版并备份整个 `%APPDATA%\CatIdle`。

## 维护入口

| 场景 | 代码 | 复查重点 |
| --- | --- | --- |
| 拖动与轮盘 | [定位](../desktop/window.cjs) · [桌宠](../desktop/ui/pet.mjs) · [轮盘](../desktop/ui/wheel.mjs) | 透明区穿透、贴边换侧、开合不移动角色 |
| 气泡与建议 | [气泡](../desktop/ui/notice.mjs) · [调度](../desktop/notices.cjs) | 不抢前台焦点，建议只暂存或复制 |
| 便签和提醒 | [清单](../desktop/ui/todos.mjs) · [月历](../desktop/ui/schedule.mjs) · [提醒](../desktop/reminders.cjs) | 保留编辑草稿，确认提醒不等于完成任务 |
| 设置及记忆 | [设置](../desktop/ui/settings.mjs) · [记忆](../desktop/ui/memory.mjs) · [请求记录](../desktop/ui/history.mjs) | 更换服务地址沿用原密钥和权限，保存前须核对目标 |
| 面板材质 | [窗口](../desktop/window.cjs) · [原生合成](../desktop/glass.cjs) | 对照有纹理的背景检查 Windows 合成后的整窗与降级效果 |

## 已知业务差异

项目记忆的设计目标是只保留总结。目前界面仅显示总结，未清理已有项目长期记录。[记忆存储](../desktop/memory.cjs)仍会写入项目偏好和重要节点，符合条件的同一项目授权请求也可能引用它们。清空总结或通用偏好不会删除这些记录。后续调整须同时考虑写入、召回、旧数据处置和权限。

## 验证与历史

- 123 项 Node 测试、模型检查、静态站点与归档原型构建通过。发布 ZIP 通过 SHA-256 校验，181 个归档条目、71 个应用文件、模型、指南与署名已核对。三进程重启检查通过。
- 分别解压后完成 100% 新装及 150% 旧配置升级。首次新装运行在额度提醒时检测到前台窗口变化，保留原断言后单独重跑通过。两次通过的回放共 173 帧，无截断或移位。本地报告为 `smoke/v073-clean-serial/smoke/result.json` 和 `smoke/v073-upgrade/smoke/result.json`。
- 本版使用隔离配置、虚构输入、回环服务和模拟额度验证。真实多屏混合缩放拖动、中文输入法和全屏游戏焦点仍需实际环境复核。

[界面改版与实机记录](archive/ui-v0.7.3.md) · [离线交互原型](archive/companion-preview/README.md) · [历次计划与验收](archive/README.md)
