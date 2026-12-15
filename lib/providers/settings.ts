import { z } from "zod";
import { AGENT_IDS, type AdvisorId, type MemberId } from "@/lib/studio/types";
import { getOllamaConfig } from "@/lib/ollama/types";
import { AGENT_VISUALS } from "@/lib/studio/agent-visuals";

export class ProviderError extends Error {}

const id = z.string().regex(/^[a-z0-9-]{1,64}$/);
const model = z.string().trim().max(256).regex(/^\S*$/, "模型 ID 不能包含空格。");
const connection = z.object({
  rates: z
    .array(
      z.object({
        model: model.min(1),
        input: z.number().nonnegative().max(1e9),
        output: z.number().nonnegative().max(1e9),
      }),
    )
    .max(500)
    .optional(),
  id,
  kind: z.enum(["ollama", "openai"]),
  name: z.string().trim().min(1, "请填写服务名称。").max(48),
  baseUrl: z
    .string()
    .trim()
    .max(1024)
    .transform((raw, ctx) => {
      const url = URL.canParse(raw) ? new URL(raw) : null;
      if (
        !url ||
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
      ) {
        ctx.addIssue({
          code: "custom",
          message: "请填写有效的 HTTP(S) 地址，不要包含密钥、查询参数或片段。",
        });
        return z.NEVER;
      }
      return url.href.replace(/\/+$/, "");
    }),
  apiKey: z
    .string()
    .trim()
    .max(4096)
    .regex(/^[!-~]*$/, "API Key 格式无效。")
    .optional(),
  model,
});
const profile = z.object({
  name: z.string().trim().min(1, "请填写成员名称。").max(32),
  emoji: z.string().trim().min(1, "请填写头像。").max(16),
  prompt: z.string().trim().min(1, "请填写角色提示词。").max(16000),
  temperature: z.number().min(0).max(2),
  useTemperature: z.boolean().optional(),
});
const advisorId = z
  .string()
  .regex(/^advisor-[a-z0-9-]{1,64}$/)
  .transform((v) => v as AdvisorId);
const settingsSchema = z.object({
  providers: z.array(connection).min(1).max(50),
  defaultProviderId: id,
  agents: z.partialRecord(z.union([z.enum(AGENT_IDS), advisorId]), z.object({ providerId: id, model })),
  profiles: z.partialRecord(z.enum(AGENT_IDS), profile).optional(),
  advisors: z
    .array(
      profile.extend({
        id: advisorId,
        enabled: z.boolean(),
        stage: z.enum(["concept", "revision"]),
      }),
    )
    .max(24)
    .optional(),
});
export type Advisor = NonNullable<Settings["advisors"]>[number];

export type Provider = z.infer<typeof connection>;
export type Settings = z.infer<typeof settingsSchema>;
export type ProviderDraft = Provider & { hasKey?: boolean };
export type SettingsDraft = Omit<Settings, "providers"> & { providers: ProviderDraft[] };
export type Team = Record<MemberId, Provider>;
export type TeamStatus = {
  ready: boolean;
  message: string;
  summary: string;
  hasOllama: boolean;
};

export function initialSettings(): Settings {
  const { baseUrl, model } = getOllamaConfig();
  return parseSettings({
    providers: [{ id: "ollama", kind: "ollama", name: "Ollama", baseUrl, model }],
    defaultProviderId: "ollama",
    agents: {},
  });
}

export function publicSettings(settings: Settings): SettingsDraft {
  return {
    ...settings,
    providers: settings.providers.map(({ apiKey, ...fields }) => ({
      ...fields,
      hasKey: Boolean(apiKey),
    })),
  };
}

// An omitted key means "keep". An explicit empty string clears it.
// Never forward stored credentials to an edited URL, including during discovery.
function withCredentials(provider: Provider, previous?: Settings): Provider {
  const { baseUrl, kind } = provider;
  const old = previous?.providers.find(
    (p) => p.id === provider.id && p.kind === kind && p.baseUrl === baseUrl,
  );
  if (kind === "ollama") return { ...provider, apiKey: undefined };
  const apiKey = provider.apiKey ?? old?.apiKey;
  const url = new URL(baseUrl);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!local && url.protocol !== "https:") {
    throw new ProviderError("远程 API 地址必须使用 HTTPS。");
  }
  if (!local && !apiKey) {
    throw new ProviderError(`请为「${provider.name}」填写 API Key。更换地址后需要重新输入。`);
  }
  return { ...provider, apiKey: apiKey || undefined };
}

export function parseConnection(input: unknown, previous: Settings): Provider {
  const result = connection.safeParse(input);
  if (!result.success) throw new ProviderError(result.error.issues[0].message);
  return withCredentials(result.data, previous);
}

export function parseSettings(input: unknown, previous?: Settings): Settings {
  const result = settingsSchema.safeParse(input);
  if (!result.success) throw new ProviderError(result.error.issues[0].message);
  const settings = result.data;
  const ids = new Set<string>();
  const names = new Set<string>();
  settings.providers = settings.providers.map((p) => {
    if (ids.has(p.id) || names.has(p.name.toLowerCase())) {
      throw new ProviderError("服务名称或编号重复，请为每个服务使用不同的名称。");
    }
    ids.add(p.id);
    names.add(p.name.toLowerCase());
    if (!p.model) throw new ProviderError(`请为「${p.name}」选择或填写默认模型。`);
    if (p.rates && new Set(p.rates.map((r) => r.model)).size !== p.rates.length)
      throw new ProviderError(`「${p.name}」中同一模型只能填写一组单价。`);
    return withCredentials(p, previous);
  });
  if (
    !ids.has(settings.defaultProviderId) ||
    Object.values(settings.agents).some((a) => !a || !ids.has(a.providerId))
  ) {
    throw new ProviderError("当前设置引用了已删除的服务，请重新分配模型。");
  }
  const members = new Set<string>(AGENT_IDS);
  const memberNames = new Set(
    AGENT_IDS.map((id) => settings.profiles?.[id]?.name ?? AGENT_VISUALS[id].displayName),
  );
  if (memberNames.size !== members.size) throw new ProviderError("请为每位成员使用不同的名称。");
  for (const advisor of settings.advisors ?? []) {
    if (members.has(advisor.id) || memberNames.has(advisor.name))
      throw new ProviderError("顾问名称或编号重复。");
    members.add(advisor.id);
    memberNames.add(advisor.name);
  }
  if (Object.keys(settings.agents).some((key) => !members.has(key)))
    throw new ProviderError("存在未知的成员分配。");
  return settings;
}

/** Snapshot active routes before the first call, including repeat phases and repairs. */
export function resolveTeam(settings: Settings): Team {
  const team = {} as Team;
  const active = (settings.advisors ?? []).filter((a) => a.enabled).map((a) => a.id);
  for (const agentId of [...AGENT_IDS, ...active]) {
    const choice = settings.agents[agentId];
    const providerId = choice?.providerId ?? settings.defaultProviderId;
    const provider = settings.providers.find((p) => p.id === providerId);
    if (!provider) throw new ProviderError("找不到分配给成员的服务。");
    team[agentId] = { ...provider, model: choice?.model || provider.model };
  }
  return team;
}
