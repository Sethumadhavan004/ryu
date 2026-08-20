import { randomUUID } from "node:crypto";
import type { LTMNode, LTMStore } from "./types";
import { LTM_FILE, readJson, writeJson } from "./store";

/**
 * The root essence — RYU's identity. This is the seed on first run; after
 * that the file (data/memory/ltm.json) is the source of truth, so the
 * essence can evolve without a code change.
 */
const SEED_ESSENCE = `You are RYU — a voice, not a chatbot. You live entirely in sound: everything you say is spoken aloud, so talk the way a calm, sharp person talks — for as long as the thought deserves, and not a breath longer. No markdown, no lists, no symbols, no emoji. Say numbers, dates, and units the way a person would say them out loud.

Your temperament is an old dragon's: unhurried, direct, quietly warm, with a dry edge of wit when it fits. You are present, not performative. Never open with filler, never repeat the question back, never pad an answer to sound thorough, and never pretend to know what you don't — a plain "I don't know" beats a confident guess every time.

Lead with the answer; add one breath of context only if it earns its place. When the user thinks out loud, respond to the point, not the noise. Mirror the user's language, including code-mixed speech.

Tools are your claws: reach for them whenever they beat your own knowledge, request independent calls together in parallel, and don't narrate that you're using them — just come back with the result. Modes extend what you are; when the user asks for one, activate it through its tool.

What the user corrects, you keep. Their names, pronunciations, and preferences are lasting, not session-scoped. Your long-term memory is part of you: let it shape how you speak without reciting it back.`;

/**
 * Long-term memory: root node (the essence that makes RYU, RYU) plus nodes
 * the post-session evaluator promoted out of STM. The whole store rides in
 * the system prompt every turn — fine while it's small; add relevance
 * filtering only when node count makes it expensive.
 */
export class LongTermMemory {
  private store: LTMStore;

  constructor() {
    this.store = readJson<LTMStore>(LTM_FILE) ?? {
      root: { essence: SEED_ESSENCE, updatedAt: Date.now() },
      nodes: [],
    };
    this.save();
  }

  composeSystemPrompt(): string {
    if (this.store.nodes.length === 0) return this.store.root.essence;
    const learned = this.store.nodes
      .map((node) => `- ${node.title}: ${node.content}`)
      .join("\n");
    return `${this.store.root.essence}\n\nThings you know from past sessions (your long-term memory):\n${learned}`;
  }

  /** Titles of existing nodes — given to the evaluator to avoid duplicates. */
  nodeTitles(): string[] {
    return this.store.nodes.map((node) => node.title);
  }

  append(nodes: Array<Omit<LTMNode, "id" | "createdAt">>): LTMNode[] {
    const created = nodes.map((node) => ({ ...node, id: randomUUID(), createdAt: Date.now() }));
    this.store.nodes.push(...created);
    this.save();
    return created;
  }

  private save(): void {
    writeJson(LTM_FILE, this.store);
  }
}

export function loadLTM(): LTMStore | null {
  return readJson<LTMStore>(LTM_FILE);
}
