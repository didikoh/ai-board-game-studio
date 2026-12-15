import type {
  RulebookSections,
  BalanceReport,
  Complexity,
  CreativeDirection,
  DesignRequest,
  DesignVersion,
  GameDesign,
  PlaytestReport,
  PublicAgentMessage,
} from "@/agents/schemas";

export type {
  BalanceReport,
  Complexity,
  CreativeDirection,
  DesignRequest,
  DesignVersion,
  GameDesign,
  PlaytestReport,
  PublicAgentMessage,
};

/* ------------------------------------------------------------------ */
/* Agents / phases                                                     */
/* ------------------------------------------------------------------ */

export const AGENT_IDS = [
  "creative-director",
  "lead-designer",
  "balance-analyst",
  "playtester",
  "rulebook-editor",
] as const;

export type AgentId = (typeof AGENT_IDS)[number];
export type AdvisorId = `advisor-${string}`;
export type MemberId = AgentId | AdvisorId;

export type MemberProfile = {
  name: string;
  emoji: string;
  prompt: string;
  temperature: number;
  useTemperature?: boolean;
};

export type StudioPhase =
  | "advisor"
  | "direction"
  | "design_v1"
  | "balance_v1"
  | "playtest"
  | "design_v2"
  | "validation"
  | "final_balance"
  | "rulebook";

/** A public agent message enriched with routing metadata, as stored / streamed. */
export type MemberStep = {
  agentId: MemberId;
  agentName: string;
  emoji?: string;
  phase: StudioPhase;
};

export type StudioAgentMessage = MemberStep & {
  modelLabel?: string;
  reused?: boolean;
  edited?: boolean;
  feedback?: string;
  message: PublicAgentMessage;
  timestamp: string;
};

export type CallUsage = MemberStep & {
  modelLabel: string;
  input: number | null;
  output: number | null;
  total: number | null;
  cost: number | null;
  pricing: "reported" | "estimated" | "local" | "unknown";
  durationMs: number;
  repair: boolean;
  failed: boolean;
};

/* ------------------------------------------------------------------ */
/* Deterministic validation                                            */
/* ------------------------------------------------------------------ */

export type ValidationCheck = {
  id: string;
  label: string;
  passed: boolean;
  message: string;
};

export type ValidationReport = {
  passed: boolean;
  score: number; // 0..100, computed only by TypeScript
  checks: ValidationCheck[];
  warnings: string[];
  errors: string[];
};

/* ------------------------------------------------------------------ */
/* Final result                                                        */
/* ------------------------------------------------------------------ */

export type RunStatus = "completed" | "completed_with_warnings" | "failed" | "paused" | "cancelled";

export type FinalStudioResult = {
  runId: string;
  status: "completed" | "completed_with_warnings";
  usage?: CallUsage[];
  plan?: MemberStep[];
  rulebook?: RulebookSections;
  parentRunId?: string;
  request: DesignRequest;
  direction: CreativeDirection;
  designV1: GameDesign;
  balanceV1: BalanceReport;
  playtest: PlaytestReport;
  designV2: GameDesign;
  validation: ValidationReport;
  finalBalanceReview: BalanceReport;
  rulebookMarkdown: string;
  agentMessages: StudioAgentMessage[];
  createdAt: string;
  completedAt: string;
};

type BaseRun = Omit<FinalStudioResult, "status" | "completedAt">;
export type DraftRun = Partial<BaseRun> &
  Pick<BaseRun, "runId" | "request" | "createdAt" | "agentMessages"> & {
    status: "paused" | "failed" | "cancelled";
    error?: string;
    pendingFeedback?: string;
    plan: MemberStep[];
    usage: CallUsage[];
    updatedAt: string;
  };
export type StoredRun = FinalStudioResult | DraftRun;

export type RunControl = {
  review?: boolean;
  sourceId?: string;
  revision?: string;
  restartAt?: number;
  edit?: unknown;
  feedback?: string;
};

/** Compact summary used by the history list. */
export type RunSummary = {
  runId: string;
  parentRunId?: string;
  requestCount?: number;
  title: string;
  tagline: string;
  status: RunStatus;
  brief: string;
  minPlayers: number;
  maxPlayers: number;
  estimatedMinutes: number;
  complexity: GameDesign["audience"]["complexity"];
  score: number;
  createdAt: string;
};

/* ------------------------------------------------------------------ */
/* SSE events                                                          */
/* ------------------------------------------------------------------ */

export type StudioEvent =
  | { type: "run_started"; runId: string; timestamp: string; plan?: MemberStep[]; usage?: CallUsage[] }
  | ({ type: "agent_started"; modelLabel?: string; timestamp: string } & MemberStep)
  | { type: "usage"; call: CallUsage; timestamp: string }
  | { type: "run_stopped"; draft: DraftRun; timestamp: string }
  | ({ type: "agent_message" } & StudioAgentMessage)
  | {
      type: "artifact_updated";
      version: DesignVersion;
      summary: string;
      artifact: Partial<GameDesign>;
      timestamp: string;
    }
  | { type: "validation_completed"; report: ValidationReport; timestamp: string }
  | { type: "run_completed"; result: FinalStudioResult; saveWarning?: string; timestamp: string }
  | { type: "run_failed"; error: string; timestamp: string };

export type StudioEventType = StudioEvent["type"];

export type EmitFn = (event: StudioEvent) => void;
