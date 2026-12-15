import { z } from "zod";
import { designRequestSchema } from "@/agents/schemas";
import { ProviderError, type Settings } from "@/lib/providers/settings";
import { getRun, newRunId } from "./run-store";
import { outputSchema, studioPlan } from "./members";
import { stepOutput } from "./review";
import type { DraftRun, RunControl, StoredRun, MemberStep } from "./types";

const controlSchema = z.object({
  sourceId: z.string().uuid().optional(),
  revision: z.string().optional(),
  review: z.boolean().optional(),
  restartAt: z.number().int().nonnegative().optional(),
  feedback: z.string().trim().max(2000).optional(),
  edit: z.unknown().optional(),
});

export type Session = {
  draft: DraftRun;
  control: RunControl;
  source?: StoredRun;
  reuse: number;
  settings: Settings;
};

// Previously completed steps are immutable inputs even if a consultant has
// since been removed. Match the requested step by role and phase, never by
// its new position, so feedback cannot silently go to a different model.
function resumePlan(source: StoredRun, reuse: number, active: MemberStep[]): MemberStep[] {
  const previous = source.agentMessages
    .slice(0, reuse)
    .map(({ agentId, agentName, emoji, phase }) => ({ agentId, agentName, emoji, phase }));
  const target = source.agentMessages[reuse] ?? source.plan?.[reuse];
  if (!target && previous.at(-1)?.phase === "rulebook") return previous;
  const start = active.findIndex((step) => step.phase === target?.phase && step.agentId === target?.agentId);
  const before = previous.filter((step) => step.phase !== "advisor").map((step) => step.phase);
  const required = active
    .slice(0, start)
    .filter((step) => step.phase !== "advisor")
    .map((step) => step.phase);
  if (start < 0 || before.join() !== required.join())
    throw new ProviderError("待执行成员已移除或更换阶段。请恢复该顾问的配置，或从更早的发言重跑。");
  const heard = new Set(previous.filter((step) => step.phase === "advisor").map((step) => step.agentId));
  return [...previous, ...active.slice(start).filter((step) => !heard.has(step.agentId))];
}

export async function prepareRun(input: unknown, settings: Settings): Promise<Session> {
  const options = controlSchema.safeParse((input as { control?: unknown } | null)?.control ?? {});
  if (!options.success) throw new ProviderError("运行选项无效，请重新选择步骤。");
  const control = options.data;
  const source = control.sourceId ? await getRun(control.sourceId) : undefined;
  if (control.sourceId && !source) throw new ProviderError("找不到之前的运行记录。");
  const parsed = designRequestSchema.safeParse(source?.request ?? input);
  if (!parsed.success) throw new ProviderError("输入校验失败：" + parsed.error.issues[0].message);
  const current = source && "updatedAt" in source ? source : undefined;
  if (current && current.updatedAt !== control.revision)
    throw new ProviderError("进度已变化，请从历史记录重新打开。");
  if (current && control.restartAt == null) control.feedback ??= current.pendingFeedback;
  const reuse = control.restartAt ?? source?.agentMessages.length ?? 0;
  if (control.restartAt != null && (!source || reuse >= source.agentMessages.length))
    throw new ProviderError("请指定已完成的发言进行重跑。");
  if (source && !current && control.restartAt == null)
    throw new ProviderError("已完成的项目需要选择重跑步骤。");
  if (control.edit !== undefined && (!current || !reuse || control.restartAt != null))
    throw new ProviderError("只能修改当前待确认的结果。");
  const active = studioPlan(settings);
  const plan = source ? resumePlan(source, reuse, active) : active;
  for (const [index, entry] of (source?.agentMessages.slice(0, reuse) ?? []).entries()) {
    const schema = outputSchema(entry.agentId);
    const original = stepOutput(source!, entry);
    const isEdit = index === reuse - 1 && control.edit !== undefined;
    const validated = schema.safeParse(isEdit ? control.edit : original);
    if (!validated.success) {
      const issue = validated.error.issues[0];
      throw new ProviderError(
        `请检查 ${entry.agentName} 的 ${issue.path.join(".") || "JSON"} 字段 · ${issue.message}`,
      );
    }
    if (isEdit) control.edit = validated.data;
  }
  const now = new Date().toISOString();
  const draft: DraftRun = {
    runId: current?.runId ?? newRunId(),
    parentRunId: current ? current.parentRunId : source?.runId,
    createdAt: current?.createdAt ?? now,
    updatedAt: current?.updatedAt ?? now,
    request: parsed.data,
    status: "paused",
    plan,
    usage: [...(current?.usage ?? [])],
    agentMessages: [],
  };
  return { draft, control, settings, source: source ?? undefined, reuse };
}
