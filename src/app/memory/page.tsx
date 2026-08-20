import Link from "next/link";
import { loadLTM } from "../../core/memory/ltm";
import { listSessionIds, loadSession } from "../../core/memory/stm";
import { loadReport } from "../../core/memory/evaluator";

// Memory lives in JSON files that change between requests — never cache.
export const dynamic = "force-dynamic";

export default function MemoryPage() {
  const ltm = loadLTM();
  const sessions = listSessionIds().map((id) => ({
    id,
    record: loadSession(id),
    report: loadReport(id),
  }));

  return (
    <main className="min-h-screen">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-6 pb-16 pt-6">
        <header className="flex items-baseline justify-between border-b border-line pb-4">
          <h1 className="font-display text-xl font-bold tracking-[0.35em] text-fg">MEMORY</h1>
          <Link
            href="/"
            className="font-display text-[11px] uppercase tracking-[0.25em] text-dim transition-colors hover:text-fg"
          >
            ← RYU
          </Link>
        </header>

        {/* The spine: root essence with promoted nodes hung off a filament.
            Amber is RYU's color — what enters LTM takes it. */}
        <section>
          <h2 className="mb-4 font-display text-[11px] font-medium uppercase tracking-[0.3em] text-faint">
            The soul
          </h2>
          <div className="border border-line border-l-2 border-l-ryu bg-panel p-5">
            <p className="mb-3 font-display text-[10px] uppercase tracking-[0.3em] text-ryu">
              Root · the essence
            </p>
            <p className="whitespace-pre-line text-sm leading-relaxed text-fg">
              {ltm?.root.essence ?? "No long-term memory yet — it seeds on the first session."}
            </p>
          </div>

          {ltm && ltm.nodes.length > 0 ? (
            <div className="ml-5 border-l border-line pl-6">
              {ltm.nodes.map((node) => (
                <div key={node.id} className="relative mt-5">
                  <span className="absolute -left-[25px] top-6 h-px w-6 bg-line" />
                  <div className="border border-line bg-panel p-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-display text-sm font-medium tracking-wide text-ryu">
                        {node.title}
                      </p>
                      <p className="shrink-0 font-mono text-[11px] text-faint">
                        {new Date(node.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-fg">{node.content}</p>
                    <p className="mt-3 text-xs text-faint">
                      why: {node.reason} · from{" "}
                      <Link
                        href={`/memory/${node.originSessionId}`}
                        className="underline decoration-line underline-offset-2 transition-colors hover:text-dim"
                      >
                        {node.originSessionId}
                      </Link>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-faint">
              Nothing carried forward yet. When a session ends, he weighs what happened and keeps what matters.
            </p>
          )}
        </section>

        {/* Session archive: every STM record and its evaluation outcome. */}
        <section>
          <h2 className="mb-4 font-display text-[11px] font-medium uppercase tracking-[0.3em] text-faint">
            Chronicle
          </h2>
          {sessions.length === 0 && <p className="text-sm text-faint">Nothing recorded yet.</p>}
          <div className="flex flex-col">
            {sessions.map(({ id, record, report }) => {
              const promoted = report?.verdicts.filter((v) => v.verdict === "promoted").length ?? 0;
              const discarded = report?.verdicts.filter((v) => v.verdict === "discarded").length ?? 0;
              return (
                <Link
                  key={id}
                  href={`/memory/${id}`}
                  className="flex items-center justify-between gap-4 border-b border-line px-1 py-3 transition-colors first:border-t hover:bg-panel"
                >
                  <div>
                    <p className="font-mono text-sm text-fg">
                      {record ? new Date(record.startedAt).toLocaleString() : id}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-faint">
                      {record?.events.length ?? 0} events
                    </p>
                  </div>
                  <div className="shrink-0 text-right font-display text-[10px] uppercase tracking-[0.2em]">
                    {report ? (
                      report.evaluatedBy === "skipped" ? (
                        <span className="text-faint">silent</span>
                      ) : report.error ? (
                        <span className="text-danger">failed</span>
                      ) : (
                        <span>
                          <span className="text-ryu">{promoted} kept</span>
                          <span className="text-faint"> · {discarded} let go</span>
                        </span>
                      )
                    ) : (
                      <span className="text-dim">unweighed</span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
