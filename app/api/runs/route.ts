import { listRuns } from "@/lib/studio/run-store";
import { localRequestError } from "@/lib/providers/http";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/runs?limit=5 — recent run summaries, newest first. */
export async function GET(request: NextRequest) {
  const denied = localRequestError(request);
  if (denied) return denied;
  const limitParam = request.nextUrl.searchParams.get("limit");
  let limit: number | undefined;
  if (limitParam !== null) {
    const n = Number(limitParam);
    limit = Number.isFinite(n) ? Math.max(1, Math.min(100, Math.trunc(n))) : undefined;
  }
  const runs = await listRuns(limit);
  return Response.json({ runs }, { headers: { "Cache-Control": "no-store" } });
}
