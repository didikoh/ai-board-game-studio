import { localRequestError, settingsError } from "@/lib/providers/http";
import { parseSettings, ProviderError, resolveTeam } from "@/lib/providers/settings";
import { readSettings } from "@/lib/providers/store";
import { generateStructured } from "@/lib/providers/generate-structured";
import { builtins, definition } from "@/lib/studio/members";
import type { Attempt } from "@/lib/studio/usage";
import type { MemberId } from "@/lib/studio/types";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return localRequestError(request) ?? Response.json(builtins());
}

export async function POST(request: Request) {
  const denied = localRequestError(request);
  if (denied) return denied;
  const usage: Attempt[] = [];
  try {
    const body = await request.json();
    const settings = parseSettings(body.settings, await readSettings());
    const team = resolveTeam(settings);
    if (typeof body.id !== "string" || !Object.hasOwn(team, body.id))
      throw new ProviderError("请先启用该成员。");
    if (typeof body.input !== "string" || !body.input.trim() || body.input.length > 8000)
      throw new ProviderError("请填写测试任务。");
    const id = body.id as MemberId;
    const role = definition(settings, id);
    const provider = team[id];
    const output = await generateStructured({
      ...role,
      provider,
      user: body.input,
      signal: request.signal,
      onUsage: (a) => usage.push(a),
    });
    return Response.json({ output, usage, modelLabel: `${provider.name} · ${provider.model}` });
  } catch (error) {
    if (error instanceof ProviderError)
      return Response.json({ error: error.message, usage }, { status: 400 });
    return settingsError(error);
  }
}
