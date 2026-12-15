import { getOllamaConfig } from "./types";
import { listModels } from "@/lib/providers/client";
import { ProviderError } from "@/lib/providers/settings";

export type OllamaHealth = {
  online: boolean;
  /** The model this studio is configured to use. */
  model: string;
  /** Whether the configured model is present locally. */
  modelAvailable: boolean;
  /** Names of all locally installed models. */
  models: string[];
  /** Human-friendly, non-technical status message (Simplified Chinese). */
  message: string;
};

/** Legacy endpoint for the initial environment-configured Ollama instance. */
export async function checkOllamaHealth(): Promise<OllamaHealth> {
  const { baseUrl, model } = getOllamaConfig();
  let models: string[];
  try {
    models = await listModels({ id: "ollama", name: "Ollama", kind: "ollama", baseUrl, model });
  } catch (error) {
    return offline(model, error instanceof ProviderError ? error.message : "Ollama 连接失败。");
  }
  const modelAvailable = models.includes(model);
  const near = models.find((name) => name.split(":")[0] === model.split(":")[0]);

  let message: string;
  if (modelAvailable) {
    message = `Ollama 在线，模型 ${model} 可用。`;
  } else if (near) {
    message = `Ollama 在线，但未找到 ${model}。检测到同系列模型 ${near}，可在模型设置中切换。`;
  } else {
    message = `Ollama 在线，但未安装 ${model}。请运行：ollama pull ${model}`;
  }

  return { online: true, model, modelAvailable, models, message };
}

function offline(model: string, message: string): OllamaHealth {
  return { online: false, model, modelAvailable: false, models: [], message };
}
