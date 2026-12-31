# CatIdle · 维护交接

## v0.7.3 收尾范围

统一模型服务的警示图标和文字对齐，归档交互原型与阶段记录，同步版本和使用说明。验证 Windows 包、署名及升级后，将 UI 分支合入 `develop` 并只推送该分支。GitHub Release 仅创建带附件的草稿。主分支合并和正式发布由维护者完成。

**当前版本基线为 Windows x64 v0.7.0。** 已确认[交互预览](companion-preview/README.md)的视觉方向与主要交互。`feat/companion-ui` 已按第一版的实机反馈完成本地修订和包内验证，待桌面试用。未改版本号、推送、发版或部署。

## 大圆角与毛玻璃

- `4290b8b` 为设置和便签恢复 22 个逻辑像素的圆角，保留实时背景模糊和顶部微光。系统外阴影会在透明角露出小三角，大圆角模式已关闭该阴影。使用 Windows 11 原生合成画刷，依赖现有 Koffi，不新增编译步骤。关闭硬件加速、启用减少透明度或合成初始化失败时回到已确认的系统圆角。旧系统保留原有不透明底。
- 最新试用入口为 `dist/companion-ui-rounded/CatIdle-Pet-0.7.0-win-x64/CatIdle.exe`，同一输出目录有 ZIP 和校验文件。构建时设置 `$env:CATIDLE_OUTPUT='companion-ui-rounded'` 后执行 `npm run build`。与旧版共用用户数据，启动前退出旧版并备份。
- 本地条纹背景整窗对照在 `smoke/frame-curves100`、`frame-curves133`、`frame-curves150` 和 `frame-curves200`。两个面板都显示大圆角。复核了缩小后的边角、四边和四角的缩放命中、确认遮罩与日历弹层。关闭硬件加速的回退见 `smoke/frame-curvesfallback`。未用真实鼠标跨屏拖动。临时取图逻辑已移除。
- 42 项相关测试通过。解压包 71 个应用文件与随包指南均与源码一致，三进程重启和约 133% 缩放集成自检通过，报告见本地 `smoke/rounded-package-133/result.json`。

## 已确认的小圆角对照版

- `1209198` 修复设置和便签外的矩形毛玻璃。前轮只核对了网页截图和窗口区域。在条纹底图上复现时，100% 缩放下设置内容宽 490，窗口宽 506，左右和底部各有 8 像素额外材质。现在启用毛玻璃时内容铺满原生窗口，Windows 统一处理材质、内容与弹窗遮罩的外角。原先 22 像素的外角改为较小的系统圆角，内层控件未改。
- 对照版入口为 `dist/companion-ui-frame/CatIdle-Pet-0.7.0-win-x64/CatIdle.exe`，同一输出目录有 ZIP 和校验文件。
- Windows 11 隔离整窗对照见本地 `smoke/frame-baseline` 与 `smoke/frame-fixed100`、`frame-fixed133`、`frame-fixed150`、`frame-fixed200`、`frame-fixed200-note`。四档缩放下两窗内容区与窗口边界一致。复核了缩小、确认框、月历，以及四条边和四角的缩放命中。未模拟真实鼠标拖边或跨屏操作。临时取图逻辑已移除。
- 42 项相关测试通过。解压包 70 个应用文件和随包指南与源码一致，三进程重启与约 133% 缩放集成自检通过，见本地 `smoke/panel-package-133/result.json`。

## 实机反馈与实现

- `e678873` 同步了离线预览。使用 `node docs/companion-preview/offline.mjs` 生成 `dist/CatIdle-ux.html`，示例数据只在页面内生效。
- `f6e8a99` 按 3:4 角色画幅贴边，气泡的最小宽度不再限制左右位置。入口常规位置向外移 15、上移 16 个逻辑像素，贴顶时为扇形留空间。右侧空间不足且左侧更宽时，入口与整个扇形一起换侧。移出后未展开的入口等待 320 毫秒收起，展开时仍留 600 毫秒。
- `d614a77` 设置默认 490 × 560，各滚动区预留空间。换址去掉沿用提示和二次确认，保留有效性校验、原密钥和开关，新服务不引用旧服务的项目总结。「发送范围与脱敏」收进低对比度的警示折叠项。
- 「人设与记忆」恢复三个入口。短期只看本次运行最近 12 个事件和时间，项目按目录选择总结，长期只管理通用记录。Codex 项目详情直达该目录的总结，查看请求记录仍标明跨页目的地。

## 已知业务差异

目标是项目只留总结。本轮按要求先收窄显示范围，未删除或迁移现有数据。[记忆界面](../desktop/ui/memory.mjs)过滤带项目 ID 的长期记录，已移除目录也只展示总结。[记忆存储](../desktop/memory.cjs)仍会在 `commit` 保存项目偏好和重要节点，在 `snapshot` 为同一项目的授权请求选择符合条件的记录。清空项目总结或通用长期记忆都不会清除这些项目记录。后续如统一底层行为，需要同时处理新记录写入、召回、旧数据保留或迁移和对应的权限校验。

## 上一轮本地交付与验证

- 使用 `$env:CATIDLE_OUTPUT='companion-ui-revised'` 后执行 `npm run build`。试用入口为 `dist/companion-ui-revised/CatIdle-Pet-0.7.0-win-x64/CatIdle.exe`，同级目录有 ZIP 和校验文件。保留原 `dist/companion-ui`，普通启动共用用户数据，试用前退出旧版并备份。
- 123 项 Node 测试通过。解压包 70 个应用文件及随包指南与源文件一致，三进程重启检查通过。100% 新装和 150% 旧配置升级完成集成自检，分别见本地 `smoke/ui-revised-clean/result.json` 和 `smoke/ui-revised-upgrade/result.json`。回放共 173 帧，未发现角色截断或窗口移位。200% 边缘及交叉场景见 `smoke/ui-revised-200/cross.json`。
- 旧系统保留不透明底和原生区域裁切。初版在调整尺寸事件中同步修改区域会导致进程退出，已延后到该轮消息结束再合并处理。早期升级自检遇到确认清空请求记录后列表尚未刷新，改为确认按钮直接执行，原断言复测通过。
- 自检限于隔离配置、回环模型、模拟额度和临时项目。下一步关注真实多屏混合缩放拖动、不同系统透明效果和鼠标从角色移到入口的手感。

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
