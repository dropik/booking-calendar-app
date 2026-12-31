/** The actions that RTK Query dispatches when a request starts, succeeds or fails. */
type Phase = "pending" | "fulfilled" | "rejected";

const QUERIES = ["getCurrentUser", "getBookings"];

export function apiAction(endpointName: string, phase: Phase, payload?: unknown, originalArgs?: unknown) {
  const kind = QUERIES.includes(endpointName) ? "Query" : "Mutation";
  return {
    type: `api/execute${kind}/${phase}`,
    payload,
    meta: { requestId: "request", requestStatus: phase, arg: { endpointName, originalArgs } },
  };
}
