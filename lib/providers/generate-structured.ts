import { z } from "zod";
import { ollamaChat } from "@/lib/ollama/client";
import { compatibleChat } from "./client";
import { ProviderError, type Provider } from "./settings";
import { readMeter, type Attempt } from "@/lib/studio/usage";

export type GenerateStructuredOptions<T> = {
  onUsage?: (attempt: Attempt) => void;
  useTemperature?: boolean;
  provider: Provider;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  temperature: number;
  signal?: AbortSignal;
};

const JSON_ONLY_REMINDER = [
  "Return only valid JSON.",
  "Do not wrap the result in Markdown code fences.",
  "Do not include explanations outside the JSON.",
].join("\n");

/**
 * Generate a schema-constrained JSON object from the selected model.
 *
 * Flow (never more than one repair — no infinite retries):
 *   1. Pass the schema to the provider.
 *   2. Extract + parse JSON, then validate with Zod.
 *   3. On failure, run ONE repair pass that shows the model its bad output and
 *      the validation errors, asking it to fix *format only*.
 *   4. If the repair still fails, throw — the caller aborts the run.
 */
export async function generateStructured<T>(opts: GenerateStructuredOptions<T>): Promise<T> {
  const { provider, system, user, schema, temperature, signal } = opts;
  const jsonSchema = toOutputSchema(schema);

  const chat = provider.kind === "ollama" ? ollamaChat : compatibleChat;
  let prompt = user;
  for (const repair of [false, true]) {
    signal?.throwIfAborted();
    const start = performance.now();
    let meter = readMeter(provider);
    let failed = true;
    try {
      const response = await chat(provider, {
        messages: [
          { role: "system", content: `${system}\n\n${JSON_ONLY_REMINDER}` },
          { role: "user", content: prompt },
        ],
        format: jsonSchema,
        temperature: repair ? Math.min(temperature, 0.2) : temperature,
        useTemperature: opts.useTemperature,
        signal,
        onResponse: (raw) => {
          meter = readMeter(provider, raw);
        },
      });
      const attempt = tryParseAndValidate(response.message.content, schema);
      if (attempt.ok) {
        failed = false;
        return attempt.data;
      }
      prompt = buildRepairPrompt(user, response.message.content, attempt.error);
    } finally {
      opts.onUsage?.({
        ...meter,
        repair,
        failed,
        durationMs: Math.max(1, Math.round(performance.now() - start)),
      });
    }
  }

  throw new ProviderError("模型两次输出均未通过格式校验，请更换模型后重试。");
}

type ParseResult<T> = { ok: true; data: T } | { ok: false; error: string };

function tryParseAndValidate<T>(raw: string, schema: z.ZodType<T>): ParseResult<T> {
  let json: unknown;
  try {
    json = extractJson(raw);
  } catch (err) {
    return { ok: false, error: `无法从模型输出中提取 JSON：${errText(err)}` };
  }
  const result = schema.safeParse(json);
  if (result.success) return { ok: true, data: result.data };
  return {
    ok: false,
    error: result.error.issues
      .slice(0, 8)
      .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("; "),
  };
}

/**
 * Extract a JSON object from raw model text. Even with `format` constraints a
 * small model occasionally adds fences or stray prose; this recovers the object
 * by stripping fences and slicing to the outermost braces.
 */
export function extractJson(raw: string): unknown {
  const trimmed = raw.trim();
  const withoutFences = stripCodeFences(trimmed);
  try {
    return JSON.parse(withoutFences);
  } catch {
    // Fall back to the outermost {...} span.
  }
  const start = withoutFences.indexOf("{");
  const end = withoutFences.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("no JSON object found");
  }
  return JSON.parse(withoutFences.slice(start, end + 1));
}

function stripCodeFences(text: string): string {
  if (!text.startsWith("```")) return text;
  return text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function buildRepairPrompt(originalUser: string, badOutput: string, errors: string): string {
  return [
    "你上一次的输出无法通过结构校验。",
    "请只修复 JSON 的格式与字段，使其符合要求的结构，不要重新设计内容。",
    "",
    "原始任务：",
    originalUser,
    "",
    "你上一次的输出：",
    badOutput.slice(0, 4000),
    "",
    "校验错误：",
    errors,
    "",
    "现在只返回修正后的合法 JSON。",
  ].join("\n");
}

/** Shared schema for Ollama's format and compatible API prompts. */
function toOutputSchema(schema: z.ZodType): Record<string, unknown> {
  const jsonSchema = z.toJSONSchema(schema, {
    // Ollama's grammar can't act on unrepresentable pieces; drop them rather
    // than throw so generation still works.
    unrepresentable: "any",
  }) as Record<string, unknown>;
  // `$schema` is noise to Ollama; remove it.
  delete jsonSchema["$schema"];
  return jsonSchema;
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
