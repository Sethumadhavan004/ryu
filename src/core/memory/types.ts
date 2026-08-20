// Two-tier memory: STM is the complete record of one session (every turn,
// tool call, mode change); LTM is what makes RYU *RYU* — a root essence plus
// nodes an evaluator promoted out of past sessions.

export type STMEvent =
  | { type: "user-turn"; text: string; timestamp: number }
  | { type: "agent-turn"; text: string; timestamp: number }
  | {
      type: "tool-call";
      name: string;
      arguments: Record<string, unknown>;
      result: string;
      timestamp: number;
    }
  | { type: "mode-changed"; mode: string | null; timestamp: number }
  | { type: "error"; message: string; timestamp: number };

export interface SessionRecord {
  id: string;
  startedAt: number;
  endedAt?: number;
  events: STMEvent[];
}

/** One promoted memory: a durable fact/preference/lesson RYU carries forward. */
export interface LTMNode {
  id: string;
  title: string;
  content: string;
  /** The evaluator's justification for promotion — shown in the frontend. */
  reason: string;
  originSessionId: string;
  createdAt: number;
}

export interface LTMStore {
  /** The core identity: what makes RYU different from an off-the-shelf LLM. */
  root: { essence: string; updatedAt: number };
  nodes: LTMNode[];
}

export interface EvaluationVerdict {
  summary: string;
  verdict: "promoted" | "discarded";
  reason: string;
}

/** Outcome of one post-session STM→LTM evaluation pass. */
export interface EvaluationReport {
  sessionId: string;
  evaluatedAt: number;
  /** Provider/model that served the evaluation, or "skipped"/"failed". */
  evaluatedBy: string;
  verdicts: EvaluationVerdict[];
  error?: string;
}
