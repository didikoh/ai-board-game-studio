import {
  creativeDirectorOutputSchema,
  leadDesignerOutputSchema,
  balanceAnalystOutputSchema,
  playtesterOutputSchema,
  rulebookEditorOutputSchema,
  type GameDesign,
  type DesignVersion,
} from "@/agents/schemas";
import { generateStructured } from "@/lib/providers/generate-structured";
import { ProviderError, type Team } from "@/lib/providers/settings";
import {
  buildRequestBlock,
  balanceContext,
  directorContext,
  leadDesignerV1Context,
  leadDesignerV2Context,
  playtestContext,
  rulebookContext,
} from "./build-context";
import { definition, outputSchema } from "./members";
import type { Session } from "./prepare";
import { stepOutput } from "./review";
import { buildRulebookMarkdown } from "./rulebook";
import { saveRun } from "./run-store";
import { determineRunStatus } from "./status";
import type { DraftRun, EmitFn, FinalStudioResult, StudioPhase } from "./types";
import { validateGameDesign } from "./validators";

export const MAX_REVISION_COUNT = 1;

function contextFor(d: DraftRun, phase: StudioPhase) {
  const { request, direction, designV1, balanceV1, playtest, designV2, validation, finalBalanceReview } = d;
  const advice = d.agentMessages
    .filter((m) => m.phase === "advisor")
    .map((m) => ({ 顾问: m.agentName, 建议: m.message }));
  const suggestions = advice.length ? "\n【桌游顾问意见，请在设计中回应】\n" + JSON.stringify(advice) : "";
  switch (phase) {
    case "direction":
      return directorContext(request);
    case "advisor":
      return [
        buildRequestBlock(request),
        "请按你的顾问职责检查以下资料，向主设计师提供具体建议。只输出 publicMessage。",
        JSON.stringify({ direction, designV1, balanceV1, playtest }),
        ...advice.map(({ 顾问, 建议 }) => `前序顾问「${顾问}」的决定：${建议.decision}`),
      ].join("\n");
    case "design_v1":
      return leadDesignerV1Context(request, direction!) + suggestions;
    case "balance_v1":
      return balanceContext(request, designV1!, false);
    case "playtest":
      return playtestContext(designV1!, balanceV1!);
    case "design_v2":
      return leadDesignerV2Context(request, direction!, designV1!, balanceV1!, playtest!) + suggestions;
    case "final_balance":
      return balanceContext(request, designV2!, true, validation!);
    case "rulebook":
      return rulebookContext(designV2!, finalBalanceReview!, playtest!);
    default:
      throw new ProviderError("未知的桌游设计阶段。");
  }
}

function applyOutput(d: DraftRun, phase: StudioPhase, output: unknown, emit: EmitFn) {
  switch (phase) {
    case "direction":
      d.direction = creativeDirectorOutputSchema.parse(output).direction;
      break;
    case "balance_v1":
      d.balanceV1 = balanceAnalystOutputSchema.parse(output).report;
      break;
    case "playtest":
      d.playtest = playtesterOutputSchema.parse(output).report;
      break;
    case "design_v1": {
      d.designV1 = withVersion(leadDesignerOutputSchema.parse(output).design, "v1");
      emit(artifactEvent("v1", d.designV1));
      break;
    }
    case "design_v2": {
      d.designV2 = withVersion(leadDesignerOutputSchema.parse(output).design, "v2");
      emit(artifactEvent("v2", d.designV2));
      d.validation = validateGameDesign(d.designV2, d.balanceV1!);
      emit({ type: "validation_completed", report: d.validation, timestamp: nowIso() });
      break;
    }
    case "final_balance":
      d.finalBalanceReview = balanceAnalystOutputSchema.parse(output).report;
      break;
    case "rulebook":
      d.rulebook = rulebookEditorOutputSchema.parse(output).rulebook;
      break;
  }
}

/** Rebuild earlier artifacts without model calls. A manual stop closes the HTTP stream. */
export async function runStudio(session: Session, emit: EmitFn, team: Team, signal?: AbortSignal) {
  const { draft: d, control, source, reuse, settings } = session;
  emit({ type: "run_started", runId: d.runId, plan: d.plan, usage: [...d.usage], timestamp: nowIso() });
  const stop = async (status: DraftRun["status"], error?: string) => {
    d.status = status;
    d.updatedAt = new Date(Math.max(Date.now(), Date.parse(d.updatedAt) + 1)).toISOString();
    d.error = error;
    try {
      await saveRun(d);
    } catch {
      throw new ProviderError("无法保存设计进度，请检查本机数据目录的磁盘空间和写入权限。");
    }
    if (!signal?.aborted) emit({ type: "run_stopped", draft: d, timestamp: nowIso() });
  };

  for (const [index, step] of d.plan.entries()) {
    const { phase, agentId, agentName } = step;
    if (index < reuse && source) {
      const previous = source.agentMessages[index];
      const edited = control.edit !== undefined && index === reuse - 1;
      const answer = outputSchema(agentId).parse(edited ? control.edit : stepOutput(source, previous));
      const entry = {
        ...previous,
        message: answer.publicMessage,
        ...(edited ? { edited: true } : {}),
        ...(d.parentRunId === source.runId ? { reused: true } : {}),
      };
      d.agentMessages.push(entry);
      emit({ type: "agent_message", ...entry });
      applyOutput(d, phase, answer, emit);
      continue;
    }

    const provider = team[agentId];
    const modelLabel = `${provider.name} · ${provider.model}`;
    const role = definition(settings, agentId);
    const feedback = index === reuse ? control.feedback : undefined;
    try {
      signal?.throwIfAborted();
      emit({ type: "agent_started", ...step, modelLabel, timestamp: nowIso() });
      const answer = await generateStructured({
        provider,
        system: role.system,
        schema: role.schema,
        temperature: role.temperature,
        useTemperature: role.useTemperature,
        user: contextFor(d, phase) + (feedback ? "\n【用户本次补充意见】\n" + feedback : ""),
        signal,
        onUsage(attempt) {
          const call = { ...step, modelLabel, ...attempt };
          d.usage.push(call);
          emit({ type: "usage", call, timestamp: nowIso() });
        },
      });
      const entry = { ...step, modelLabel, feedback, message: answer.publicMessage, timestamp: nowIso() };
      d.agentMessages.push(entry);
      emit({ type: "agent_message", ...entry });
      applyOutput(d, phase, answer, emit);
    } catch (error) {
      d.pendingFeedback = feedback;
      if (signal?.aborted) return stop("cancelled");
      const detail = error instanceof ProviderError ? error.message : "调用失败，请检查模型设置或稍后重试。";
      return stop("failed", `${agentName}（${modelLabel}） · ${detail}`);
    }
    if (control.review) return stop("paused");
  }

  const result: FinalStudioResult = {
    runId: d.runId,
    parentRunId: d.parentRunId,
    createdAt: d.createdAt,
    completedAt: nowIso(),
    request: d.request,
    plan: d.plan,
    usage: d.usage,
    agentMessages: d.agentMessages,
    direction: d.direction!,
    designV1: d.designV1!,
    balanceV1: d.balanceV1!,
    playtest: d.playtest!,
    designV2: d.designV2!,
    validation: d.validation!,
    finalBalanceReview: d.finalBalanceReview!,
    rulebook: d.rulebook!,
    rulebookMarkdown: buildRulebookMarkdown(d.designV2!, d.rulebook!, d.playtest!),
    status: determineRunStatus(d.validation!, d.finalBalanceReview!),
  };
  emit(artifactEvent("final", result.designV2));
  let saveWarning: string | undefined;
  try {
    await saveRun(result);
  } catch {
    saveWarning = "无法写入项目历史。请先下载规则书和 JSON，再检查本机数据目录的空间和写入权限。";
  }
  emit({ type: "run_completed", result, saveWarning, timestamp: nowIso() });
  return result;
}

function withVersion(design: GameDesign, version: DesignVersion): GameDesign {
  return { ...design, metadata: { ...design.metadata, version } };
}

function artifactEvent(version: DesignVersion, design: GameDesign) {
  return {
    type: "artifact_updated" as const,
    version,
    summary: designSummary(design),
    artifact: design,
    timestamp: nowIso(),
  };
}

function designSummary(design: GameDesign): string {
  const { metadata, audience } = design;
  const players =
    audience.minPlayers === audience.maxPlayers
      ? `${audience.minPlayers} 人`
      : `${audience.minPlayers}-${audience.maxPlayers} 人`;
  return `《${metadata.title}》· ${players} · 约 ${audience.estimatedMinutes} 分钟`;
}

function nowIso() {
  return new Date().toISOString();
}
