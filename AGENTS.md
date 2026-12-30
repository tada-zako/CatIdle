# CatIdle 开发约定

开始前检查 `git status -sb`、最近提交和当前工作树。先看 [docs/handoff.md](docs/handoff.md) 了解当前基线和任务状态，再按需读[交互约定](docs/companion.md)与[开发验证](docs/development.md)。有新的执行计划时按用户确认的范围和交接页指向的计划工作。[归档](docs/archive/README.md)仅作查证，不延续旧任务、权限或停止条件。

## 规划和持续执行

- 规划会话负责与用户对齐体验、范围、权限和完成条件。仅有规划请求时不改程序，不启动持续执行。
- 执行会话从包含计划的本地提交开始，在功能分支按依赖持续实现、观察、修复、复测和提交。交接通过文件完成，不假设能读取此前聊天。阶段检查点用于恢复工作，无需逐个等待用户试用。
- 遇到缺陷先复现再修。涉及新增权限、超出范围的产品决定或外部阻塞时，记录事实和剩余条件，继续其他已授权任务。不得用历史探针或暂缓功能填补等待时间。
- 执行期间由执行会话更新交接表，保留当前差异、提交、证据和下一步。规划会话收到回传后再更新范围。用户新决定优先，发现计划与代码不一致时核实并修正记录，明确区分目标、已实现、已验证和用户认可。
- 到达本轮计划的完成条件后交付本地试用包、报告及试用入口，等待新的产品目标。不得自行扩大到推送、发版或部署。

## 实现与验证

- CatIdle 是 Windows 桌面陪伴 Bot。陪伴生成统一开关，Codex 按项目授权，保留离线互动、原生拖动和单气泡，无通用聊天框。建议只支持暂存或复制，不做原会话回写和 CLI 摘要。日常与 Codex 口述共用一个人设编辑入口，搭话频率独立设置。额度守卫只读，范围限于周额度显示与提醒。
- 桌面集成在 `desktop/`。共享动画核心 `packages/core/` 不依赖 Electron、文件系统或模型服务。每帧循环里不做 I/O。新增资源核对渲染白名单和 Windows 打包列表。
- 每项先跑相关测试，最终按本轮计划的交叉场景和包内验证收尾。测试授权及离线边界只适用于当前目标。不得削弱断言。纯文档变更检查链接、示例与差异。
- 交接与文档随仓库公开。只使用虚构样例，不提交个人配置、Hook、记忆、便签、日志、私信或授权截图。保留[角色与素材许可](assets/models/README.md)和[第三方声明](THIRD_PARTY_NOTICES.md)。

## Safety and Git

- Never hardcode, log or commit secrets. Get explicit approval before deploying, changing production data or credentials, or performing destructive storage operations.
- Preserve unrelated worktree changes. Follow Conventional Commits with an English type and optional scope.
- Do not push directly to `main`. Create a new branch for each feature or change (if not already on one).
- Name branches with a type prefix such as `feat/<slug>`, `fix/<slug>`, `refactor/<slug>`, or `docs/<slug>`.
