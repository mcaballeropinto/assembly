import { describe, expect, test } from "bun:test"
import type { ApiStateResponse } from "./api"
import { optimisticallyDismissErrors, optimisticallyUndismissErrors } from "./mutations"

function state(): ApiStateResponse {
  return {
    lines: [{
      name: "demo",
      path: "/tmp/demo",
      status: "running",
      startedAt: "2026-01-01T00:00:00.000Z",
      state: {
        line: "demo",
        sequence: [],
        lineQueue: { inbox: 0, done: 0, error: 2, errorActive: 1, review: 0 },
        held: [], sections: {}, activity: [], completed: [],
        errors: [{ fileName: "active.json" }],
        banner_errors: [{ fileName: "active.json" }],
        errors_meta: { total_active: 1, in_banner: 1, oldest_in_banner_age_ms: 0, max_banner_age_ms: 1 },
        errorsDismissed: [{ fileName: "hidden.json", dismissed_at: "earlier" }],
        timestamp: "2026-01-01T00:00:00.000Z",
      },
    }],
    totals: { lines: 1, linesRunning: 1, linesErrored: 0, totalInbox: 0, totalDone: 0, totalErrors: 1, totalReview: 0, totalCostUsd: 0, totalThroughput1h: 0, totalThroughput24h: 0 },
    timestamp: "2026-01-01T00:00:00.000Z",
    version: "test",
  }
}

describe("optimistic dashboard mutations", () => {
  test("moves dismissed errors and recalculates counters", () => {
    const next = optimisticallyDismissErrors(state(), "demo", ["active.json"], "now")
    expect(next.lines[0]?.state?.errors).toEqual([])
    expect(next.lines[0]?.state?.errorsDismissed[0]).toMatchObject({ fileName: "active.json", dismissed_at: "now" })
    expect(next.lines[0]?.state?.lineQueue.errorActive).toBe(0)
    expect(next.lines[0]?.state?.banner_errors).toEqual([])
    expect(next.totals.totalErrors).toBe(0)
  })

  test("restores errors and recalculates counters", () => {
    const next = optimisticallyUndismissErrors(state(), "demo", ["hidden.json"])
    expect(next.lines[0]?.state?.errors[0]).toMatchObject({ fileName: "hidden.json" })
    expect(next.lines[0]?.state?.errorsDismissed).toEqual([])
    expect(next.lines[0]?.state?.lineQueue.errorActive).toBe(2)
    expect(next.totals.totalErrors).toBe(2)
  })
})
