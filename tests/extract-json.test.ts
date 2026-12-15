import { describe, expect, it } from "vitest";
import { extractJson } from "@/lib/providers/generate-structured";

describe("extractJson", () => {
  it("parses plain JSON", () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
  });

  it("handles surrounding whitespace", () => {
    expect(extractJson('  \n {"a":"b"}  \n')).toEqual({ a: "b" });
  });

  it("strips ```json code fences", () => {
    expect(extractJson('```json\n{"a":1,"b":[1,2]}\n```')).toEqual({ a: 1, b: [1, 2] });
  });

  it("strips bare ``` fences", () => {
    expect(extractJson('```\n{"ok":true}\n```')).toEqual({ ok: true });
  });

  it("recovers an object embedded in prose", () => {
    expect(extractJson('这是结果：{"a":1} 完成。')).toEqual({ a: 1 });
  });

  it("throws when there is no JSON object", () => {
    expect(() => extractJson("完全没有 JSON")).toThrow();
  });
});
