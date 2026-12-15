/** Types and config for talking to a local Ollama server (server-side only). */

export type OllamaRole = "system" | "user" | "assistant";

export type OllamaMessage = {
  role: OllamaRole;
  content: string;
};

export type OllamaChatRequest = {
  model: string;
  messages: OllamaMessage[];
  stream: false;
  /** gemma4 advertises a "thinking" capability — force it off so no CoT leaks. */
  think?: boolean;
  /** "json" for free-form JSON, or a JSON Schema object for constrained output. */
  format?: "json" | Record<string, unknown>;
  options?: {
    temperature?: number;
    num_ctx?: number;
    num_predict?: number;
    top_p?: number;
    [key: string]: unknown;
  };
};

export type OllamaChatResponse = {
  model: string;
  created_at?: string;
  message: {
    role: string;
    content: string;
    thinking?: string;
  };
  done: boolean;
  done_reason?: string;
  total_duration?: number;
  eval_count?: number;
  prompt_eval_count?: number;
};

export type OllamaConfig = {
  baseUrl: string;
  model: string;
  timeoutMs: number;
};

const DEFAULT_BASE_URL = "http://localhost:11434";
const DEFAULT_MODEL = "gemma4:e4b";
const DEFAULT_TIMEOUT_MS = 180_000;

/** Reads Ollama configuration from the environment with spec defaults. */
export function getOllamaConfig(): OllamaConfig {
  const baseUrl = (process.env.OLLAMA_BASE_URL || DEFAULT_BASE_URL).replace(
    /\/+$/,
    "",
  );
  const model = process.env.OLLAMA_MODEL || DEFAULT_MODEL;
  const parsedTimeout = Number(process.env.OLLAMA_REQUEST_TIMEOUT_MS);
  const timeoutMs =
    Number.isSafeInteger(parsedTimeout) && parsedTimeout > 0 && parsedTimeout <= 2_147_483_647
      ? parsedTimeout
      : DEFAULT_TIMEOUT_MS;
  return { baseUrl, model, timeoutMs };
}
