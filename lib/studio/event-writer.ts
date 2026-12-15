import type { StudioEvent } from "./types";

/** Headers for a Server-Sent Events response. */
export const SSE_HEADERS: Record<string, string> = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  // Disable proxy buffering so events flush immediately.
  "X-Accel-Buffering": "no",
};

/**
 * Encode a StudioEvent as a single SSE frame:
 *
 *   event: <type>\n
 *   data: <json>\n
 *   \n
 *
 * `data` is always valid JSON and the whole event's `type` doubles as the SSE
 * event name so clients can switch on either.
 */
export function encodeSSE(event: StudioEvent): string {
  const data = JSON.stringify(event);
  return `event: ${event.type}\ndata: ${data}\n\n`;
}

/** TextEncoder-encoded frame, ready to enqueue on a ReadableStream controller. */
export function encodeSSEBytes(event: StudioEvent, encoder: TextEncoder): Uint8Array {
  return encoder.encode(encodeSSE(event));
}
