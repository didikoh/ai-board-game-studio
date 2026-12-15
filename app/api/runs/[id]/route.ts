import { getRun } from "@/lib/studio/run-store";
import { localRequestError } from "@/lib/providers/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/runs/[id] — the full saved run, or 404. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = localRequestError(request);
  if (denied) return denied;
  const { id } = await params;
  const run = await getRun(id);
  if (!run) {
    return Response.json({ error: "未找到该设计项目。" }, { status: 404 });
  }
  return Response.json(run, { headers: { "Cache-Control": "no-store" } });
}
