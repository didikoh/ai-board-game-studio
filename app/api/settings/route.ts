import { localRequestError, settingsError } from "@/lib/providers/http";
import { parseSettings, publicSettings, resolveTeam } from "@/lib/providers/settings";
import { checkTeam } from "@/lib/providers/status";
import { readSettings, saveSettings } from "@/lib/providers/store";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const denied = localRequestError(request);
  if (denied) return denied;
  try {
    const settings = await readSettings();
    if (new URL(request.url).searchParams.has("status")) {
      return Response.json(await checkTeam(resolveTeam(settings), request.signal), { headers });
    }
    return Response.json(publicSettings(settings), { headers });
  } catch (error) {
    return settingsError(error);
  }
}

export async function PUT(request: Request) {
  const denied = localRequestError(request);
  if (denied) return denied;
  try {
    const settings = parseSettings(await request.json().catch(() => null), await readSettings());
    await saveSettings(settings);
    return Response.json(publicSettings(settings), { headers });
  } catch (error) {
    return settingsError(error);
  }
}
