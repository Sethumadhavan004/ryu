import { join } from "node:path";
import type { IntelligenceRouter } from "../intelligence/router";
import type { SessionRecord, STMEvent, EvaluationReport, EvaluationVerdict } from "./types";
import type { LongTermMemory } from "./ltm";
import { REPORTS_DIR, writeJson, readJson, listJsonIds } from "./store";

// The evaluator can afford to be wordier than a spoken reply, but it's still
// producing a handful of JSON verdicts, not prose.
const MAX_EVAL_TOKENS = 800;

const EVALUATOR_PROMPT = `You are the memory evaluator for RYU, a voice assistant.
You are given the full log of one finished session. Decide what, if anything,
deserves promotion into RYU's long-term memory — durable facts that should
shape EVERY future session.

Promote: user preferences and corrections (names, pronunciations, phrasing),
stable facts about the user or their world, lessons about what RYU did wrong
or should do differently. Discard: one-off questions and answers, tool
results that only mattered in the moment, small talk.

Do not re-promote anything already covered by the existing memory titles.

Reply with ONLY a JSON object, no prose:
{"verdicts": [{"summary": "<what was observed>", "verdict": "promoted" | "discarded",
"reason": "<why>", "title": "<short label, promoted only>", "content": "<the durable fact, promoted only>"}]}
An empty session or one with nothing durable gets {"verdicts": []}.`;

/**
 * The STM→LTM promotion pass, run once when a session ends. Appends promoted
 * nodes to LTM and writes a full report (promoted AND discarded, with
 * reasons) for the frontend to render.
 */
export async function evaluateSession(
  session: SessionRecord,
  ltm: LongTermMemory,
  router: IntelligenceRouter,
): Promise<EvaluationReport> {
  const report = await runEvaluation(session, ltm, router);
  writeJson(join(REPORTS_DIR, `${session.id}.json`), report);
  return report;
}

async function runEvaluation(
  session: SessionRecord,
  ltm: LongTermMemory,
  router: IntelligenceRouter,
): Promise<EvaluationReport> {
  const base = { sessionId: session.id, evaluatedAt: Date.now() };
  if (!session.events.some((e) => e.type === "user-turn")) {
    return { ...base, evaluatedBy: "skipped", verdicts: [] };
  }

  const titles = ltm.nodeTitles();
  const userContent = [
    titles.length > 0 ? `Existing memory titles:\n${titles.map((t) => `- ${t}`).join("\n")}` : "Existing memory: empty.",
    `Session log:\n${session.events.map(renderEvent).join("\n")}`,
  ].join("\n\n");

  try {
    const response = await router.chat({
      lane: "batch",
      messages: [
        { role: "system", content: EVALUATOR_PROMPT },
        { role: "user", content: userContent },
      ],
      maxTokens: MAX_EVAL_TOKENS,
    });

    const verdicts = parseVerdicts(response.text);
    ltm.append(
      verdicts
        .filter((v) => v.verdict === "promoted" && v.title && v.content)
        .map((v) => ({
          title: v.title as string,
          content: v.content as string,
          reason: v.reason,
          originSessionId: session.id,
        })),
    );
    return {
      ...base,
      evaluatedBy: `${response.servedBy.provider}/${response.servedBy.model}`,
      verdicts: verdicts.map(({ summary, verdict, reason }) => ({ summary, verdict, reason })),
    };
  } catch (error) {
    return {
      ...base,
      evaluatedBy: "failed",
      verdicts: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function renderEvent(event: STMEvent): string {
  const at = new Date(event.timestamp).toISOString().slice(11, 19);
  switch (event.type) {
    case "user-turn":
      return `[${at}] user: ${event.text}`;
    case "agent-turn":
      return `[${at}] ryu: ${event.text}`;
    case "tool-call":
      return `[${at}] tool ${event.name}(${JSON.stringify(event.arguments)}) -> ${event.result}`;
    case "mode-changed":
      return `[${at}] mode: ${event.mode ?? "none"}`;
    case "error":
      return `[${at}] error: ${event.message}`;
  }
}

type RawVerdict = EvaluationVerdict & { title?: string; content?: string };

/** Tolerant parse: models wrap JSON in prose/fences more often than not. */
function parseVerdicts(text: string): RawVerdict[] {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return [];
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as { verdicts?: unknown };
    if (!Array.isArray(parsed.verdicts)) return [];
    return parsed.verdicts.filter(
      (v): v is RawVerdict =>
        typeof v === "object" && v !== null &&
        typeof (v as RawVerdict).summary === "string" &&
        ((v as RawVerdict).verdict === "promoted" || (v as RawVerdict).verdict === "discarded") &&
        typeof (v as RawVerdict).reason === "string",
    );
  } catch {
    return [];
  }
}

export function loadReport(sessionId: string): EvaluationReport | null {
  return readJson<EvaluationReport>(join(REPORTS_DIR, `${sessionId}.json`));
}

export function listReportIds(): string[] {
  return listJsonIds(REPORTS_DIR);
}
