import { z } from "zod";
import { listModels } from "@/lib/providers/client";
import { generateStructured } from "@/lib/providers/generate-structured";
import { localRequestError, settingsError } from "@/lib/providers/http";
import { parseConnection, ProviderError } from "@/lib/providers/settings";
import { readSettings } from "@/lib/providers/store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const denied = localRequestError(request);
  if (denied) return denied;
  try {
    const provider = parseConnection(await request.json().catch(() => null), await readSettings());
    if (new URL(request.url).searchParams.has("test")) {
      if (!provider.model) throw new ProviderError("请先选择或填写模型 ID。");
      await generateStructured({
        provider,
        system: "Return JSON only.",
        user: 'Return exactly {"ok":true}.',
        schema: z.object({ ok: z.literal(true) }),
        temperature: 0,
        signal: request.signal,
      });
      return Response.json({ ok: true });
    }
    return Response.json({ models: await listModels(provider, request.signal) });
  } catch (error) {
    return settingsError(error);
  }
}
