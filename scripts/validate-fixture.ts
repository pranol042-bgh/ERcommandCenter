import sample from "../src/mocks/er-snapshot.sample.json";
import { erSnapshotSchema } from "../src/types/er-snapshot.schema";

const result = erSnapshotSchema.safeParse(sample);

if (!result.success) {
  console.error("er-snapshot.sample.json does not match the ErSnapshot contract:");
  console.error(result.error.format());
  process.exit(1);
}

console.log("er-snapshot.sample.json is valid against the ErSnapshot contract.");
