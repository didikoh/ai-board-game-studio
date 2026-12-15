import { z } from "zod";

/**
 * Single source of truth for every structured payload in the studio.
 *
 * Design rule: schemas validate SHAPE only (types + presence of keys). They are
 * intentionally lenient about content (e.g. strings may be empty, most arrays may
 * be empty). Content quality — empty titles, missing conditions, duplicate ids —
 * is judged by the deterministic validator in `lib/studio/validators.ts`, never by
 * a model. This split keeps a small local model's output from hard-failing schema
 * validation while still holding the final design to a real quality bar.
 */

/* ------------------------------------------------------------------ */
/* Input                                                               */
/* ------------------------------------------------------------------ */

export const MAX_BRIEF_LENGTH = 4000;
export const MAX_SPECIAL_REQUIREMENTS_LENGTH = 2000;

export const complexitySchema = z.enum(["party", "light", "medium", "heavy"]);

export const designRequestSchema = z.object({
  brief: z.string().min(1, "请填写桌游需求").max(MAX_BRIEF_LENGTH),
  playerCount: z.string().max(50).optional(),
  durationMinutes: z.number().int().positive().max(600).optional(),
  complexity: complexitySchema.optional(),
  gameType: z.string().max(50).optional(),
  specialRequirements: z.string().max(MAX_SPECIAL_REQUIREMENTS_LENGTH).optional(),
});

export type DesignRequest = z.infer<typeof designRequestSchema>;
export type Complexity = z.infer<typeof complexitySchema>;

/* ------------------------------------------------------------------ */
/* Public agent message — the ONLY thing a user ever reads from agents */
/* ------------------------------------------------------------------ */

export const publicAgentMessageSchema = z.object({
  headline: z.string(),
  message: z.string(),
  keyPoints: z.array(z.string()).default([]),
  questionsForTeam: z.array(z.string()).default([]),
  decision: z.string(),
});

export type PublicAgentMessage = z.infer<typeof publicAgentMessageSchema>;

/* ------------------------------------------------------------------ */
/* Creative Director                                                   */
/* ------------------------------------------------------------------ */

export const creativeDirectionSchema = z.object({
  requestSummary: z.string(),
  designGoals: z.array(z.string()).default([]),
  coreExperience: z.string(),
  designPrinciples: z.array(z.string()).default([]),
  mustInclude: z.array(z.string()).default([]),
  mustAvoid: z.array(z.string()).default([]),
  briefForTeam: z.string(),
});

export type CreativeDirection = z.infer<typeof creativeDirectionSchema>;

export const creativeDirectorOutputSchema = z.object({
  publicMessage: publicAgentMessageSchema,
  direction: creativeDirectionSchema,
});

/* ------------------------------------------------------------------ */
/* Game Design                                                         */
/* ------------------------------------------------------------------ */

export const componentTypeSchema = z.enum([
  "card",
  "token",
  "board",
  "tile",
  "dice",
  "marker",
  "other",
]);

export const gameComponentSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: componentTypeSchema,
  quantity: z.number(),
  description: z.string(),
});

export const turnPhaseSchema = z.object({
  order: z.number(),
  name: z.string(),
  description: z.string(),
  optional: z.boolean().default(false),
});

export const gameActionSchema = z.object({
  id: z.string(),
  name: z.string(),
  cost: z.string().optional(),
  effect: z.string(),
  restrictions: z.array(z.string()).default([]),
});

export const gameResourceSchema = z.object({
  id: z.string(),
  name: z.string(),
  purpose: z.string(),
  minimum: z.number().optional(),
  maximum: z.number().optional(),
});

export const contentItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  effect: z.string(),
  quantity: z.number(),
  notes: z.string().optional(),
});

export const gameExampleSchema = z.object({
  title: z.string(),
  description: z.string(),
});

export const versionSchema = z.enum(["v1", "v2", "final"]);
export type DesignVersion = z.infer<typeof versionSchema>;

export const gameDesignSchema = z.object({
  metadata: z.object({
    title: z.string(),
    tagline: z.string(),
    theme: z.string(),
    version: versionSchema,
  }),
  audience: z.object({
    minPlayers: z.number(),
    maxPlayers: z.number(),
    estimatedMinutes: z.number(),
    complexity: complexitySchema,
  }),
  experienceGoals: z.array(z.string()).default([]),
  objective: z.string(),
  coreLoop: z.array(z.string()).default([]),
  components: z.array(gameComponentSchema).default([]),
  setup: z.array(z.string()).default([]),
  turnStructure: z.array(turnPhaseSchema).default([]),
  actions: z.array(gameActionSchema).default([]),
  resources: z.array(gameResourceSchema).default([]),
  content: z.array(contentItemSchema).default([]),
  endCondition: z.string(),
  victoryCondition: z.string(),
  tieBreaker: z.string(),
  examples: z.array(gameExampleSchema).default([]),
  designNotes: z.array(z.string()).default([]),
});

export type GameDesign = z.infer<typeof gameDesignSchema>;
export type GameComponent = z.infer<typeof gameComponentSchema>;
export type TurnPhase = z.infer<typeof turnPhaseSchema>;
export type GameAction = z.infer<typeof gameActionSchema>;
export type GameResource = z.infer<typeof gameResourceSchema>;
export type ContentItem = z.infer<typeof contentItemSchema>;

export const leadDesignerOutputSchema = z.object({
  publicMessage: publicAgentMessageSchema,
  design: gameDesignSchema,
});

/* ------------------------------------------------------------------ */
/* Balance Report                                                      */
/* ------------------------------------------------------------------ */

export const balanceCategorySchema = z.enum([
  "first_player_advantage",
  "runaway_leader",
  "deadlock",
  "infinite_loop",
  "player_elimination",
  "dominant_strategy",
  "unused_option",
  "duration",
  "complexity",
  "clarity",
  "other",
]);

export const balanceSeveritySchema = z.enum(["low", "medium", "high"]);

export const balanceIssueSchema = z.object({
  id: z.string(),
  severity: balanceSeveritySchema,
  category: balanceCategorySchema,
  description: z.string(),
  evidence: z.string(),
  recommendation: z.string(),
});

export const balanceReportSchema = z.object({
  verdict: z.enum(["pass", "pass_with_warnings", "revise"]),
  summary: z.string(),
  issues: z.array(balanceIssueSchema).default([]),
  strengths: z.array(z.string()).default([]),
  requiredChanges: z.array(z.string()).default([]),
});

export type BalanceReport = z.infer<typeof balanceReportSchema>;
export type BalanceIssue = z.infer<typeof balanceIssueSchema>;

export const balanceAnalystOutputSchema = z.object({
  publicMessage: publicAgentMessageSchema,
  report: balanceReportSchema,
});

/* ------------------------------------------------------------------ */
/* Playtest Report                                                     */
/* ------------------------------------------------------------------ */

export const playtestReportSchema = z.object({
  disclaimer: z.string(),
  playerStrategies: z
    .array(z.object({ player: z.string(), strategy: z.string() }))
    .default([]),
  simulatedRounds: z
    .array(
      z.object({
        round: z.number(),
        events: z.array(z.string()).default([]),
        observation: z.string(),
      }),
    )
    .default([]),
  frictionPoints: z.array(z.string()).default([]),
  unclearRules: z.array(z.string()).default([]),
  possibleExploits: z.array(z.string()).default([]),
  funMoments: z.array(z.string()).default([]),
  verdict: z.enum(["promising", "needs_revision", "not_functional"]),
  recommendedChanges: z.array(z.string()).default([]),
});

export type PlaytestReport = z.infer<typeof playtestReportSchema>;

export const playtesterOutputSchema = z.object({
  publicMessage: publicAgentMessageSchema,
  report: playtestReportSchema,
});

/* ------------------------------------------------------------------ */
/* Rulebook Editor                                                     */
/*                                                                     */
/* The editor returns STRUCTURED sections, not a giant markdown blob — */
/* far more reliable for a small model. TypeScript assembles the final */
/* Markdown deterministically in `lib/studio/rulebook.ts`.             */
/* ------------------------------------------------------------------ */

export const rulebookSectionsSchema = z.object({
  introParagraph: z.string(),
  objectiveText: z.string(),
  setupSteps: z.array(z.string()).default([]),
  turnExample: z.string(),
  faq: z
    .array(z.object({ question: z.string(), answer: z.string() }))
    .default([]),
  glossary: z
    .array(z.object({ term: z.string(), definition: z.string() }))
    .default([]),
  designNotes: z.array(z.string()).default([]),
});

export type RulebookSections = z.infer<typeof rulebookSectionsSchema>;

export const rulebookEditorOutputSchema = z.object({
  publicMessage: publicAgentMessageSchema,
  rulebook: rulebookSectionsSchema,
});
