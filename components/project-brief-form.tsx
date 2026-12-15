"use client";

import { useState } from "react";
import type { Complexity, DesignRequest } from "@/lib/studio/types";

// Mirrors the limits enforced by designRequestSchema in agents/schemas.ts.
const MAX_BRIEF_LENGTH = 4000;
const MAX_SPECIAL_REQUIREMENTS_LENGTH = 2000;

const PLAYER_OPTIONS = ["由 AI 决定", "1～2", "2", "2～4", "3～5", "4～6", "自定义"];
const DURATION_OPTIONS: { label: string; value: string }[] = [
  { label: "由 AI 决定", value: "" },
  { label: "10 分钟", value: "10" },
  { label: "15 分钟", value: "15" },
  { label: "30 分钟", value: "30" },
  { label: "45 分钟", value: "45" },
  { label: "60 分钟", value: "60" },
];
const COMPLEXITY_OPTIONS: { label: string; value: "" | Complexity }[] = [
  { label: "由 AI 决定", value: "" },
  { label: "Party · 聚会级", value: "party" },
  { label: "Light · 轻量", value: "light" },
  { label: "Medium · 中量", value: "medium" },
  { label: "Heavy · 重度", value: "heavy" },
];
const GAME_TYPE_OPTIONS = [
  "自动决定",
  "卡牌游戏",
  "骰子游戏",
  "板块放置",
  "资源管理",
  "合作游戏",
  "阵营推理",
];

const EXAMPLE_BRIEF = "设计一个猫咪争夺纸箱的轻量卡牌游戏，支持 2～4 人，每局约 15 分钟。";

type Props = {
  running: boolean;
  ready: boolean;
  notReadyMessage?: string;
  onSubmit: (request: DesignRequest, review: boolean) => void;
  onCancel: () => void;
  onReset: () => void;
};

export function ProjectBriefForm({ running, ready, notReadyMessage, onSubmit, onCancel, onReset }: Props) {
  const [brief, setBrief] = useState("");
  const [review, setReview] = useState(false);
  const [player, setPlayer] = useState(PLAYER_OPTIONS[0]);
  const [customPlayer, setCustomPlayer] = useState("");
  const [duration, setDuration] = useState("");
  const [complexity, setComplexity] = useState<"" | Complexity>("");
  const [gameType, setGameType] = useState(GAME_TYPE_OPTIONS[0]);
  const [special, setSpecial] = useState("");

  const briefValid = brief.trim().length > 0;
  const canSubmit = briefValid && ready && !running;

  function buildRequest(): DesignRequest {
    const playerCount =
      player === "由 AI 决定" ? undefined : player === "自定义" ? customPlayer.trim() || undefined : player;
    return {
      brief: brief.trim(),
      playerCount,
      durationMinutes: duration ? Number(duration) : undefined,
      complexity: complexity || undefined,
      gameType: gameType === "自动决定" ? undefined : gameType,
      specialRequirements: special.trim() || undefined,
    };
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit(buildRequest(), review);
  }

  function handleReset() {
    setBrief("");
    setReview(false);
    setPlayer(PLAYER_OPTIONS[0]);
    setCustomPlayer("");
    setDuration("");
    setComplexity("");
    setGameType(GAME_TYPE_OPTIONS[0]);
    setSpecial("");
    onReset();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field label="桌游需求" required hint={`${brief.length}/${MAX_BRIEF_LENGTH}`}>
        <textarea
          value={brief}
          onChange={(e) => setBrief(e.target.value.slice(0, MAX_BRIEF_LENGTH))}
          disabled={running}
          rows={5}
          placeholder={EXAMPLE_BRIEF}
          className="w-full resize-y rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-800 shadow-sm outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-100 disabled:bg-stone-50"
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="玩家人数">
          <Select value={player} onChange={setPlayer} disabled={running} options={PLAYER_OPTIONS} />
        </Field>
        <Field label="游戏时长">
          <Select value={duration} onChange={setDuration} disabled={running} options={DURATION_OPTIONS} />
        </Field>
      </div>

      {player === "自定义" && (
        <Field label="自定义玩家人数">
          <input
            value={customPlayer}
            onChange={(e) => setCustomPlayer(e.target.value.slice(0, 50))}
            disabled={running}
            placeholder="例如：2～6 人"
            className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100 disabled:bg-stone-50"
          />
        </Field>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="复杂度">
          <Select
            value={complexity}
            onChange={(v) => setComplexity(v as "" | Complexity)}
            disabled={running}
            options={COMPLEXITY_OPTIONS}
          />
        </Field>
        <Field label="游戏类型">
          <Select value={gameType} onChange={setGameType} disabled={running} options={GAME_TYPE_OPTIONS} />
        </Field>
      </div>

      <Field label="特别要求" hint={`${special.length}/${MAX_SPECIAL_REQUIREMENTS_LENGTH}`}>
        <textarea
          value={special}
          onChange={(e) => setSpecial(e.target.value.slice(0, MAX_SPECIAL_REQUIREMENTS_LENGTH))}
          disabled={running}
          rows={3}
          placeholder={"例如：\n不能淘汰玩家。\n规则需要适合第一次接触桌游的人。"}
          className="w-full resize-y rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-800 shadow-sm outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-100 disabled:bg-stone-50"
        />
      </Field>

      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-stone-200 bg-white px-3 py-2.5">
        <input
          type="checkbox"
          checked={review}
          disabled={running}
          onChange={(e) => setReview(e.target.checked)}
          className="mt-0.5 size-4 accent-amber-600"
        />
        <span className="text-sm font-medium text-stone-700">
          逐步确认
          <span className="mt-0.5 block text-xs font-normal leading-relaxed text-stone-500">
            每位成员发言后暂停，可修改结果、补充意见或重跑。
          </span>
        </span>
      </label>
      {!ready && notReadyMessage && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-700">
          {notReadyMessage}
        </p>
      )}

      <div className="flex flex-col gap-2 pt-1">
        {running ? (
          <button
            key="cancel"
            type="button"
            onClick={(e) => {
              // Ending a run makes the submit button visible in the same click.
              e.preventDefault();
              onCancel();
            }}
            className="flex h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 font-medium text-red-600 transition hover:bg-red-100"
          >
            取消运行
          </button>
        ) : (
          <button
            key="start"
            type="submit"
            disabled={!canSubmit}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-amber-500 font-semibold text-white shadow-sm transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:bg-stone-300"
          >
            🎲 召集设计团队
          </button>
        )}
        <button
          type="button"
          onClick={handleReset}
          disabled={running}
          className="flex h-9 items-center justify-center rounded-xl text-sm text-stone-500 transition hover:bg-stone-100 disabled:opacity-40"
        >
          重置
        </button>
      </div>
    </form>
  );
}

function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between">
        <span className="text-xs font-medium text-stone-500">
          {label}
          {required && <span className="ml-0.5 text-red-400">*</span>}
        </span>
        {hint && <span className="text-[11px] text-stone-400">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function Select({
  value,
  onChange,
  disabled,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  options: string[] | { label: string; value: string }[];
}) {
  const normalized =
    typeof options[0] === "string"
      ? (options as string[]).map((o) => ({ label: o, value: o }))
      : (options as { label: string; value: string }[]);
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-800 shadow-sm outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-100 disabled:bg-stone-50"
    >
      {normalized.map((o) => (
        <option key={o.value || o.label} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
