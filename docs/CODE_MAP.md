# AI 桌游设计实验室代码地图

## 页面与实时进度

- `app/page.tsx` 的 `Home` 渲染 `components/studio-dashboard.tsx` 的 `StudioDashboard`。`ProjectBriefForm` 选择逐步确认，`StudioReview` 修改上一步产物、补充意见和重试，`AgentMessageCard` 从指定发言重跑。
- `hooks/use-studio-run.ts` 的 `useStudioRun` 提交需求和 `RunControl`。`applyEvent` 接收 SSE 用量、发言和产物，`fromStored` 恢复 `DraftRun` 或 `FinalStudioResult`。类型定义在 `lib/studio/types.ts`。
- `app/api/design/route.ts` 的 `POST` 调用 `prepareRun`、`resolveTeam` 和 `checkTeam`，仅检查本次待执行成员。运行中的草稿按 ID 加锁，复核版本后传入 `runStudio`。

## 模型、角色与费用

- `components/model-settings.tsx` 的 `SettingsForm` 管理四页共用的设置草稿，`AgentModels` 分配模型。`components/provider-editor.tsx` 编辑服务和密钥，`components/team-editor.tsx` 的 `MemberEditor` 和 `PriceEditor` 编辑角色、顾问顺序及每个模型的输入输出单价。
- `app/api/settings/route.ts` 的 `GET` 返回脱敏配置或团队状态，`PUT` 保存配置。相邻的 `models/route.ts` 读取模型或测试生成，`agents/route.ts` 提供内置资料及单独试跑。`lib/providers/http.ts` 的 `localRequestError` 限制本机请求。
- `lib/providers/settings.ts` 的 `parseSettings` 校验服务、单价、角色和分配，`resolveTeam` 解析已启用成员的服务和模型。`lib/providers/store.ts` 的 `readSettings` / `saveSettings` 读写本机配置。凭据仅在服务端按服务 ID、类型和地址复用。
- `lib/providers/generate-structured.ts` 的 `generateStructured` 调用 `ollamaChat` 或 `compatibleChat`，经 Zod 校验，最多修复一次。每次尝试分别计时，经 `lib/studio/usage.ts` 的 `readMeter` 解析 Token 和费用。`components/usage-panel.tsx` 的 `UsagePanel` 使用 `groupedUsage` 和 `summarizeUsage` 汇总成员与项目。

## 工作流与历史

- `components/result-tabs.tsx` 的 `ResultTabs` 展示 V2、模拟试玩、平衡报告和规则书。`Actions` 复制或下载 `rulebookMarkdown`，下载设计时序列化完整的 `FinalStudioResult`。
- `agents/agent-registry.ts` 汇总五个核心职位，`agents/schemas.ts` 定义输出。`lib/studio/members.ts` 的 `definition` 组合角色提示词与公共约束，`studioPlan` 按 `agent-visuals.ts` 的 `PHASE_ORDER` 插入初稿和修订顾问。
- `lib/studio/prepare.ts` 的 `prepareRun` 校验需求、版本及编辑内容，`resumePlan` 保留已完成步骤并按角色和阶段匹配后续流程。`lib/studio/review.ts` 的 `stepOutput` 从保存的产物还原结构化输出。
- `lib/studio/run-studio.ts` 的 `runStudio` 复用上游、执行后续步骤并存储草稿或最终结果。`contextFor` 将 `build-context.ts` 的上下文和顾问意见传给成员，`applyOutput` 更新产物并调用 `validateGameDesign` 验证 V2。`rulebook.ts` 的 `buildRulebookMarkdown` 生成规则书。
- `lib/studio/run-store.ts` 的 `saveRun` 原子写入 `runs/<id>.json`。数据目录默认是 `data/`，可用 `STUDIO_DATA_DIR` 同时切换配置与历史。`app/api/runs/route.ts` 和 `app/api/runs/[id]/route.ts` 分别调用 `listRuns` 和 `getRun`。隔离的接口回归测试见 `tests/provider-workflow.test.ts`。
