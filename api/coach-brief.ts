import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import { GoogleGenAI } from "@google/genai";
import portraits from "../src/portraits.json" with { type: "json" };
import { callouts, type StageBrief } from "../src/engine/stageBrief.ts";

const champ = z
  .string()
  .max(40)
  .refine((name) => Object.hasOwn(portraits, name));
const game = z.number().int().min(1).max(5);
const delta = z.number().min(-100).max(100);
export const schema = z
  .strictObject({
    currentGame: game,
    lockedChampions: z.array(champ).max(40),
    topMove: z.strictObject({
      champion: champ,
      side: z.enum(["blue", "red"]),
      action: z.enum(["pick", "ban"]),
    }),
    trap: z
      .strictObject({
        champion: champ,
        game,
        drop: z.number().positive().max(1),
      })
      .nullable(),
    poolCollapseDeltas: z.strictObject({ blue: delta, red: delta }),
  })
  .refine(({ currentGame, lockedChampions, topMove, trap }) => {
    const locked = new Set(lockedChampions);
    return (
      locked.size === lockedChampions.length &&
      locked.size === 10 * (currentGame - 1) &&
      !locked.has(topMove.champion) &&
      (!trap ||
        (trap.game >= 3 &&
          trap.game > currentGame &&
          trap.champion !== topMove.champion &&
          !locked.has(trap.champion)))
    );
  });

export async function briefFor(input: StageBrief) {
  const options = callouts(input);
  const fallback = { brief: options[0], source: "template" };
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return fallback;
  try {
    // Only send fixed words and placeholders. No GRID records or user text.
    const samples = callouts({
      currentGame: 1,
      lockedChampions: [],
      topMove: { ...input.topMove, champion: "MOVE" },
      trap: input.trap ? { champion: "BAIT", drop: 0.01, game: 3 } : null,
      poolCollapseDeltas: { blue: 1, red: 1 },
    });
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-3.1-flash-lite",
      contents:
        "Choose the clearest two-sentence LoL stage instruction for a coach under time pressure. Prefer immediate action and concise language. All numbers and names are placeholders. Return the zero-based option index only. " +
        JSON.stringify(samples),
      config: {
        abortSignal: AbortSignal.timeout(2000),
        httpOptions: { timeout: 2000 },
        temperature: 0,
        responseMimeType: "application/json",
        responseJsonSchema: { type: "integer", enum: [0, 1, 2] },
      },
    });
    const index = JSON.parse(response.text ?? "");
    if (Number.isInteger(index) && index >= 0 && index < options.length)
      return { brief: options[index], source: "gemini" };
  } catch {
    /* Timeouts, quota errors and malformed responses all use local wording. */
  }
  return fallback;
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  const send = (code: number, data: unknown) => {
    res.statusCode = code;
    res.end(JSON.stringify(data));
  };
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return send(405, { error: "POST required" });
  }
  if (
    req.headers["content-type"]?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    return send(415, { error: "JSON required" });
  const limit = 4096;
  if (Number(req.headers["content-length"]) > limit)
    return send(413, { error: "Payload too large" });
  let input;
  try {
    let body = req.body;
    if (body === undefined) {
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (Buffer.byteLength(raw) > limit)
          return send(413, { error: "Payload too large" });
      }
      body = JSON.parse(raw);
    }
    input = schema.safeParse(body);
  } catch {
    return send(400, { error: "Invalid JSON" });
  }
  if (!input.success) return send(400, { error: "Invalid engine snapshot" });
  send(200, await briefFor(input.data));
}
