import type { ChatMessage } from "../intelligence/types";
import type { IntelligenceRouter } from "../intelligence/router";
import type { ToolRegistry } from "../tools/registry";
import type { ModeManager } from "../modes/manager";
import type { SessionMemory } from "../memory/stm";
import type { LongTermMemory } from "../memory/ltm";

const MAX_TOOL_ROUNDS = 8;

// Output cap doubles as a TTS spend cap (~87% of session cost observed).
// Loosened from 200 while RYU finds his voice — tighten again if credits bleed.
const MAX_OUTPUT_TOKENS = 500;

/**
 * The agentic loop: transcript in -> context assembly -> LLM (with current
 * tool schemas) -> execute tool calls in parallel -> repeat until the model
 * produces a spoken answer. Tokens stream out via `onToken` so TTS can start
 * on the first sentence.
 *
 * History keeps FULL turns — tool calls and results included — so later
 * turns can reference what tools actually returned, not just what RYU said
 * about them. Everything is mirrored into STM for the post-session evaluator.
 */
export class AgentCore {
  private history: ChatMessage[] = [];

  constructor(
    private router: IntelligenceRouter,
    private tools: ToolRegistry,
    private modes: ModeManager,
    private ltm: LongTermMemory,
    private stm: SessionMemory,
  ) {}

  async respond(userText: string, onToken: (token: string) => void): Promise<string> {
    this.history.push({ role: "user", content: userText });
    this.stm.add({ type: "user-turn", text: userText, timestamp: Date.now() });

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const hasTools = this.tools.schemas().length > 0;
      const response = await this.router.chat(
        {
          lane: hasTools ? "tools" : "conversation",
          messages: [{ role: "system", content: this.systemPrompt() }, ...this.history],
          tools: hasTools ? this.tools.schemas() : undefined,
          maxTokens: MAX_OUTPUT_TOKENS,
        },
        onToken,
      );

      if (response.toolCalls.length === 0) {
        this.history.push({ role: "assistant", content: response.text });
        this.stm.add({ type: "agent-turn", text: response.text, timestamp: Date.now() });
        return response.text;
      }

      this.history.push({ role: "assistant", content: response.text, toolCalls: response.toolCalls });
      // All tool calls from one turn run in parallel — 20 tool calls should
      // cost ~3-5 LLM round-trips, not 20.
      const results = await Promise.all(
        response.toolCalls.map(async (call) => ({
          call,
          result: await this.executeTool(call.name, call.arguments),
        })),
      );
      for (const { call, result } of results) {
        this.history.push({ role: "tool", content: result, toolCallId: call.id });
        this.stm.add({
          type: "tool-call",
          name: call.name,
          arguments: call.arguments,
          result,
          timestamp: Date.now(),
        });
      }
    }
    return "I hit my tool budget for this request. Could you narrow it down?";
  }

  private async executeTool(name: string, args: Record<string, unknown>): Promise<string> {
    const tool = this.tools.get(name);
    if (!tool) return `Unknown tool: ${name}`;
    try {
      return await tool.execute(args);
    } catch (error) {
      return `Tool ${name} failed: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  private systemPrompt(): string {
    const base = this.ltm.composeSystemPrompt();
    const overlay = this.modes.activeMode()?.systemPromptOverlay;
    return overlay ? `${base}\n\n${overlay}` : base;
  }
}
