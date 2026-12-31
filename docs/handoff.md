# CatIdle · 维护交接

**当前基线为 Windows x64 v0.7.0。** 日用候选版的持续执行已结束。界面讨论已确定冷紫灰毛玻璃、灰粉选中态、琥珀提醒和右耳旁扇形轮盘。[交互预览](companion-preview/README.md)正在试用便签月历、清单切换、轮盘角标和四页设置。具体交互仍待确认，尚未移植到桌面端。

[桌宠指南](desktop.zh-CN.md) · [交互约定](companion.md) · [开发与复测](development.md) · [版本说明](release.md) · [历史档案](archive/README.md)

## 接手时先看

- 运行 `git status -sb` 和 `git log -5 --oneline`，核对 `develop` 上的当前代码及本地差异。日用候选版的[执行报告](archive/execution-daily.md)和[验收表](archive/handoff-daily.md)记录了当时的测试。上一轮计划、实验和临时测试授权已结束。
- 本轮整理将包内自检移到 `desktop/selftest/`。打包与验证分别见 `scripts/portable-files.mjs` 和 `scripts/verify-release.mjs`。升级时如果统一接入的程序路径不可用，仍可打开设置和撤销旧命令。
- 发布由维护者在远程将 `develop` 合入 `main` 后确认。检查 v0.7.0 草稿的目标提交、Windows ZIP 与同版校验文件。演示页独立部署。

## 讨论界面时可直接查看

| 用户场景 | 现有入口 | 应保留的行为 |
| --- | --- | --- |
| 触摸、拖动、轮盘 | [桌宠](../desktop/ui/pet.mjs) · [轮盘](../desktop/ui/wheel.mjs) | 透明区穿透，缩放和靠边时按钮可达，交互不移动窗口 |
| 口述、建议、提醒 | [气泡](../desktop/ui/notice.mjs) · [调度](../desktop/notices.cjs) | 后台通知不抢焦点，阅读位置可恢复。建议只暂存或显式复制 |
| 人设、记忆、项目接入 | [设置](../desktop/ui/settings.html) · [记忆](../desktop/ui/memory.mjs) · [请求记录](../desktop/ui/history.mjs) | 人设与频率独立，模型和项目权限分开，周额度只读 |
| 便签和到期反馈 | [清单](../desktop/ui/todos.mjs) · [提醒](../desktop/reminders.cjs) | 离线可用，不丢编辑内容，确认提醒不等于完成 |

## 证据边界

候选版用临时配置、回环服务、模拟额度和虚构输入验证。离线模型抽测中没有保留合格建议，采纳和复制的正例来自可控响应。个人账号额度、真实系统剪贴板、实际中文输入法和全屏游戏焦点仍需用户体验。不要据此推断所有模型的效果或用户偏好。
