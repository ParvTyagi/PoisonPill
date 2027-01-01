import { solve } from "./poisonPillSearch.ts";
import type { FearlessState } from "./fearlessState.ts";
import type { Dataset } from "./poolCollapse.ts";

export type Request = { id: number; state: FearlessState; data?: Dataset };
export type Reply =
  | { id: number; result: ReturnType<typeof solve> }
  | { id: number; error: string };
let dataset: Dataset | undefined;
self.onmessage = ({ data }: { data: Request }) => {
  const { id, state } = data;
  try {
    if (data.data) dataset = data.data;
    if (!dataset) throw Error("Provide dataset on first request");
    self.postMessage({
      id,
      result: solve(state, dataset, true),
    } satisfies Reply);
  } catch (error) {
    self.postMessage({ id, error: String(error) } satisfies Reply);
  }
};
