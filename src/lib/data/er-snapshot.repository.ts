import type { ErSnapshot } from "@/types/er-snapshot";

export interface FetchErSnapshotParams {
  /** ISO date "YYYY-MM-DD". Omit for the latest available snapshot. */
  date?: string;
  /** Site code, e.g. "BPK ER". Omit for the default site. */
  site?: string;
}

/**
 * Hospital dev team: this is the ONLY function you need to reimplement.
 *
 * Replace the body below with a query against your warehouse
 * (er_daily_kpi_fact / er_hourly_flow_fact / er_waiting_coverage_fact /
 * er_encounter_fact — see docs/api-contract.md for the field mapping),
 * or a call to your existing ETL/aggregate JSON output. Keep this
 * function's signature and its ErSnapshot return type unchanged: the
 * REST route and every UI component depend only on this contract, not
 * on how the data was produced.
 *
 * Return `null` when no snapshot exists for the requested date.
 */
export async function fetchErSnapshot(
  params: FetchErSnapshotParams
): Promise<ErSnapshot | null> {
  const { getMockErSnapshot } = await import("./mock-source");
  return getMockErSnapshot(params);
}
