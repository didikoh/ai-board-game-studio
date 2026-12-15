import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { OllamaChatResponse } from "@/lib/ollama/types";

// Mock the low-level client so no real Ollama call happens.
vi.mock("@/lib/ollama/client", () => ({ ollamaChat: vi.fn() }));

import { ollamaChat } from "@/lib/ollama/client";
import { generateStructured } from "@/lib/providers/generate-structured";

const mockChat = vi.mocked(ollamaChat);
const schema = z.object({ a: z.string() });

function chatResponse(content: string): OllamaChatResponse {
  return { model: "test", message: { role: "assistant", content }, done: true };
}

const base = {
  provider: {
    id: "ollama",
    name: "Ollama",
    kind: "ollama",
    baseUrl: "http://localhost:11434",
    model: "test",
  },
  system: "s",
  user: "u",
  schema,
  temperature: 0.2,
} as const;

beforeEach(() => {
  mockChat.mockReset();
});

describe("generateStructured — repair-at-most-once contract", () => {
  it("returns immediately on a valid first response (single call)", async () => {
    mockChat.mockResolvedValueOnce(chatResponse('{"a":"ok"}'));
    const result = await generateStructured({ ...base });
    expect(result).toEqual({ a: "ok" });
    expect(mockChat).toHaveBeenCalledTimes(1);
  });

  it("runs exactly one repair when the first output is not JSON", async () => {
    mockChat
      .mockResolvedValueOnce(chatResponse("这不是 JSON"))
      .mockResolvedValueOnce(chatResponse('{"a":"fixed"}'));
    const result = await generateStructured({ ...base });
    expect(result).toEqual({ a: "fixed" });
    expect(mockChat).toHaveBeenCalledTimes(2);
  });

  it("repairs when JSON is valid but fails the schema", async () => {
    mockChat
      .mockResolvedValueOnce(chatResponse('{"a":123}')) // wrong type
      .mockResolvedValueOnce(chatResponse('{"a":"ok"}'));
    const result = await generateStructured({ ...base });
    expect(result).toEqual({ a: "ok" });
    expect(mockChat).toHaveBeenCalledTimes(2);
  });

  it("throws after a failed repair and never calls the model more than twice", async () => {
    mockChat.mockResolvedValue(chatResponse("依旧不是 JSON"));
    await expect(generateStructured({ ...base })).rejects.toThrow();
    expect(mockChat).toHaveBeenCalledTimes(2);
  });
});
