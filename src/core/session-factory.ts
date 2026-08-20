import { SessionOrchestrator } from "./orchestrator/session";
import { SarvamSTT, SarvamTTS } from "./speech/sarvam";
import { IntelligenceRouter } from "./intelligence/router";
import { PROVIDER_REGISTRY } from "./intelligence/providers.config";
import { SarvamLLMProvider } from "./intelligence/providers/sarvam-llm";
import { AgentCore } from "./agent/agent-core";
import { ToolRegistry } from "./tools/registry";
import { ModeManager } from "./modes/manager";
import { timeTool, calculatorTool, modeTools } from "./tools/base-tools";
import { SessionMemory } from "./memory/stm";
import { LongTermMemory } from "./memory/ltm";
import { evaluateSession } from "./memory/evaluator";
import type { ServerEvent } from "./types";

export interface RyuSession {
  session: SessionOrchestrator;
  /** Close STM and run the STM→LTM evaluation pass. Idempotent. */
  finalize: () => Promise<void>;
}

/** Wire up one full RYU session: speech + router + agent + memory + modes. */
export function createSession(emit: (event: ServerEvent) => void): RyuSession {
  const sarvamKey = process.env.SARVAM_API_KEY_1 ?? process.env.SARVAM_API_KEY_2;
  if (!sarvamKey) throw new Error("SARVAM_API_KEY_1 (or _2) missing from .env");

  const router = new IntelligenceRouter(PROVIDER_REGISTRY);
  router.registerProvider(new SarvamLLMProvider());

  const ltm = new LongTermMemory();
  const stm = new SessionMemory();

  // Mode changes and errors flow through emit anyway — tap them into STM so
  // the session record really is everything that happened.
  const recordingEmit = (event: ServerEvent) => {
    if (event.type === "mode-changed") {
      stm.add({ type: "mode-changed", mode: event.mode, timestamp: Date.now() });
    } else if (event.type === "error") {
      stm.add({ type: "error", message: event.message, timestamp: Date.now() });
    }
    emit(event);
  };

  const tools = new ToolRegistry();
  const modes = new ModeManager(tools, recordingEmit);
  tools.register(timeTool());
  tools.register(calculatorTool());
  for (const tool of modeTools(modes)) tools.register(tool);

  const agent = new AgentCore(router, tools, modes, ltm, stm);
  // Speech uses key 1, chat rotates both keys via the router — spreads the
  // per-key 60 rpm budget.
  const session = new SessionOrchestrator(
    new SarvamSTT(sarvamKey), new SarvamTTS(sarvamKey), agent, modes, recordingEmit,
  );

  let finalized = false;
  const finalize = async () => {
    if (finalized) return;
    finalized = true;
    const record = stm.end();
    try {
      await evaluateSession(record, ltm, router);
    } catch (error) {
      console.error("[memory] evaluation failed:", error);
    }
  };

  return { session, finalize };
}
