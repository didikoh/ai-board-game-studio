import type { Provider } from "@/lib/providers/settings";
import type { CallUsage } from "./types";

export type Meter = Pick<CallUsage, "input" | "output" | "total" | "cost" | "pricing">;
export type Attempt = Meter & Pick<CallUsage, "durationMs" | "repair" | "failed">;

function nonnegative(n: unknown) {
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
}

function tokens(n: unknown) {
  return Number.isSafeInteger(n) ? nonnegative(n) : null;
}

type ProviderReply = {
  usage?: Record<string, unknown>;
  currency?: unknown;
  prompt_eval_count?: unknown;
  eval_count?: unknown;
  model?: unknown;
  remote_host?: unknown;
  remote_model?: unknown;
};

function isLocalOllama(provider: Provider, data?: ProviderReply | null) {
  // Ollama may forward a cloud model through the loopback API.
  const cloud = /(?:^|[:/-])cloud(?::latest)?$/i;
  return (
    provider.kind === "ollama" &&
    !cloud.test(provider.model) &&
    !(typeof data?.model === "string" && cloud.test(data.model)) &&
    !data?.remote_host &&
    !data?.remote_model &&
    ["localhost", "127.0.0.1", "[::1]"].includes(new URL(provider.baseUrl).hostname)
  );
}

export function readMeter(provider: Provider, raw?: unknown): Meter {
  const data = raw as ProviderReply | null | undefined;
  const native = provider.kind === "ollama";
  const usage = data?.usage;
  const input = tokens(native ? data?.prompt_eval_count : usage?.prompt_tokens);
  const output = tokens(native ? data?.eval_count : usage?.completion_tokens);
  const total =
    tokens(usage?.total_tokens) ?? (input != null && output != null ? tokens(input + output) : null);
  const counts = { input, output, total };
  const cost = nonnegative(usage?.cost);
  const currency = usage?.currency ?? data?.currency;
  if (
    cost != null &&
    (currency == null || (typeof currency === "string" && currency.toUpperCase() === "USD"))
  ) {
    return { ...counts, cost, pricing: "reported" };
  }
  const rate = provider.rates?.find((r) => r.model === provider.model);
  if (rate && input != null && output != null) {
    return { ...counts, cost: (input * rate.input + output * rate.output) / 1e6, pricing: "estimated" };
  }
  if (!rate && cost == null && isLocalOllama(provider, data)) {
    return { ...counts, cost: 0, pricing: "local" };
  }
  return { ...counts, cost: null, pricing: "unknown" };
}

export function summarizeUsage(calls: Attempt[]) {
  function sum(key: "input" | "output" | "total" | "cost") {
    const known = calls.filter((c) => c[key] != null);
    return {
      value: known.length ? known.reduce((n, c) => n + c[key]!, 0) : null,
      partial: known.length < calls.length,
    };
  }
  return {
    input: sum("input"),
    output: sum("output"),
    total: sum("total"),
    cost: sum("cost"),
    estimated: calls.some((c) => c.pricing === "estimated"),
    durationMs: calls.reduce((n, c) => n + c.durationMs, 0),
    repairs: calls.filter((c) => c.repair).length,
    failures: calls.filter((c) => c.failed).length,
  };
}

export function groupedUsage(calls: CallUsage[]) {
  const byAgent = new Map<string, CallUsage[]>();
  for (const call of calls) {
    const group = byAgent.get(call.agentId) ?? [];
    group.push(call);
    byAgent.set(call.agentId, group);
  }
  return [...byAgent.values()];
}
