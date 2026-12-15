import { requestJson, type ChatOptions } from "@/lib/providers/client";
import { ProviderError, type Provider } from "@/lib/providers/settings";
import type { OllamaChatRequest, OllamaChatResponse } from "./types";

export async function ollamaChat(provider: Provider, opts: ChatOptions): Promise<OllamaChatResponse> {
  const body: OllamaChatRequest = {
    model: provider.model,
    messages: opts.messages,
    stream: false,
    think: false,
    format: opts.format,
    options: { temperature: opts.temperature, num_ctx: 8192 },
  };
  const json = (await requestJson(provider, "/api/chat", body, opts.signal)) as OllamaChatResponse;
  opts.onResponse?.(json);
  if (typeof json?.message?.content !== "string") {
    throw new ProviderError("Ollama 未返回可用的对话内容。");
  }
  return json;
}
