// What the charge nurse records in this system because iMed does not have it.
// None of it is ever written back to iMed.

import { z } from "zod";

const placementSchema = z.discriminatedUnion("kind", [
  /** Not said yet. The console asks for it when the case is opened. */
  z.object({ kind: z.literal("none") }),
  /** In the ER but not on a bed, e.g. sitting in the waiting area. */
  z.object({ kind: z.literal("waiting") }),
  z.object({ kind: z.literal("bed"), bed: z.string().min(1).max(20) }),
  /** Seen to have left the ER. This, not iMed closing the visit, frees the bed and stops the clocks. */
  z.object({ kind: z.literal("left") }),
]);

const taskSchema = { task: z.string().min(1).max(120), label: z.string().trim().min(1).max(80) };

const ackSchema = z.object({ type: z.literal("ack"), ...taskSchema });
const unackSchema = z.object({ type: z.literal("unack"), ...taskSchema });
/** Empty text clears the plan. */
const planSchema = z.object({ type: z.literal("plan"), text: z.string().trim().max(60) });

/** One line in the log. */
export const caseEventSchema = z.object({
  at: z.iso.datetime({ offset: true }),
  by: z.string(),
  caseId: z.string().min(1),
  op: z.discriminatedUnion("type", [
    z.object({ type: z.literal("place"), placement: placementSchema }),
    ackSchema,
    unackSchema,
    planSchema,
  ]),
});

/** What the console may ask for. */
export const caseCommandSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("place"),
    placement: placementSchema,
    /** Whom the nurse saw on that bed, and what should happen to them. */
    occupant: z
      .object({ id: z.string().min(1), then: z.enum(["swap", "none", "left"]) })
      .optional(),
  }),
  ackSchema,
  unackSchema,
  planSchema,
]);

export type Placement = z.infer<typeof placementSchema>;
export type CaseEvent = z.infer<typeof caseEventSchema>;
export type CaseCommand = z.infer<typeof caseCommandSchema>;

/** Sent to every screen, so it carries no staff names. */
export interface CaseOps {
  placement: Placement;
  plan: { text: string; at: string } | null;
  /** Task key → when somebody took it on. */
  acks: Record<string, string>;
}

export const NO_OPS: CaseOps = { placement: { kind: "none" }, plan: null, acks: {} };

export type CommandResult =
  | { ok: true }
  | { ok: false; reason: "gone" }
  | { ok: false; reason: "unknown_bed" }
  | { ok: false; reason: "occupied"; occupant: { id: string; displayName: string } };

/** Full identity: only for a signed-in charge nurse, one case at a time. */
export interface CaseDetail {
  name: string | null;
  hn: string | null;
  history: Omit<CaseEvent, "caseId">[];
}
