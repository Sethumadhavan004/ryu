import { join } from "node:path";
import type { SessionRecord, STMEvent } from "./types";
import { SESSIONS_DIR, writeJson, readJson, listJsonIds } from "./store";

/**
 * Short-term memory: the complete record of one session, from the moment RYU
 * is called upon to the moment the connection is cut. Deliberately stores
 * EVERYTHING (turns, tool calls + outputs, mode changes, errors) — the
 * evaluator decides afterwards what deserves to outlive the session.
 *
 * Write-through on every event: sessions are small and a crash mid-session
 * should still leave a complete record on disk.
 */
export class SessionMemory {
  private record: SessionRecord;

  constructor() {
    const startedAt = Date.now();
    // Sortable, filesystem-safe id: 2026-08-20T14-03-22-511Z
    const id = new Date(startedAt).toISOString().replace(/[:.]/g, "-");
    this.record = { id, startedAt, events: [] };
    this.save();
  }

  get id(): string {
    return this.record.id;
  }

  add(event: STMEvent): void {
    this.record.events.push(event);
    this.save();
  }

  end(): SessionRecord {
    this.record.endedAt = Date.now();
    this.save();
    return this.record;
  }

  private save(): void {
    writeJson(join(SESSIONS_DIR, `${this.record.id}.json`), this.record);
  }
}

export function loadSession(id: string): SessionRecord | null {
  return readJson<SessionRecord>(join(SESSIONS_DIR, `${id}.json`));
}

export function listSessionIds(): string[] {
  return listJsonIds(SESSIONS_DIR);
}
