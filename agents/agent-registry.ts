import type { AgentId } from "@/lib/studio/types";
import type { AgentDefinition } from "./agent-definition";
import { creativeDirectorAgent } from "./creative-director.agent";
import { leadDesignerAgent } from "./lead-designer.agent";
import { balanceAnalystAgent } from "./balance-analyst.agent";
import { playtesterAgent } from "./playtester.agent";
import { rulebookEditorAgent } from "./rulebook-editor.agent";

export {
  creativeDirectorAgent,
  leadDesignerAgent,
  balanceAnalystAgent,
  playtesterAgent,
  rulebookEditorAgent,
};

/** All agents keyed by the same ids used in model assignments. */
export const AGENT_REGISTRY = {
  "creative-director": creativeDirectorAgent,
  "lead-designer": leadDesignerAgent,
  "balance-analyst": balanceAnalystAgent,
  "playtester": playtesterAgent,
  "rulebook-editor": rulebookEditorAgent,
} as const satisfies Record<AgentId, AgentDefinition<unknown>>;

export type AgentMeta = {
  id: AgentId;
  name: string;
  displayName: string;
  description: string;
};

/** Lightweight, serialisable metadata for the UI (no prompts / schemas). */
export const AGENT_META: Record<AgentId, AgentMeta> = Object.fromEntries(
  (Object.keys(AGENT_REGISTRY) as AgentId[]).map((id) => {
    const a = AGENT_REGISTRY[id];
    return [id, { id, name: a.name, displayName: a.displayName, description: a.description }];
  }),
) as Record<AgentId, AgentMeta>;

export function getAgentDisplayName(id: AgentId): string {
  return AGENT_REGISTRY[id].displayName;
}
