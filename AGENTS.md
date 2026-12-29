# CatIdle 开发交接

先看 [当前进度](docs/handoff.md)，再按需读 [陪伴交互约定](docs/companion.md) 和 [模块、测试与发布](docs/development.md)。开始前检查 `git status -sb` 和最近提交。计划与现状冲突时以代码、测试和用户最新决定为准，并修正文档。

## 规划与执行分开

- 规划会话负责产品取舍、当轮范围和验收标准，依据试用反馈更新文档。只有规划请求时，不改程序。
- 执行会话从交接页进入，按已定范围直接实现、验证并提供本地试用入口。技术细节由执行者选择。仅在改变用户交互、数据权限或范围的决定上回到规划会话，先推进不受影响的工作。
- 两个会话共享仓库文件，不假设能读取对方聊天。交接前核对工作目录、分支和未提交修改。执行中由执行会话更新进度，规划会话等回传后再改同一份交接页。若使用独立工作树，先确认已经包含本轮文档。
- 执行结束时在交接页留下实测与待验证项，并给用户一段可带回规划会话的简短回报。把「已实现」「已验证」「用户已认可」分开记录。发布按当轮授权处理。

## 开发约定

- CatIdle 是 Windows 桌面伙伴。保留离线触摸体验，不引入通用聊天框。预测要经用户确认，猫猫不自行派发任务。
- 每轮围绕一个能亲手试的场景开发。把试用入口、预期表现、实测结果和剩余疑点交给下一轮。优先消除最影响体验的不确定性。
- 桌面集成留在 `desktop/`。共享动画核心 `packages/core/` 保持与 Electron、文件系统和模型服务解耦。避免在每帧循环里做 I/O。
- 代码变动根据影响范围运行 `npm run test:model`、桌面 `npm run smoke` 或网页 `npm run build:web`。涉及窗口焦点、全局按键、真实会话时，单独记录人工或集成验证情况。纯文档改动检查链接及 diff 即可。
- 完成一轮后更新 [交接页](docs/handoff.md)，替换过时状态。长期产品决定更新 [交互约定](docs/companion.md)，已有实现细节更新 [开发文档](docs/development.md)。避免把提案写成已发布功能。
- 开发交接随代码公开。用户的会话内容、待办、个人记忆、凭据和授权截图留在本地。示例使用虚构数据。保留[角色与素材许可](assets/models/README.md)和[第三方声明](THIRD_PARTY_NOTICES.md)。

## Safety and Git

- Never hardcode, log or commit secrets. Get explicit approval before deploying, changing production data or credentials, or performing destructive storage operations.
- Preserve unrelated worktree changes. Follow Conventional Commits with an English type and optional scope.
- Do not push directly to `main`. Create a new branch for each feature or change (if not already on one).
- Name branches with a type prefix such as `feat/<slug>`, `fix/<slug>`, `refactor/<slug>`, or `docs/<slug>`.