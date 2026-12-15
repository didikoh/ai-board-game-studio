import { AGENT_VISUALS } from "@/lib/studio/agent-visuals";
import type { AgentId } from "@/lib/studio/types";
import { listModels } from "./client";
import { ProviderError, type Provider, type TeamStatus } from "./settings";

// No automatic cloud requests. Only check Ollama servers assigned to active roles.
export async function checkTeam(team: Record<string, Provider>, signal?: AbortSignal): Promise<TeamStatus> {
  const targets = Object.values(team);
  const servers = new Map(targets.filter((p) => p.kind === "ollama").map((p) => [p.baseUrl, p]));
  const unique = new Set(targets.map((p) => JSON.stringify([p.id, p.model])));
  const summary =
    unique.size === 1
      ? `${targets[0].name} · ${targets[0].model}`
      : `${targets.length} 位成员 · ${unique.size} 个模型`;
  const status = { summary, hasOllama: servers.size > 0 };
  const available = new Map<string, string[]>();
  try {
    await Promise.all(
      [...servers.values()].map(async (p) => {
        try {
          available.set(p.baseUrl, await listModels(p, signal));
        } catch (error) {
          if (error instanceof ProviderError) throw new ProviderError(`${p.name} · ${error.message}`);
          throw error;
        }
      }),
    );
    for (const [id, { kind, baseUrl, model, name }] of Object.entries(team)) {
      if (kind === "ollama" && !available.get(baseUrl)?.includes(model)) {
        throw new ProviderError(
          `${AGENT_VISUALS[id as AgentId]?.displayName ?? "顾问"}在 ${name} 中找不到 ${model}。请在右上角「模型设置」中选择已安装的模型或切换服务。`,
        );
      }
    }
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
    return { ...status, ready: false, message: error.message };
  }
  return {
    ...status,
    ready: true,
    message: targets.some((p) => p.kind === "openai") ? "已配置，运行时验证 API 权限。" : "本地模型已就绪。",
  };
}
