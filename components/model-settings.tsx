"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LuCloud, LuPlus, LuServer, LuSettings2, LuUsers, LuX, LuPencilLine, LuCoins } from "react-icons/lu";
import { MemberEditor, PriceEditor, members } from "./team-editor";
import type { ProviderDraft, SettingsDraft, TeamStatus } from "@/lib/providers/settings";
import type { MemberId } from "@/lib/studio/types";
import {
  AddProvider,
  ModelField,
  ProviderEditor,
  type ModelLists,
  field,
  secondary,
} from "./provider-editor";

type Props = {
  status: TeamStatus | null;
  onStatus: (status: TeamStatus | null) => void;
  running: boolean;
};

const message = (error: unknown) => (error instanceof Error ? error.message : "请检查本地服务。");

async function settingsRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/settings${path}`, { cache: "no-store", ...init });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || "无法读取模型设置，请检查本地服务。");
  return data;
}

export function ModelSettings({ status, onStatus, running }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const dirty = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const next = await settingsRequest<TeamStatus>("?status", { signal: controller.signal });
        if (!controller.signal.aborted) onStatus(next);
        if (!next.hasOllama) return;
      } catch (err) {
        if (!controller.signal.aborted) {
          onStatus({ ready: false, summary: "", message: message(err), hasOllama: false });
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, 20_000);
    }
    refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [onStatus, version]);

  function close() {
    if (busy) return;
    if (dirty.current && !window.confirm("放弃尚未保存的模型设置？")) return;
    dialog.current?.close();
  }

  return (
    <div className="flex shrink-0 items-center gap-4">
      <div
        className="hidden items-center gap-2 text-sm text-stone-600 md:flex"
        title={status?.message}
        role="status"
      >
        <span
          className={`size-2 rounded-full ${!status ? "bg-stone-300" : status.ready ? "bg-emerald-500" : "bg-amber-500"}`}
        />
        <span className="max-w-64 truncate">
          {!status ? "检查模型…" : status.ready ? status.summary : "模型未就绪"}
        </span>
      </div>
      <button
        type="button"
        className={secondary}
        disabled={running}
        aria-haspopup="dialog"
        title={running ? "请在本次设计结束后更换模型" : "配置服务与团队模型"}
        onClick={() => {
          dirty.current = false;
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <LuSettings2 aria-hidden size={17} />
        模型设置
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClose={() => setOpen(false)}
        className="m-auto w-[min(51rem,96vw)] max-w-none overflow-hidden overscroll-contain rounded-2xl bg-white text-stone-800 shadow-2xl backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-stone-950/35 backdrop:backdrop-blur-[2px]"
      >
        <header className="flex items-center gap-3 px-5 py-4">
          <span className="grid size-10 place-items-center rounded-xl bg-amber-100 text-amber-800">
            <LuSettings2 size={22} aria-hidden />
          </span>
          <h1 id={titleId} className="flex-1 text-lg font-bold">
            AI 模型设置
          </h1>
          <button
            type="button"
            aria-label="关闭设置"
            onClick={close}
            disabled={busy}
            className="grid size-10 cursor-pointer place-items-center rounded-xl text-stone-500 hover:bg-stone-100"
          >
            <LuX size={21} aria-hidden />
          </button>
        </header>
        {open && (
          <SettingsForm
            titleId={titleId}
            busy={busy}
            setBusy={setBusy}
            onClose={close}
            onDirty={() => {
              dirty.current = true;
            }}
            onSaved={() => {
              onStatus(null);
              setVersion((n) => n + 1);
              dialog.current?.close();
            }}
          />
        )}
      </dialog>
    </div>
  );
}

type FormProps = {
  titleId: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onClose: () => void;
  onSaved: () => void;
  onDirty: () => void;
};

function SettingsForm({ titleId, busy, setBusy, onClose, onSaved, onDirty }: FormProps) {
  const [draft, setDraft] = useState<SettingsDraft>();
  const [selected, setSelected] = useState("");
  const [tab, setTab] = useState("服务");
  const [models, setModels] = useState<ModelLists>({});
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    settingsRequest<SettingsDraft>("", { signal })
      .then((settings) => {
        if (signal.aborted) return;
        setSelected(settings.defaultProviderId);
        setDraft(settings);
        for (const p of settings.providers) {
          if (p.kind !== "ollama") continue;
          settingsRequest<{ models: string[] }>("/models", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(p),
            signal,
          })
            .then((result) => {
              if (!signal.aborted)
                setModels((prev) => (prev[p.id] ? prev : { ...prev, [p.id]: result.models }));
            })
            .catch(() => {
              /* Users can retry or enter a model manually. */
            });
        }
      })
      .catch((err) => {
        if (!signal.aborted) setError(message(err));
      });
    return () => controller.abort();
  }, []);

  function update(next: SettingsDraft) {
    setDraft(next);
    setError("");
    onDirty();
  }

  function showError(text: string) {
    setError(text);
    requestAnimationFrame(() => errorRef.current?.focus());
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft || busy) return;
    const incomplete = draft.providers.find((p) => !p.name.trim() || !p.baseUrl.trim() || !p.model.trim());
    if (incomplete) {
      setSelected(incomplete.id);
      setTab("服务");
      showError("请填写服务名称、接口地址和默认模型。");
      return;
    }
    for (const provider of draft.providers) {
      if (
        provider.rates?.some(
          (r) =>
            !r.model.trim() ||
            !Number.isFinite(r.input) ||
            !Number.isFinite(r.output) ||
            r.input < 0 ||
            r.output < 0,
        )
      ) {
        showError(`请在「模型单价」中补全「${provider.name}」的模型 ID 和非负价格。`);
        return;
      }
    }
    setBusy(true);
    try {
      await settingsRequest("", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      onSaved();
    } catch (err) {
      showError(message(err));
    } finally {
      setBusy(false);
    }
  }

  if (!draft)
    return (
      <p role="status" className="px-6 pb-8 text-sm">
        {error || "正在读取设置…"}
      </p>
    );
  const current = draft.providers.find((p) => p.id === selected);

  function changeProvider(p: ProviderDraft) {
    if (!draft) return;
    if (p.baseUrl !== current?.baseUrl || p.apiKey !== current?.apiKey) {
      setModels((prev) => ({ ...prev, [p.id]: [] }));
    }
    update({ ...draft, providers: draft.providers.map((old) => (old.id === p.id ? p : old)) });
  }

  return (
    <form
      method="post"
      action="/api/settings"
      aria-labelledby={titleId}
      onSubmit={save}
      className="flex max-h-[calc(90dvh-4.5rem)] flex-col text-sm"
    >
      <div className="flex shrink-0 justify-around gap-1 border-b border-stone-200 px-2 sm:justify-start sm:gap-6 sm:px-5">
        {(
          [
            ["服务", "模型服务", LuServer],
            ["分配", "Agent 分配", LuUsers],
            ["编辑", "成员编辑", LuPencilLine],
            ["单价", "模型单价", LuCoins],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            type="button"
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key);
              setError("");
            }}
            className={`flex cursor-pointer items-center gap-2 border-b-2 px-1 py-3 text-xs font-semibold sm:text-sm ${tab === key ? "border-amber-500 text-amber-800" : "border-transparent text-stone-500 hover:text-stone-800"}`}
          >
            <Icon aria-hidden className="hidden sm:block" />
            {label}
          </button>
        ))}
      </div>
      {/* Chrome can paint an overflowing flex fieldset across the footer. Scroll a normal block. */}
      <div key={tab} className="min-h-0 min-w-0 overflow-y-auto overscroll-contain">
        <fieldset disabled={busy} className="min-w-0">
          <legend className="sr-only">{tab}</legend>
          {tab === "编辑" ? (
            <MemberEditor settings={draft} update={update} />
          ) : tab === "单价" ? (
            <PriceEditor settings={draft} update={update} models={models} />
          ) : tab === "分配" ? (
            <AgentModels settings={draft} update={update} models={models} />
          ) : (
            <div className="grid min-h-[25rem] sm:grid-cols-[13.5rem_minmax(0,1fr)]">
              <div className="flex gap-2 overflow-x-auto border-stone-200 bg-stone-50 p-3 max-sm:border-b sm:flex-col sm:border-r">
                {draft.providers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelected(p.id)}
                    aria-pressed={p.id === selected}
                    className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-left max-sm:w-40 ${p.id === selected ? "border-amber-300 bg-amber-50 text-amber-950" : "border-transparent hover:bg-stone-100"}`}
                  >
                    {p.kind === "ollama" ? (
                      <LuServer aria-hidden className="shrink-0" />
                    ) : (
                      <LuCloud aria-hidden className="shrink-0" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1">
                        <span className="truncate font-semibold">{p.name || "未命名"}</span>
                        {p.id === draft.defaultProviderId && (
                          <span className="shrink-0 rounded bg-amber-100 px-1.5 text-[11px] font-medium text-amber-900">
                            默认
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-stone-500">
                        {p.model || "待选择模型"}
                      </span>
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  className={`${secondary} border-dashed`}
                  onClick={() => setSelected("")}
                >
                  <LuPlus aria-hidden />
                  添加服务
                </button>
              </div>
              <div className="min-w-0 p-4 sm:p-6">
                {current ? (
                  <ProviderEditor
                    key={current.id}
                    provider={current}
                    onChange={changeProvider}
                    models={models[current.id] || []}
                    onModels={(items) => setModels((prev) => ({ ...prev, [current.id]: items }))}
                    isDefault={draft.defaultProviderId === current.id}
                    assigned={
                      members(draft).filter(
                        ({ id, enabled }) =>
                          enabled && (draft.agents[id]?.providerId ?? draft.defaultProviderId) === current.id,
                      ).length
                    }
                    onDefault={() => update({ ...draft, defaultProviderId: current.id })}
                    onRemove={() => {
                      if (
                        draft.defaultProviderId === current.id ||
                        Object.values(draft.agents).some((a) => a?.providerId === current.id)
                      ) {
                        showError("该服务正在使用，请先在「Agent 分配」中切换团队默认服务和相关成员。");
                        return;
                      }
                      if (!window.confirm(`移除「${current.name}」和它的密钥？保存设置后生效。`)) return;
                      update({ ...draft, providers: draft.providers.filter((p) => p.id !== current.id) });
                      setSelected(draft.defaultProviderId);
                    }}
                  />
                ) : (
                  <AddProvider
                    providers={draft.providers}
                    onAdd={(p) => {
                      update({ ...draft, providers: [...draft.providers, p] });
                      setSelected(p.id);
                    }}
                  />
                )}
              </div>
            </div>
          )}
        </fieldset>
      </div>
      {error && (
        <p ref={errorRef} role="alert" tabIndex={-1} className="bg-red-50 px-5 py-2 text-sm text-red-800">
          {error}
        </p>
      )}
      <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-stone-200 px-5 py-3">
        <p className="flex-1 text-xs leading-relaxed text-stone-500 max-sm:hidden">
          设置仅保存在本机，提交后用于下次设计。
        </p>
        <button type="button" className={secondary} disabled={busy} onClick={onClose}>
          取消
        </button>
        <button
          type="submit"
          disabled={busy}
          className="min-h-10 cursor-pointer rounded-xl bg-amber-400 px-5 font-semibold text-amber-950 shadow-sm hover:bg-amber-500 disabled:opacity-50"
        >
          {busy ? "正在保存…" : "保存设置"}
        </button>
      </footer>
    </form>
  );
}

function AgentModels({
  settings,
  update,
  models,
}: {
  settings: SettingsDraft;
  update: (next: SettingsDraft) => void;
  models: ModelLists;
}) {
  function assign(id: MemberId, providerId: string, model: string) {
    const agents = { ...settings.agents };
    if (providerId) agents[id] = { providerId, model };
    else delete agents[id];
    update({ ...settings, agents });
  }
  const options = settings.providers.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  ));
  return (
    <div className="px-5 py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-w-0 items-center gap-3 font-semibold">
          <span className="shrink-0">团队默认服务</span>
          <select
            name="team-provider"
            className={`${field} max-w-48`}
            value={settings.defaultProviderId}
            onChange={(e) => update({ ...settings, defaultProviderId: e.target.value })}
          >
            {options}
          </select>
        </label>
        <button
          className={secondary}
          type="button"
          disabled={!Object.keys(settings.agents).length}
          onClick={() => update({ ...settings, agents: {} })}
        >
          全部跟随团队
        </button>
      </div>
      <p className="mb-3 text-xs leading-relaxed text-stone-500">
        可单独指定服务和模型。留空时使用该服务的默认模型。可在「模型服务」中读取模型列表。
      </p>
      {members(settings).map((visual) => {
        const id = visual.id;
        const choice = settings.agents[id];
        const providerId = choice?.providerId ?? settings.defaultProviderId;
        const provider = settings.providers.find((p) => p.id === providerId)!;
        return (
          <div
            key={id}
            className="grid grid-cols-1 items-center gap-2 border-t border-stone-100 py-3 sm:grid-cols-[10.5rem_1fr_1.5fr] sm:gap-3"
          >
            <div className="flex items-center gap-2.5">
              <span
                className={`grid size-9 place-items-center rounded-xl text-lg ${visual.avatarBg}`}
                aria-hidden
              >
                {visual.emoji}
              </span>
              <div>
                <p className="break-all font-medium">{visual.displayName}</p>
                <p className="text-xs text-stone-500">{visual.english}</p>
              </div>
            </div>
            <select
              className={field}
              name={`${id}-provider`}
              aria-label={`${visual.displayName}的服务`}
              value={choice?.providerId ?? ""}
              onChange={(e) => assign(id, e.target.value, "")}
            >
              <option value="">跟随团队</option>
              {options}
            </select>
            <ModelField
              key={providerId}
              models={models[providerId] || []}
              name={id}
              label={`${visual.displayName}的模型`}
              value={choice?.model || ""}
              fallback={provider.model}
              onChange={(v) => assign(id, !v && !choice ? "" : providerId, v)}
            />
          </div>
        );
      })}
      <p className="mt-2 text-xs leading-relaxed text-stone-500">
        使用云端服务时，相应的需求和上游设计内容会发送给所选服务商，可能产生费用。
      </p>
    </div>
  );
}
