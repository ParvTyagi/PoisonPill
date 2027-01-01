import { useEffect, useRef, useState } from "react";
import { ChevronDown, Mic, Radio } from "lucide-react";
import { callouts, type StageBrief } from "./engine/stageBrief";

export default function Copilot({
  snapshot,
}: {
  snapshot?: StageBrief | null;
}) {
  const [open, toggle] = useState(true);
  const [busy, loading] = useState(false);
  const [answer, show] = useState<{ brief: string; source: string }>();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    show(undefined);
    loading(false);
    return () => pending.current?.abort();
  }, [snapshot]);
  async function generate() {
    if (!snapshot || busy) return;
    const controller = new AbortController();
    pending.current = controller;
    loading(true);
    const allowed = callouts(snapshot);
    let result = { brief: allowed[0], source: "Template · API unavailable" };
    try {
      const res = await fetch("/api/coach-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(snapshot),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(15000),
        ]),
      });
      if (!res.ok) result.source = "Template · API " + res.status;
      else {
        const json = await res.json();
        if (json.source === "gemini" && allowed.includes(json.brief))
          result = { brief: json.brief, source: "Gemini" };
        else
          result.source =
            "Template · " + (json.reason || "Invalid API response");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError")
        result.source = "Template · API timed out";
    }
    if (!controller.signal.aborted) {
      show(result);
      loading(false);
    }
  }
  return (
    <section className="panel copilot">
      <button
        className="inline"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <Radio size={18} /> AI Stage Copilot <ChevronDown size={16} />
      </button>
      {open && (
        <>
          <div role="status" aria-live="polite">
            {!snapshot ? (
              <span className="muted">
                {snapshot === null ? "Draft complete" : "Analyzing…"}
              </span>
            ) : answer ? (
              <>
                <span>{answer.brief}</span> <small>{answer.source}</small>
              </>
            ) : (
              <span className="muted">
                Two sentences from the current engine line
              </span>
            )}
          </div>
          <button
            className="inline"
            disabled={!snapshot || busy}
            onClick={generate}
          >
            <Mic size={15} />
            {busy ? "Generating…" : "Generate Stage Callout"}
          </button>
        </>
      )}
    </section>
  );
}
