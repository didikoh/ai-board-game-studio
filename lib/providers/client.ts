import { z } from "zod";
import { getOllamaConfig, type OllamaMessage } from "@/lib/ollama/types";
import { ProviderError, type Provider } from "./settings";

export type ChatOptions = {
  onResponse?: (raw: unknown) => void;
  useTemperature?: boolean;
  messages: OllamaMessage[];
  format: Record<string, unknown>;
  temperature: number;
  signal?: AbortSignal;
};

export async function requestJson(
  provider: Provider,
  path: string,
  body?: object,
  signal?: AbortSignal,
): Promise<unknown> {
  const timeout = AbortSignal.timeout(body ? getOllamaConfig().timeoutMs : 8000);
  const headers = new Headers({ Accept: "application/json" });
  if (body) headers.set("Content-Type", "application/json");
  if (provider.kind === "openai" && provider.apiKey) {
    headers.set("Authorization", `Bearer ${provider.apiKey}`);
  }
  try {
    const response = await fetch(provider.baseUrl + path, {
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      redirect: "error",
      headers,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) {
      await response.body?.cancel();
      const hints: Record<number, string> = {
        400: "请求参数不受支持，请检查模型和接口类型。",
        401: "API Key 无效或已过期。",
        402: "账户余额不足。",
        403: "没有访问权限，请检查密钥和模型权限。",
        404: body
          ? "未找到模型或对话接口，请检查模型 ID 和服务地址。"
          : "未找到模型列表接口，可以手动输入模型 ID。",
        429: "已达到请求频率或额度限制，请稍后重试。",
      };
      throw new ProviderError(
        `HTTP ${response.status} · ${hints[response.status] || "模型服务暂时不可用。"}`,
      );
    }
    return await response.json();
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof ProviderError) throw error;
    if (timeout.aborted) throw new ProviderError("请求超时，请稍后重试或切换模型。");
    if (error instanceof SyntaxError) throw new ProviderError("接口未返回 JSON，请检查服务地址。");
    throw new ProviderError("连接失败，请检查服务地址和网络，确认服务已启动。");
  }
}

const ollamaList = z.object({ models: z.array(z.object({ name: z.string() })) });
const compatibleList = z.object({ data: z.array(z.object({ id: z.string() })) });

export async function listModels(provider: Provider, signal?: AbortSignal) {
  const ollama = provider.kind === "ollama";
  const data = await requestJson(provider, ollama ? "/api/tags" : "/models", undefined, signal);
  const names = ollama
    ? ollamaList.safeParse(data).data?.models.map((m) => m.name)
    : compatibleList.safeParse(data).data?.data.map((m) => m.id);
  if (!names) throw new ProviderError("无法解析模型列表，请确认接口类型或手动输入模型 ID。");
  return [
    ...new Set(
      names.filter(
        (n) => n && n.length <= 256 && !/\s/.test(n) && !(provider.apiKey && n.includes(provider.apiKey)),
      ),
    ),
  ].sort();
}

const completion = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })),
});

export async function compatibleChat(provider: Provider, opts: ChatOptions) {
  // Use the common Chat Completions subset. Providers differ in which JSON
  // modes and temperature values they support, especially for reasoning models.
  const messages = opts.messages.map((m) =>
    m.role === "system"
      ? {
          ...m,
          content: `${m.content}\n\nReturn a JSON object matching this JSON Schema:\n${JSON.stringify(opts.format)}`,
        }
      : m,
  );
  const data = await requestJson(
    provider,
    "/chat/completions",
    {
      model: provider.model,
      messages,
      ...(opts.useTemperature ? { temperature: opts.temperature } : {}),
      stream: false,
    },
    opts.signal,
  );
  opts.onResponse?.(data);
  const first = completion.safeParse(data).data?.choices[0];
  if (!first) throw new ProviderError("未收到文本结果，请选择支持 Chat Completions 的对话模型。");
  return first;
}
