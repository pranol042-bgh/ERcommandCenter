// Canonical API contract for the ER Command Center dashboard.
// This is the shape returned by GET /api/er-snapshot.
// See er-snapshot.schema.ts for the runtime (Zod) counterpart and
// docs/api-contract.md for the field-by-field mapping to the warehouse schema.

export type StatusLevel = "stable" | "pressure" | "blocked" | "active";

export type ShiftName = "day" | "afternoon" | "night";

export type EsiLevel = "esi1" | "esi2" | "esi3" | "esi4" | "esi5" | "no_esi";

export interface ErSnapshot {
  meta: SnapshotMeta;
  hero: HeroSection;
  what: WhatSection;
  soWhatArrivals: ArrivalsVsBaseline;
  soWhatFactors: FactorsSection;
  leadingIndicators: LeadingIndicatorsSection;
  laggingTrend: LaggingTrendSection;
  exceptions: ExceptionSection;
  actionBoard: ActionBoardSection;
  definitionNote: DefinitionNote;
}

export interface SnapshotMeta {
  site: string;
  dataAsOfDate: string;
  retrievedAt: string;
  snapshotLabel: string;
  reportVersionLabel: string;
}

export interface HeroSection {
  eyebrow: string;
  headline: string;
  headlineParts: {
    yesterdayStatus: StatusLevel;
    wtdStatus: StatusLevel;
    mtdStatus: StatusLevel;
    downstreamRiskNote: string;
  };
  subtext: string;
  badges: {
    site: string;
    dataAsOf: string;
    retrieved: string;
    snapshotLabel: string;
  };
  soWhatCard: {
    headline: string;
    subtext: string;
  };
  statTiles: {
    yesterday: { label: string; status: StatusLevel; description: string };
    wtdPattern: { label: string; status: StatusLevel; description: string };
  };
}

export interface WaitingTimeKpi {
  status: StatusLevel;
  valueMinutes: number;
  vsBaselineMinutes: number;
  p90Minutes: number;
  footnote: string;
}

export interface Esi2Within2HrsKpi {
  status: StatusLevel;
  actualPct: number;
  targetPct: number;
  breachCases: number;
  measuredPct: number;
}

export interface Esi2LoadKpi {
  status: StatusLevel;
  caseCount: number;
  sharePct: number;
  shareVsBaselinePpt: number;
  footnoteTh: string;
}

export interface Esi2MonitorKpi {
  status: StatusLevel;
  targetLabel: string;
  actualPct: number;
  actualLabel: string;
  measuredPct: number;
  breachCases: number;
  esi2Total: number;
  measuredCases: number;
}

export interface Over4hTile {
  status: StatusLevel;
  caseCount: number;
  contextLabel: string;
}

export interface ShiftBreakdown {
  shift: ShiftName;
  visits: number;
  medianMinutes: number;
  over4hCases: number;
}

export interface AcuityMixEntry {
  esiLevel: EsiLevel;
  label: string;
  count: number;
}

export interface WhatSection {
  sectionTitle: string;
  sectionSubtitle: string;
  kpiCards: {
    waitingTimeInEr: WaitingTimeKpi;
    esi2Within2Hrs: Esi2Within2HrsKpi;
    esi2Load: Esi2LoadKpi;
    esi2Monitor: Esi2MonitorKpi;
  };
  over4hCases: Over4hTile;
  shiftBreakdown: ShiftBreakdown[];
  acuityMix: AcuityMixEntry[];
}

export interface ArrivalsHourPoint {
  hour: number;
  arrivals: number;
  baseline: number;
}

export interface ArrivalsVsBaseline {
  sectionTitle: string;
  subtext: string;
  hourly: ArrivalsHourPoint[];
}

export type FactorKey =
  | "complexity_shift"
  | "downstream_bottleneck"
  | "supply_mismatch"
  | "demand_surge";

export interface FactorRow {
  key: FactorKey;
  title: string;
  status: StatusLevel;
  descriptionEn: string;
  descriptionTh: string;
}

export interface FactorsSection {
  sectionTitle: string;
  tags: string[];
  headline: string;
  factors: FactorRow[];
}

export type LeadingIndicatorKey =
  | "demand_vs_baseline"
  | "peak_hour_surge"
  | "esi2_load"
  | "repeat_shift_pressure";

export interface LeadingIndicatorRow {
  key: LeadingIndicatorKey;
  title: string;
  subtextTh: string;
  status: StatusLevel;
  value: string;
  comparison: string;
}

export interface LeadingIndicatorsSection {
  sectionTitle: string;
  subtext: string;
  indicators: LeadingIndicatorRow[];
}

export interface LaggingTrendPoint {
  label: string;
  medianErTimeMinutes: number;
  erVisits: number;
}

export interface LaggingTrendSection {
  sectionTitle: string;
  subtext: string;
  series: LaggingTrendPoint[];
}

export interface ExceptionItem {
  title: string;
  status: StatusLevel;
  note: string;
}

export interface ExceptionSection {
  sectionTitle: string;
  items: ExceptionItem[];
}

export type ActionPriority = "P1" | "P2" | "P3";
export type ActionStatus = "ACTIVE" | "PENDING" | "DONE";

export interface ActionCard {
  priority: ActionPriority;
  status: ActionStatus;
  ownerRole: string;
  dueLabel: string;
  title: string;
  context: string;
  action: string;
  leadKpi: string;
  lagKpi: string;
}

export interface ActionBoardSection {
  sectionTitle: string;
  subtext: string;
  actions: ActionCard[];
}

export interface DefinitionNote {
  sectionTitle: string;
  primaryKpiRule: string;
  caveat: string;
  shiftRule: {
    day: string;
    afternoon: string;
    night: string;
  };
  refreshModel: string;
}
