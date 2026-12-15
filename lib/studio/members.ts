import { z } from "zod";
import { AGENT_REGISTRY } from "@/agents/agent-registry";
import { composeSystemPrompt, SHARED_AGENT_RULES } from "@/agents/agent-definition";
import { publicAgentMessageSchema } from "@/agents/schemas";
import { ProviderError, type Settings } from "@/lib/providers/settings";
import { AGENT_VISUALS, PHASE_ORDER } from "./agent-visuals";
import {
  AGENT_IDS,
  type AgentId,
  type MemberId,
  type MemberProfile,
  type MemberStep,
  type PublicAgentMessage,
} from "./types";

export const advisorSchema = z.object({ publicMessage: publicAgentMessageSchema });

export function defaultsFor(id: AgentId): MemberProfile {
  const a = AGENT_REGISTRY[id];
  return {
    name: a.displayName,
    emoji: AGENT_VISUALS[id].emoji,
    temperature: a.temperature,
    prompt: a.systemPrompt.slice(SHARED_AGENT_RULES.length).trim(),
  };
}

export function builtins() {
  return Object.fromEntries(AGENT_IDS.map((id) => [id, defaultsFor(id)])) as Record<AgentId, MemberProfile>;
}

export function memberProfile(settings: Settings, id: MemberId): MemberProfile {
  if (AGENT_IDS.includes(id as AgentId))
    return settings.profiles?.[id as AgentId] ?? defaultsFor(id as AgentId);
  const advisor = settings.advisors?.find((a) => a.id === id);
  if (!advisor) throw new ProviderError("找不到这位桌游顾问。");
  return advisor;
}

export function outputSchema(id: MemberId): z.ZodType<{ publicMessage: PublicAgentMessage }> {
  return AGENT_REGISTRY[id as AgentId]?.outputSchema ?? advisorSchema;
}

export function definition(settings: Settings, id: MemberId) {
  const role = memberProfile(settings, id);
  const builtin = AGENT_REGISTRY[id as AgentId];
  const schema = outputSchema(id);
  const instruction = builtin
    ? ""
    : "\n作为桌游专项顾问，把可执行建议放在 publicMessage 的要点和决定中。仅输出 publicMessage。";
  return {
    ...role,
    schema,
    system: composeSystemPrompt(`成员名称：${role.name}\n${role.prompt}${instruction}`),
  };
}

export function studioPlan(settings: Settings): MemberStep[] {
  const result: MemberStep[] = [];
  for (const { phase, agentId } of PHASE_ORDER) {
    if (phase === "validation") continue;
    const profile = memberProfile(settings, agentId);
    result.push({ agentId, agentName: profile.name, emoji: profile.emoji, phase });
    const stage = phase === "direction" ? "concept" : phase === "playtest" ? "revision" : null;
    for (const a of settings.advisors ?? []) {
      if (a.enabled && a.stage === stage)
        result.push({ agentId: a.id, agentName: a.name, emoji: a.emoji, phase: "advisor" });
    }
  }
  return result;
}
