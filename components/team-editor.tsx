import { useState, useEffect, useRef, useId } from "react";
import { LuPlus, LuRotateCcw, LuTrash2, LuFlaskConical, LuArrowUp, LuArrowDown } from "react-icons/lu";
import { AGENT_IDS, type AgentId, type MemberId, type MemberProfile } from "@/lib/studio/types";
import { AGENT_VISUALS } from "@/lib/studio/agent-visuals";
import type { Advisor, SettingsDraft } from "@/lib/providers/settings";
import { field, secondary, type ModelLists } from "./provider-editor";
import { UsageLine } from "./usage-panel";
import type { Attempt } from "@/lib/studio/usage";

type Props = { settings: SettingsDraft; update: (next: SettingsDraft) => void };

export function members(settings: SettingsDraft) {
  const core = AGENT_IDS.map((id) => {
    const visual = AGENT_VISUALS[id];
    const profile = settings.profiles?.[id];
    return {
      id,
      enabled: true,
      displayName: profile?.name ?? visual.displayName,
      emoji: profile?.emoji ?? visual.emoji,
      english: visual.english,
      avatarBg: visual.avatarBg,
    };
  });
  return [
    ...core,
    ...(settings.advisors ?? []).map((a) => ({
      id: a.id,
      displayName: a.name,
      emoji: a.emoji,
      enabled: a.enabled,
      avatarBg: "bg-teal-100",
      english: !a.enabled ? "已停用" : a.stage === "concept" ? "初稿顾问" : "修订顾问",
    })),
  ];
}

type Defaults = Record<AgentId, MemberProfile>;
type TestResult = { output?: unknown; usage?: Attempt[]; error?: string; modelLabel?: string };
const label = "block space-y-1.5 text-sm font-medium text-stone-700";
const tip = "text-xs leading-relaxed text-stone-500";

export function MemberEditor({ settings, update }: Props) {
  const [defaults, setDefaults] = useState<Defaults>();
  const [error, setError] = useState("");
  const [id, select] = useState<MemberId>("creative-director");
  const [input, setInput] = useState(
    "请为 2～4 人的猫咪抢纸箱卡牌游戏提供本职位的设计成果。时长 15 分钟，适合家庭试玩。",
  );
  const [result, setResult] = useState<TestResult>();
  const [testing, setTesting] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/settings/agents", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        setDefaults(await res.json());
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("无法读取内置成员，请重新打开设置。");
      });
    return () => {
      controller.abort();
      abort.current?.abort();
    };
  }, []);
  if (!defaults)
    return (
      <p className="p-6" role="status">
        {error || "读取成员资料…"}
      </p>
    );
  const advisors = settings.advisors ?? [];
  const advisor = advisors.find((a) => a.id === id);
  const peers = advisors.filter((a) => a.stage === advisor?.stage && a.enabled);
  const position = peers.findIndex((a) => a.id === id);
  function move(offset: number) {
    const neighbor = peers[position + offset];
    if (!advisor || !neighbor) return;
    update({
      ...settings,
      advisors: advisors.map((a) => (a === advisor ? neighbor : a === neighbor ? advisor : a)),
    });
  }
  const builtin = id as AgentId;
  const profile = advisor ?? settings.profiles?.[builtin] ?? defaults[builtin];
  const assignment = settings.agents[id];
  const provider = settings.providers.find(
    (p) => p.id === (assignment?.providerId ?? settings.defaultProviderId),
  )!;
  function choose(id: MemberId) {
    abort.current?.abort();
    setTesting(false);
    setResult(undefined);
    select(id);
  }
  function change(patch: Partial<Advisor>) {
    choose(id);
    if (advisor)
      update({ ...settings, advisors: advisors.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
    else update({ ...settings, profiles: { ...settings.profiles, [id]: { ...profile, ...patch } } });
  }
  function add() {
    const nextId = `advisor-${crypto.randomUUID()}` as const;
    const names = new Set(members(settings).map((m) => m.displayName));
    let number = 1;
    while (names.has("桌游顾问 " + number)) number++;
    const next: Advisor = {
      id: nextId,
      enabled: true,
      stage: "revision",
      name: "桌游顾问 " + number,
      emoji: "🧩",
      temperature: 0.35,
      prompt:
        "你是桌游新手体验顾问。检查首次设置、规则理解与首回合的学习成本，列出三个新手容易卡住的地方，并为主设计师提供可直接采用的改法。",
    };
    update({ ...settings, advisors: [...advisors, next] });
    choose(nextId);
  }
  function remove() {
    if (!window.confirm("移除该顾问及其模型分配？已保存的项目不会改变。")) return;
    const agents = { ...settings.agents };
    delete agents[id];
    update({ ...settings, agents, advisors: advisors.filter((a) => a.id !== id) });
    choose("creative-director");
  }
  async function test() {
    const controller = new AbortController();
    abort.current = controller;
    setTesting(true);
    setResult(undefined);
    try {
      const res = await fetch("/api/settings/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings, id, input }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!controller.signal.aborted) setResult(data);
    } catch {
      if (!controller.signal.aborted) setResult({ error: "测试未完成，请检查连接。" });
    } finally {
      if (!controller.signal.aborted) setTesting(false);
    }
  }

  return (
    <div className="grid min-h-[26rem] grid-cols-1 sm:grid-cols-[12.5rem_minmax(0,1fr)]">
      <div className="flex gap-1 overflow-x-auto border-stone-200 bg-stone-50 p-3 max-sm:border-b sm:flex-col sm:border-r">
        <button
          type="button"
          className={secondary + " mb-1 shrink-0 border-dashed"}
          onClick={add}
          disabled={advisors.length >= 24}
        >
          <LuPlus aria-hidden />
          添加桌游顾问
        </button>
        {members(settings).map((m) => (
          <button
            type="button"
            key={m.id}
            aria-pressed={id === m.id}
            className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border p-2 text-left max-sm:w-36 ${id === m.id ? "bg-amber-50 border-amber-300" : "border-transparent hover:bg-stone-100"}`}
            onClick={() => choose(m.id)}
          >
            <span
              aria-hidden
              className={`grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg ${m.avatarBg}`}
            >
              {m.emoji}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-medium">{m.displayName || "未命名"}</span>
              <span className="block truncate text-xs text-stone-500">{m.english}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="min-w-0 space-y-4 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">
            {advisor ? "专项顾问" : AGENT_VISUALS[builtin].displayName + " · 核心职位"}
          </h2>
          {advisor ? (
            <button className={secondary} type="button" onClick={remove}>
              <LuTrash2 aria-hidden />
              移除顾问
            </button>
          ) : (
            <button
              className={secondary}
              type="button"
              onClick={() => {
                const profiles = { ...settings.profiles };
                delete profiles[builtin];
                update({ ...settings, profiles });
                choose(id);
              }}
            >
              <LuRotateCcw aria-hidden />
              恢复默认
            </button>
          )}
        </div>
        <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3">
          <label className={label}>
            <span>头像</span>
            <input
              name="emoji"
              className={field}
              value={profile.emoji}
              required
              maxLength={16}
              onChange={(e) => change({ emoji: e.target.value })}
            />
          </label>
          <label className={label}>
            <span>成员名称</span>
            <input
              name="role-name"
              className={field}
              value={profile.name}
              required
              maxLength={32}
              onChange={(e) => change({ name: e.target.value })}
            />
          </label>
        </div>
        {advisor && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-amber-600"
                checked={advisor.enabled}
                onChange={(e) => change({ enabled: e.target.checked })}
              />
              参与设计
            </label>
            <select
              className={field + " max-w-72"}
              aria-label="顾问发言阶段"
              value={advisor.stage}
              onChange={(e) => change({ stage: e.target.value as Advisor["stage"] })}
            >
              <option value="concept">创意方向确定后 · 参与初稿</option>
              <option value="revision">模拟试玩后 · 参与修订</option>
            </select>
          </div>
        )}
        {position >= 0 && peers.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto text-xs text-stone-600">
              本阶段第 {position + 1} / {peers.length} 位顾问
            </span>
            <button type="button" className={secondary} disabled={position === 0} onClick={() => move(-1)}>
              <LuArrowUp aria-hidden />
              提前
            </button>
            <button
              type="button"
              className={secondary}
              disabled={position === peers.length - 1}
              onClick={() => move(1)}
            >
              <LuArrowDown aria-hidden />
              推后
            </button>
          </div>
        )}
        <label className={label}>
          <span>角色提示词 · System Prompt</span>
          <textarea
            required
            name="role-prompt"
            rows={8}
            maxLength={16000}
            className={field + " resize-y leading-relaxed"}
            value={profile.prompt}
            onChange={(e) => change({ prompt: e.target.value })}
          />
        </label>
        <p className={tip}>
          {advisor
            ? "顾问以公开发言给出建议，主设计师会收到这些建议。"
            : "编辑角色职责与偏好，工作室自动保留该职位的结构化输出要求。"}{" "}
          通用发言规范由系统附加。
        </p>
        <label className="flex items-center gap-3 text-sm">
          创造性{" "}
          <input
            className="min-w-0 flex-1 accent-amber-600"
            type="range"
            min="0"
            max="2"
            step="0.05"
            value={profile.temperature}
            onChange={(e) => change({ temperature: Number(e.target.value) })}
          />
          <span className="tabular-nums">{profile.temperature.toFixed(2)}</span>
        </label>
        {provider.kind === "openai" && (
          <label className="flex items-center gap-2 text-xs text-stone-600">
            <input
              type="checkbox"
              checked={!!profile.useTemperature}
              className="size-4 accent-amber-600"
              onChange={(e) => change({ useTemperature: e.target.checked })}
            />
            向兼容接口发送 temperature（部分模型不支持）
          </label>
        )}
        <div className="rounded-xl bg-stone-50 p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 break-all font-semibold">
              {provider.name} · {assignment?.model || provider.model}
            </p>
            <span className={tip}>在「Agent 分配」中切换</span>
          </div>
          <textarea
            className={field}
            name="test-brief"
            aria-label="测试任务"
            rows={3}
            maxLength={8000}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              choose(id);
            }}
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              className={secondary}
              disabled={advisor?.enabled === false}
              onClick={testing ? () => choose(id) : test}
            >
              <LuFlaskConical aria-hidden />
              {testing ? "停止测试" : "测试成员"}
            </button>
            <span className={tip}>按当前草稿单独生成，可能计费，不计入项目。</span>
          </div>
          {result && (
            <div role="status" className="space-y-2">
              {result.error && <p className="text-red-700">{result.error}</p>}
              {!!result.usage?.length && <UsageLine calls={result.usage} />}
              {result.output != null && (
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-white p-3 text-xs">
                  {JSON.stringify(result.output, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function PriceEditor({ settings, update, models }: Props & { models: ModelLists }) {
  const [id, setId] = useState(settings.defaultProviderId);
  const provider = settings.providers.find((p) => p.id === id)!;
  const rates = provider.rates ?? [];
  const listId = useId();
  const candidates = new Set([
    provider.model,
    ...Object.values(settings.agents)
      .filter((a) => a?.providerId === id)
      .map((a) => a?.model),
    ...(models[id] ?? []),
  ]);
  function commit(next: typeof rates) {
    update({
      ...settings,
      providers: settings.providers.map((p) => (p.id === id ? { ...p, rates: next } : p)),
    });
  }
  return (
    <div className="min-h-[24rem] space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex min-w-0 items-center gap-3">
          <span className="shrink-0 font-semibold">计价服务</span>
          <select className={field + " max-w-56"} value={id} onChange={(e) => setId(e.target.value)}>
            {settings.providers.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className={secondary}
          type="button"
          onClick={() =>
            commit([
              ...rates,
              {
                model: [...candidates].find((m) => m && !rates.some((r) => r.model === m)) || "",
                input: 0,
                output: 0,
              },
            ])
          }
        >
          <LuPlus aria-hidden />
          添加模型单价
        </button>
      </div>
      <p className={tip}>
        每百万 Token 的美元价格，按模型 ID 精确匹配。优先使用接口返回的费用，其次按单价估算。未配置的本机
        Ollama 模型按 0 美元计算，其他未知费用显示为「—」。
      </p>
      <datalist id={listId}>
        {[...candidates].filter(Boolean).map((m) => (
          <option value={m} key={m} />
        ))}
      </datalist>
      {!rates.length && (
        <div className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500">
          尚未添加单价。可为同一服务的不同模型分别设置。
        </div>
      )}
      {rates.map((r, i) => (
        <div
          key={i}
          className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 rounded-xl bg-stone-50 p-3 sm:grid-cols-[2fr_1fr_1fr_auto]"
        >
          <label className={label + " max-sm:col-span-3"}>
            <span>模型 ID</span>
            <input
              className={field}
              required
              value={r.model}
              list={listId}
              onChange={(e) =>
                commit(rates.map((item, j) => (j === i ? { ...item, model: e.target.value } : item)))
              }
            />
          </label>
          {(["input", "output"] as const).map((key) => (
            <label key={key} className={label}>
              <span>{key === "input" ? "输入" : "输出"} ($)</span>
              <input
                type="number"
                min="0"
                step="any"
                required
                className={field}
                value={Number.isNaN(r[key]) ? "" : r[key]}
                onChange={(e) =>
                  commit(
                    rates.map((item, j) => (j === i ? { ...item, [key]: e.target.valueAsNumber } : item)),
                  )
                }
              />
            </label>
          ))}
          <button
            type="button"
            className={secondary}
            aria-label={"删除单价 " + r.model}
            onClick={() => commit(rates.filter((_, j) => i !== j))}
          >
            <LuTrash2 aria-hidden />
          </button>
        </div>
      ))}
      <p className={tip}>估算不含缓存折扣、阶梯价格和本机电费。填写 0 表示该项免费。改价仅影响后续调用。</p>
    </div>
  );
}
