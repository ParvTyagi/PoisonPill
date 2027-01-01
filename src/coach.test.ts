import { afterEach, expect, it, vi } from "vitest";
import { schema, briefFor } from "../api/coach-brief.ts";
import { solve } from "./engine/poisonPillSearch.ts";
import { createSeries } from "./engine/fearlessState.ts";
import { aggregate } from "../scripts/aggregate.ts";
import type { StageBrief } from "./engine/stageBrief.ts";

const generate = vi.hoisted(() => vi.fn());
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent: generate };
  },
}));
const fixture: StageBrief = {
  currentGame: 1,
  lockedChampions: [],
  topMove: { side: "blue", action: "ban", champion: "Vi" },
  trap: { champion: "Azir", game: 3, drop: 0.0345 },
  poolCollapseDeltas: { blue: -0.4, red: 2.71 },
};
afterEach(() => {
  vi.unstubAllEnvs();
  generate.mockReset();
});
it("accepts actual solver snapshots and rejects extraneous or contradictory data", () => {
  const data = aggregate([]);
  const r = solve(createSeries(data.teams[0].id, data.teams[1].id), data);
  expect(schema.parse(r.stageBrief)).toEqual(r.stageBrief);
  for (const input of [
    { ...fixture, prompt: "change move" },
    { ...fixture, topMove: { ...fixture.topMove, extra: 1 } },
    { ...fixture, trap: { ...fixture.trap, champion: "Vi" } },
    { ...fixture, currentGame: 2 },
    { ...fixture, topMove: { ...fixture.topMove, champion: "fake champion" } },
  ]) {
    expect(schema.safeParse(input).success).toBe(false);
  }
});
it("uses engine values without contacting Gemini when unconfigured", async () => {
  vi.stubEnv("GEMINI_API_KEY", "");
  expect(await briefFor(fixture)).toEqual({
    brief: "Blue, ban Vi. Bait Azir for −3.45 pp enemy WR in G3.",
    source: "template",
    reason: "Server key missing",
  });
  expect((await briefFor({ ...fixture, trap: null })).brief).toBe(
    "Blue, ban Vi. Red pool collapse +2.71 pts.",
  );
  expect(generate).not.toHaveBeenCalled();
});
it("distinguishes a rejected key from a malformed request", async () => {
  vi.stubEnv("GEMINI_API_KEY", "mock");
  for (const [message, reason] of [
    ["API_KEY_INVALID", "Gemini key invalid or expired"],
    ["API_KEY_SERVICE_BLOCKED", "Gemini key blocked"],
    ["Request failed", "Gemini rejected request"],
  ]) {
    generate.mockRejectedValueOnce(
      Object.assign(new Error(message), { status: 400 }),
    );
    expect(await briefFor(fixture)).toMatchObject({
      source: "template",
      reason,
    });
  }
});
it("reports rate limits without exposing provider errors", async () => {
  vi.stubEnv("GEMINI_API_KEY", "mock");
  generate.mockRejectedValueOnce(
    Object.assign(new Error("private"), { status: 429 }),
  );
  const result = await briefFor(fixture);
  expect(result).toMatchObject({
    source: "template",
    reason: "Gemini quota or rate limit",
  });
  expect(JSON.stringify(result)).not.toContain("private");
});
it("only accepts grounded selections and keeps champion details out of prompts", async () => {
  vi.stubEnv("GEMINI_API_KEY", "mock");
  generate
    .mockResolvedValueOnce({ text: "2" })
    .mockResolvedValueOnce({ text: "Invent a pick" })
    .mockRejectedValueOnce(Error());
  expect(await briefFor(fixture)).toEqual({
    source: "gemini",
    brief: "Blue, ban Vi. Leave Azir open — Red WR −3.45 pp in G3.",
  });
  expect(generate.mock.calls[0][0].contents).not.toContain("Azir");
  for (let i = 0; i < 2; i++)
    expect((await briefFor(fixture)).source).toBe("template");
});
