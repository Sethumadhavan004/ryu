import Link from "next/link";
import { notFound } from "next/navigation";
import { loadSession } from "../../../core/memory/stm";
import { loadReport } from "../../../core/memory/evaluator";
import type { STMEvent } from "../../../core/memory/types";

export const dynamic = "force-dynamic";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Ids are ISO timestamps with :/. flattened to dashes — reject anything
  // else so a crafted URL can't walk the filesystem.
  if (!/^[0-9TZ-]+$/.test(id)) notFound();
  const record = loadSession(id);
  if (!record) notFound();
  const report = loadReport(id);

  return (
    <main className="min-h-screen">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-6 pb-16 pt-6">
        <header className="flex items-baseline justify-between border-b border-line pb-4">
          <div>
            <h1 className="font-display text-lg font-bold uppercase tracking-[0.25em] text-fg">
              Session
            </h1>
            <p className="mt-1 font-mono text-[11px] text-faint">
              {new Date(record.startedAt).toLocaleString()} · {record.events.length} events
              {record.endedAt && ` · ${Math.round((record.endedAt - record.startedAt) / 60000)} min`}
            </p>
          </div>
          <Link
            href="/memory"
            className="font-display text-[11px] uppercase tracking-[0.25em] text-dim transition-colors hover:text-fg"
          >
            ← Memory
          </Link>
        </header>

        {/* What the evaluator concluded about this session. */}
        <section>
          <h2 className="mb-4 font-display text-[11px] font-medium uppercase tracking-[0.3em] text-faint">
            The weighing
          </h2>
          {!report && <p className="text-sm text-dim">Not yet weighed.</p>}
          {report?.error && <p className="text-sm text-danger">The weighing failed: {report.error}</p>}
          {report && !report.error && report.verdicts.length === 0 && (
            <p className="text-sm text-faint">
              {report.evaluatedBy === "skipped"
                ? "Nothing to weigh — no one spoke to him."
                : `Nothing worth keeping (weighed by ${report.evaluatedBy}).`}
            </p>
          )}
          <div className="flex flex-col gap-2">
            {report?.verdicts.map((verdict, i) => (
              <div
                key={i}
                className={`border bg-panel p-4 text-sm ${
                  verdict.verdict === "promoted"
                    ? "border-line border-l-2 border-l-ryu"
                    : "border-line"
                }`}
              >
                <p className="flex items-baseline justify-between gap-3">
                  <span className="text-fg">{verdict.summary}</span>
                  <span
                    className={`shrink-0 font-display text-[10px] uppercase tracking-[0.2em] ${
                      verdict.verdict === "promoted" ? "text-ryu" : "text-faint"
                    }`}
                  >
                    {verdict.verdict === "promoted" ? "kept" : "let go"}
                  </span>
                </p>
                <p className="mt-2 text-xs text-faint">{verdict.reason}</p>
              </div>
            ))}
          </div>
        </section>

        {/* The raw STM timeline: everything that happened, in order. */}
        <section>
          <h2 className="mb-4 font-display text-[11px] font-medium uppercase tracking-[0.3em] text-faint">
            The record
          </h2>
          <div className="flex flex-col gap-3 border border-line bg-panel p-5">
            {record.events.map((event, i) => (
              <TimelineEvent key={i} event={event} />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}

const EVENT_STYLE: Record<STMEvent["type"], { bar: string; label: string; who: string }> = {
  "user-turn": { bar: "border-user/50", label: "text-user", who: "you" },
  "agent-turn": { bar: "border-ryu/50", label: "text-ryu", who: "ryu" },
  "tool-call": { bar: "border-tool/50", label: "text-tool", who: "tool" },
  "mode-changed": { bar: "border-line", label: "text-dim", who: "mode" },
  error: { bar: "border-danger/50", label: "text-danger", who: "error" },
};

function TimelineEvent({ event }: { event: STMEvent }) {
  const style = EVENT_STYLE[event.type];
  const body = (() => {
    switch (event.type) {
      case "user-turn":
      case "agent-turn":
        return <p className="text-sm leading-relaxed text-fg">{event.text}</p>;
      case "tool-call":
        return (
          <p className="font-mono text-xs leading-relaxed text-tool">
            {event.name}({JSON.stringify(event.arguments)}) → {event.result}
          </p>
        );
      case "mode-changed":
        return <p className="text-sm text-dim">{event.mode ?? "deactivated"}</p>;
      case "error":
        return <p className="text-sm text-danger">{event.message}</p>;
    }
  })();

  return (
    <div className={`border-l-2 pl-3 ${style.bar}`}>
      <p className="flex items-baseline gap-3">
        <span className={`font-display text-[10px] uppercase tracking-[0.25em] ${style.label}`}>
          {style.who}
        </span>
        <span className="font-mono text-[10px] text-faint">
          {new Date(event.timestamp).toLocaleTimeString()}
        </span>
      </p>
      {body}
    </div>
  );
}
