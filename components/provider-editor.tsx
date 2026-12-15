import { useEffect, useId, useRef, useState } from "react";
import {
  LuCloud,
  LuEye,
  LuEyeOff,
  LuList,
  LuPenLine,
  LuPlugZap,
  LuRefreshCw,
  LuServer,
  LuStar,
  LuTrash2,
} from "react-icons/lu";
import type { ProviderDraft } from "@/lib/providers/settings";

export const field =
  "min-h-11 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2 text-base font-normal text-stone-800 outline-offset-2 focus-visible:outline-2 focus-visible:outline-amber-700 disabled:bg-stone-50 sm:text-sm";
export const secondary =
  "inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-stone-700 shadow-sm hover:border-stone-300 hover:bg-stone-50 focus-visible:outline-amber-700 disabled:cursor-not-allowed disabled:opacity-50";
export type ModelLists = Record<string, string[]>;

const presets = [
  ["Ollama", "http://localhost:11434"],
  ["LM Studio", "http://localhost:1234/v1"],
  ["OpenAI", "https://api.openai.com/v1"],
  ["DeepSeek", "https://api.deepseek.com"],
  ["OpenRouter", "https://openrouter.ai/api/v1"],
  ["Gemini", "https://generativelanguage.googleapis.com/v1beta/openai"],
  ["Claude", "https://api.anthropic.com/v1"],
  ["自定义服务", ""],
] as const;

export function AddProvider({
  providers,
  onAdd,
}: {
  providers: ProviderDraft[];
  onAdd: (provider: ProviderDraft) => void;
}) {
  function add(name: string, baseUrl: string) {
    let unique = name;
    let i = 2;
    while (providers.some((p) => p.name === unique)) unique = `${name} ${i++}`;
    onAdd({
      id: crypto.randomUUID(),
      name: unique,
      baseUrl,
      model: "",
      kind: name === "Ollama" ? "ollama" : "openai",
    });
  }
  return (
    <>
      <h2 className="text-base font-semibold">选择模型服务</h2>
      <p className="mt-1 mb-4 text-xs leading-relaxed text-stone-500">
        Ollama 使用原生接口，其他服务使用 OpenAI 兼容的 Chat Completions 接口。
      </p>
      <div className="grid grid-cols-2 gap-3">
        {presets.map(([name, url]) => {
          const local = url.startsWith("http://localhost");
          const Icon = local ? LuServer : LuCloud;
          return (
            <button
              key={name}
              type="button"
              onClick={() => add(name, url)}
              className="flex cursor-pointer flex-wrap items-center gap-3 rounded-xl border border-stone-200 p-3 text-left transition-colors hover:border-amber-400 hover:bg-amber-50"
            >
              <Icon aria-hidden size={19} className={local ? "text-emerald-700" : "text-sky-700"} />
              <span>
                <span className="block font-semibold">{name}</span>
                <span className="text-xs text-stone-500">
                  {local ? "本机运行" : url ? "云端 API" : "OpenAI 兼容"}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

type ModelProps = {
  name: string;
  label: string;
  models: string[];
  value: string;
  fallback?: string;
  onChange: (v: string) => void;
};

export function ModelField({ name, label, models, value, fallback, onChange }: ModelProps) {
  const [manual, setManual] = useState(false);
  const useList = models.length > 0 && !manual;
  const hint = fallback ? `默认 · ${fallback}` : "输入模型 ID";
  const props = {
    name,
    value,
    className: field,
    "aria-label": label,
    required: fallback === undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange(e.target.value),
  };
  return (
    <div className="flex min-w-0 gap-1.5">
      {useList ? (
        <select {...props}>
          <option value="">{fallback ? hint : "选择模型"}</option>
          {value && !models.includes(value) && <option value={value}>{value}（手动）</option>}
          {models.map((id) => (
            <option value={id} key={id}>
              {id}
            </option>
          ))}
        </select>
      ) : (
        <input
          {...props}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="off"
          placeholder={hint}
          maxLength={256}
        />
      )}
      {models.length > 0 && (
        <button
          type="button"
          className={secondary}
          onClick={() => setManual(!manual)}
          title={useList ? "手动输入模型 ID" : "从列表选择"}
          aria-label={`${label} · ${useList ? "手动输入模型 ID" : "从列表选择"}`}
        >
          {useList ? <LuPenLine aria-hidden /> : <LuList aria-hidden />}
        </button>
      )}
    </div>
  );
}

type EditorProps = {
  provider: ProviderDraft;
  models: string[];
  isDefault: boolean;
  assigned: number;
  onDefault: () => void;
  onChange: (p: ProviderDraft) => void;
  onRemove: () => void;
  onModels: (models: string[]) => void;
};

export function ProviderEditor({
  provider: p,
  onChange,
  models,
  onModels,
  onRemove,
  isDefault,
  assigned,
  onDefault,
}: EditorProps) {
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState<"test" | "list" | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>();
  const request = useRef<AbortController | null>(null);
  const keyId = useId();
  const local = p.kind === "ollama";
  const keyOptional = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(p.baseUrl);
  const savedKey = p.hasKey && p.apiKey === undefined;

  useEffect(() => () => request.current?.abort(), []);

  function update(patch: Partial<ProviderDraft>) {
    request.current?.abort();
    setPending(null);
    setNotice(undefined);
    onChange({ ...p, ...patch });
  }

  async function check(action: "test" | "list") {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setPending(action);
    setNotice(undefined);
    try {
      const res = await fetch(`/api/settings/models${action === "test" ? "?test" : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p),
        signal: controller.signal,
      });
      const result = await res.json();
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setNotice({ ok: false, text: result.error || "无法访问模型服务。" });
      } else if (action === "test") {
        setNotice({ ok: true, text: "测试通过，模型成功返回了指定的 JSON。" });
      } else {
        onModels(result.models);
        setNotice({
          ok: true,
          text: result.models.length
            ? `已读取 ${result.models.length} 个模型，请选择支持对话的模型。`
            : local
              ? "暂无模型，请先使用 Ollama 安装模型。"
              : "列表为空，可手动输入模型 ID。",
        });
      }
    } catch {
      if (!controller.signal.aborted) setNotice({ ok: false, text: "连接中断，请重试。" });
    } finally {
      if (!controller.signal.aborted) setPending(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{local ? "Ollama 原生接口" : "OpenAI 兼容接口"}</h2>
          <p className="mt-1 text-xs text-stone-500">
            {assigned ? `${assigned} 位成员使用此服务` : "暂未使用，可设为团队默认或分配给成员。"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isDefault}
            onClick={onDefault}
            className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-stone-600 hover:bg-amber-50 disabled:cursor-default disabled:text-amber-800"
          >
            <LuStar aria-hidden className={isDefault ? "fill-amber-400" : ""} />
            {isDefault ? "团队默认" : "设为团队默认"}
          </button>
          <button
            type="button"
            title="移除服务"
            aria-label="移除服务"
            onClick={onRemove}
            className="grid size-9 cursor-pointer place-items-center rounded-lg text-stone-500 hover:bg-red-50 hover:text-red-700"
          >
            <LuTrash2 aria-hidden size={16} />
          </button>
        </div>
      </div>
      <label className="block space-y-1.5 font-medium">
        <span className="block">服务名称</span>
        <input
          className={field}
          name="provider-name"
          required
          maxLength={48}
          value={p.name}
          onChange={(e) => update({ name: e.target.value })}
        />
      </label>
      <label className="block space-y-1.5 font-medium">
        <span className="block">
          接口地址 <span className="font-normal text-stone-500">Base URL</span>
        </span>
        <input
          className={field}
          type="url"
          required
          name="base-url"
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          maxLength={1024}
          value={p.baseUrl}
          placeholder="https://example.com/v1"
          onChange={(e) => update({ baseUrl: e.target.value, apiKey: "", hasKey: false })}
        />
      </label>
      {!local && (
        <div className="space-y-1.5">
          <label htmlFor={keyId} className="font-medium">
            API Key
            <span className="ml-2 text-xs font-normal text-stone-500">
              {savedKey ? "已保存，留空沿用" : keyOptional ? "本机服务可留空" : "必填"}
            </span>
          </label>
          <div className="relative">
            <input
              id={keyId}
              type={visible ? "text" : "password"}
              className={`${field} pr-12`}
              name="provider-key"
              value={p.apiKey ?? ""}
              placeholder={savedKey ? "••••••••••••" : "粘贴 API Key"}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required={!savedKey && !keyOptional}
              maxLength={4096}
              onChange={(e) => update({ apiKey: e.target.value || (p.hasKey ? undefined : "") })}
            />
            <button
              type="button"
              onClick={() => setVisible(!visible)}
              aria-label="显示新输入的 API Key"
              aria-pressed={visible}
              className="absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center text-stone-500 hover:text-stone-900"
            >
              {visible ? <LuEyeOff aria-hidden /> : <LuEye aria-hidden />}
            </button>
          </div>
          <p className="text-xs leading-relaxed text-stone-500">
            密钥以明文保存在本机 data/providers.json，已排除 Git 跟踪。更换地址需重新输入。
            {savedKey && keyOptional && (
              <button
                type="button"
                className="ml-1 cursor-pointer text-red-700 underline"
                onClick={() => update({ apiKey: "", hasKey: false })}
              >
                清除密钥
              </button>
            )}
          </p>
        </div>
      )}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-medium">默认模型</span>
          <button
            type="button"
            disabled={!!pending}
            onClick={() => check("list")}
            className="flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-60"
          >
            <LuRefreshCw aria-hidden className={pending === "list" ? "motion-safe:animate-spin" : ""} />
            {pending === "list" ? "正在读取…" : "读取模型列表"}
          </button>
        </div>
        <ModelField
          name="provider-model"
          label="默认模型"
          models={models}
          value={p.model}
          onChange={(model) => update({ model })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={secondary} disabled={!!pending} onClick={() => check("test")}>
          <LuPlugZap aria-hidden />
          {pending === "test" ? "测试中…" : "测试模型"}
        </button>
        <span className="flex-1 text-xs leading-relaxed text-stone-500">
          测试会请求生成简短 JSON，云端服务可能计费。
        </span>
      </div>
      <p
        role="status"
        className={`text-xs leading-relaxed empty:hidden ${notice?.ok ? "text-emerald-700" : "text-red-700"}`}
      >
        {notice?.text}
      </p>
    </div>
  );
}
