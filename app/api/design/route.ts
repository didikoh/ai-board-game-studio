import { prepareRun, type Session } from "@/lib/studio/prepare";
import { getRun } from "@/lib/studio/run-store";
import { localRequestError, settingsError } from "@/lib/providers/http";
import { ProviderError, resolveTeam, type Team } from "@/lib/providers/settings";
import { readSettings } from "@/lib/providers/store";
import { checkTeam } from "@/lib/providers/status";
import { encodeSSEBytes, SSE_HEADERS } from "@/lib/studio/event-writer";
import { runStudio } from "@/lib/studio/run-studio";
import type { StudioEvent } from "@/lib/studio/types";

const running = new Set<string>();

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/design — runs the whole studio workflow inside this one request and
 * streams progress back as Server-Sent Events. No background jobs: if the client
 * disconnects, `request.signal` aborts and the orchestrator stops.
 */
export async function POST(request: Request) {
  const denied = localRequestError(request);
  if (denied) return denied;
  // --- validate input up front (plain JSON errors, before streaming starts) --
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError(400, "请求体不是合法的 JSON。");
  }

  let session: Session;
  let team: Team;
  try {
    const settings = await readSettings();
    session = await prepareRun(rawBody, settings);
    team = resolveTeam(settings);
    const pending = session.draft.plan.slice(
      session.reuse,
      session.control.review ? session.reuse + 1 : undefined,
    );
    const health = await checkTeam(
      Object.fromEntries(pending.map(({ agentId }) => [agentId, team[agentId]])),
      request.signal,
    );
    if (!health.ready) return jsonError(503, health.message);
  } catch (error) {
    return settingsError(error);
  }

  const id = session.draft.runId;
  if (running.has(id)) return jsonError(409, "该项目已经在运行。");
  running.add(id);
  // Another request may have finished while we were checking the model server.
  if (session.source && "updatedAt" in session.source) {
    const latest = await getRun(id);
    if (!latest || !("updatedAt" in latest) || latest.updatedAt !== session.source.updatedAt) {
      running.delete(id);
      return jsonError(409, "进度已变化，请从历史记录重新打开。");
    }
  }
  // --- stream the workflow ---------------------------------------------------
  const encoder = new TextEncoder();
  const signal = request.signal;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const emit = (event: StudioEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encodeSSEBytes(event, encoder));
        } catch {
          closed = true; // controller already closed (client gone)
        }
      };

      try {
        await runStudio(session, emit, team, signal);
      } catch (err) {
        if (isAbort(err, signal)) {
          // Client cancelled — stop quietly, no run_failed event.
        } else {
          emit({
            type: "run_failed",
            error: friendlyError(err),
            timestamp: new Date().toISOString(),
          });
        }
      } finally {
        running.delete(id);
        if (!closed) {
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        }
      }
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}

function jsonError(status: number, message: string): Response {
  return Response.json({ error: message }, { status });
}

function isAbort(err: unknown, signal: AbortSignal): boolean {
  return (
    signal.aborted ||
    (err instanceof DOMException && err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
}

function friendlyError(err: unknown): string {
  if (err instanceof ProviderError) return err.message;
  return "生成过程中出现问题，请稍后重试或检查模型设置。";
}
