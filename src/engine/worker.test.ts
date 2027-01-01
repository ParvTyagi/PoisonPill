import { expect, it, vi } from "vitest";
import { aggregate } from "../../scripts/aggregate.ts";
import { createSeries } from "./fearlessState.ts";
import type { Request, Reply } from "./solver.worker.ts";

it("routes worker messages by id, caches the dataset and recovers after errors", async () => {
  const replies: Reply[] = [];
  const scope = {
    postMessage: (r: Reply) => replies.push(structuredClone(r)),
    onmessage: (_: { data: Request }) => {},
  };
  vi.stubGlobal("self", scope);
  try {
    await import("./solver.worker.ts");
    const data = aggregate([]);
    const state = createSeries(data.teams[0].id, data.teams[1].id);
    for (const id of [1, 2, 3])
      scope.onmessage({
        data: structuredClone({ id, state, data: id === 2 ? data : undefined }),
      });
    expect(replies[0]).toMatchObject({
      id: 1,
      error: expect.stringContaining("dataset"),
    });
    expect(replies[1]).toMatchObject({
      id: 2,
      result: { seriesEval: expect.any(Number) },
    });
    expect(replies[2]).toEqual({ ...replies[1], id: 3 });
  } finally {
    vi.unstubAllGlobals();
  }
});
