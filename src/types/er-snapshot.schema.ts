import { z } from "zod";

// Runtime counterpart of er-snapshot.ts. Used to validate the mock fixture
// at build/test time, and to validate whatever the real data source returns
// once the hospital dev team wires it up (see api-contract.md).

export const statusLevelSchema = z.enum(["stable", "pressure", "blocked", "active"]);
export const shiftNameSchema = z.enum(["day", "afternoon", "night"]);
export const esiLevelSchema = z.enum(["esi1", "esi2", "esi3", "esi4", "esi5", "no_esi"]);

const snapshotMetaSchema = z.object({
  site: z.string(),
  dataAsOfDate: z.string(),
  retrievedAt: z.string(),
  snapshotLabel: z.string(),
  reportVersionLabel: z.string(),
});

const heroSectionSchema = z.object({
  eyebrow: z.string(),
  headline: z.string(),
  headlineParts: z.object({
    yesterdayStatus: statusLevelSchema,
    wtdStatus: statusLevelSchema,
    mtdStatus: statusLevelSchema,
    downstreamRiskNote: z.string(),
  }),
  subtext: z.string(),
  badges: z.object({
    site: z.string(),
    dataAsOf: z.string(),
    retrieved: z.string(),
    snapshotLabel: z.string(),
  }),
  soWhatCard: z.object({
    headline: z.string(),
    subtext: z.string(),
  }),
  statTiles: z.object({
    yesterday: z.object({ label: z.string(), status: statusLevelSchema, description: z.string() }),
    wtdPattern: z.object({ label: z.string(), status: statusLevelSchema, description: z.string() }),
  }),
});

const waitingTimeKpiSchema = z.object({
  status: statusLevelSchema,
  valueMinutes: z.number(),
  vsBaselineMinutes: z.number(),
  p90Minutes: z.number(),
  footnote: z.string(),
});

const esi2Within2HrsKpiSchema = z.object({
  status: statusLevelSchema,
  actualPct: z.number(),
  targetPct: z.number(),
  breachCases: z.number(),
  measuredPct: z.number(),
});

const esi2LoadKpiSchema = z.object({
  status: statusLevelSchema,
  caseCount: z.number(),
  sharePct: z.number(),
  shareVsBaselinePpt: z.number(),
  footnoteTh: z.string(),
});

const esi2MonitorKpiSchema = z.object({
  status: statusLevelSchema,
  targetLabel: z.string(),
  actualPct: z.number(),
  actualLabel: z.string(),
  measuredPct: z.number(),
  breachCases: z.number(),
  esi2Total: z.number(),
  measuredCases: z.number(),
});

const over4hTileSchema = z.object({
  status: statusLevelSchema,
  caseCount: z.number(),
  contextLabel: z.string(),
});

const shiftBreakdownSchema = z.object({
  shift: shiftNameSchema,
  visits: z.number(),
  medianMinutes: z.number(),
  over4hCases: z.number(),
});

const acuityMixEntrySchema = z.object({
  esiLevel: esiLevelSchema,
  label: z.string(),
  count: z.number(),
});

const whatSectionSchema = z.object({
  sectionTitle: z.string(),
  sectionSubtitle: z.string(),
  kpiCards: z.object({
    waitingTimeInEr: waitingTimeKpiSchema,
    esi2Within2Hrs: esi2Within2HrsKpiSchema,
    esi2Load: esi2LoadKpiSchema,
    esi2Monitor: esi2MonitorKpiSchema,
  }),
  over4hCases: over4hTileSchema,
  shiftBreakdown: z.array(shiftBreakdownSchema),
  acuityMix: z.array(acuityMixEntrySchema),
});

const arrivalsHourPointSchema = z.object({
  hour: z.number().min(0).max(23),
  arrivals: z.number(),
  baseline: z.number(),
});

const arrivalsVsBaselineSchema = z.object({
  sectionTitle: z.string(),
  subtext: z.string(),
  hourly: z.array(arrivalsHourPointSchema),
});

const factorKeySchema = z.enum([
  "complexity_shift",
  "downstream_bottleneck",
  "supply_mismatch",
  "demand_surge",
]);

const factorRowSchema = z.object({
  key: factorKeySchema,
  title: z.string(),
  status: statusLevelSchema,
  descriptionEn: z.string(),
  descriptionTh: z.string(),
});

const factorsSectionSchema = z.object({
  sectionTitle: z.string(),
  tags: z.array(z.string()),
  headline: z.string(),
  factors: z.array(factorRowSchema),
});

const leadingIndicatorKeySchema = z.enum([
  "demand_vs_baseline",
  "peak_hour_surge",
  "esi2_load",
  "repeat_shift_pressure",
]);

const leadingIndicatorRowSchema = z.object({
  key: leadingIndicatorKeySchema,
  title: z.string(),
  subtextTh: z.string(),
  status: statusLevelSchema,
  value: z.string(),
  comparison: z.string(),
});

const leadingIndicatorsSectionSchema = z.object({
  sectionTitle: z.string(),
  subtext: z.string(),
  indicators: z.array(leadingIndicatorRowSchema),
});

const laggingTrendPointSchema = z.object({
  label: z.string(),
  medianErTimeMinutes: z.number(),
  erVisits: z.number(),
});

const laggingTrendSectionSchema = z.object({
  sectionTitle: z.string(),
  subtext: z.string(),
  series: z.array(laggingTrendPointSchema),
});

const exceptionItemSchema = z.object({
  title: z.string(),
  status: statusLevelSchema,
  note: z.string(),
});

const exceptionSectionSchema = z.object({
  sectionTitle: z.string(),
  items: z.array(exceptionItemSchema),
});

const actionPrioritySchema = z.enum(["P1", "P2", "P3"]);
const actionStatusSchema = z.enum(["ACTIVE", "PENDING", "DONE"]);

const actionCardSchema = z.object({
  priority: actionPrioritySchema,
  status: actionStatusSchema,
  ownerRole: z.string(),
  dueLabel: z.string(),
  title: z.string(),
  context: z.string(),
  action: z.string(),
  leadKpi: z.string(),
  lagKpi: z.string(),
});

const actionBoardSectionSchema = z.object({
  sectionTitle: z.string(),
  subtext: z.string(),
  actions: z.array(actionCardSchema),
});

const definitionNoteSchema = z.object({
  sectionTitle: z.string(),
  primaryKpiRule: z.string(),
  caveat: z.string(),
  shiftRule: z.object({
    day: z.string(),
    afternoon: z.string(),
    night: z.string(),
  }),
  refreshModel: z.string(),
});

export const erSnapshotSchema = z.object({
  meta: snapshotMetaSchema,
  hero: heroSectionSchema,
  what: whatSectionSchema,
  soWhatArrivals: arrivalsVsBaselineSchema,
  soWhatFactors: factorsSectionSchema,
  leadingIndicators: leadingIndicatorsSectionSchema,
  laggingTrend: laggingTrendSectionSchema,
  exceptions: exceptionSectionSchema,
  actionBoard: actionBoardSectionSchema,
  definitionNote: definitionNoteSchema,
});

export type ErSnapshotParsed = z.infer<typeof erSnapshotSchema>;
