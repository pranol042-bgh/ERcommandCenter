import sample from "@/mocks/er-snapshot.sample.json";
import { erSnapshotSchema } from "@/types/er-snapshot.schema";
import type { ErSnapshot } from "@/types/er-snapshot";
import type { FetchErSnapshotParams } from "./er-snapshot.repository";

const SAMPLE_SNAPSHOT: ErSnapshot = erSnapshotSchema.parse(sample);

// Local/dev stand-in for the real data source. Always returns the one
// bundled fixture, with meta.dataAsOfDate swapped to whatever date was
// requested so the app can be exercised with any ?date= value without
// needing a real warehouse behind it yet.
export async function getMockErSnapshot(
  params: FetchErSnapshotParams
): Promise<ErSnapshot | null> {
  if (!params.date) return SAMPLE_SNAPSHOT;

  return {
    ...SAMPLE_SNAPSHOT,
    meta: { ...SAMPLE_SNAPSHOT.meta, dataAsOfDate: params.date },
  };
}
