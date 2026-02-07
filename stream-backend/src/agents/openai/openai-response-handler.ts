import OpenAI from "openai";
import type { AssistantStream } from "openai/lib/AssistantStream";
import type { Channel, Event, MessageResponse, StreamChat } from "stream-chat";
import { env } from "@/config/env";
import { LIMITS, OPENAI_COSTS } from "@/config/limits";
import { logger } from "@/utils/logger";
import { retryWithBackoff } from "@/utils/retry";
import { RedisAgentStore } from "@/store/redis-agent-store";
import { conversationService } from "@/services/conversation-service";
import { webSearchCounter, costTracker } from "@/utils/metrics";

export class OpenAIResponseHandler {
  private message_text = "";
  private chunk_counter = 0;
  private run_id = "";
  private is_done = false;
  private last_update_time = 0;
  private web_search_count = 0;
  private total_tokens_used = 0;

  constructor(
    private readonly openai: OpenAI,
    private readonly openAiThread: OpenAI.Beta.Threads.Thread,
    private readonly assistantStream: AssistantStream,
    private readonly chatClient: StreamChat,
    private readonly channel: Channel,
    private readonly message: MessageResponse,
    private readonly agentStore: RedisAgentStore,
    private readonly onDispose: () => void
  ) {
    this.chatClient.on("ai_indicator.stop", this.handleStopGenerating);
  }

  run = async () => {
    const { cid, id: message_id } = this.message;
    let isCompleted = false;
    let toolOutputs = [];
    let currentStream: AssistantStream = this.assistantStream;

    try {
      while (!isCompleted) {
        for await (const event of currentStream) {
          this.handleStreamEvent(event);

          if (
            event.event === "thread.run.requires_action" &&
            event.data.required_action?.type === "submit_tool_outputs"
          ) {
            this.run_id = event.data.id;

            // Check web search limit
            if (this.web_search_count >= LIMITS.MAX_WEB_SEARCHES_PER_RUN) {
              logger.warn("Web search limit reached for this run", {
                count: this.web_search_count,
                limit: LIMITS.MAX_WEB_SEARCHES_PER_RUN,
              });
              break;
            }

            await this.channel.sendEvent({
              type: "ai_indicator.update",
              ai_state: "AI_STATE_EXTERNAL_SOURCES",
              cid: cid,
              message_id: message_id,
            });

            const toolCalls =
              event.data.required_action.submit_tool_outputs.tool_calls;
            toolOutputs = [];

            for (const toolCall of toolCalls) {
              if (toolCall.function.name === "web_search") {
                try {
                  const args = JSON.parse(toolCall.function.arguments);
                  const searchResult = await this.performWebSearch(args.query);
                  toolOutputs.push({
                    tool_call_id: toolCall.id,
                    output: searchResult,
                  });
                  this.web_search_count++;
                  webSearchCounter.inc({ status: "success" });
                } catch (e) {
                  logger.error(
                    "Error parsing tool arguments or performing web search",
                    {
                      error: (e as Error).message,
                      toolCallId: toolCall.id,
                    }
                  );
                  toolOutputs.push({
                    tool_call_id: toolCall.id,
                    output: JSON.stringify({ error: "failed to call tool" }),
                  });
                  webSearchCounter.inc({ status: "error" });
                }
              }
            }
            // Exit the inner loop to submit tool outputs
            break;
          }

          if (event.event === "thread.run.completed") {
            isCompleted = true;
            this.total_tokens_used = event.data.usage?.total_tokens || 0;
            break; // Exit the inner loop
          }

          if (event.event === "thread.run.failed") {
            isCompleted = true;
            await this.handleError(
              new Error(event.data.last_error?.message ?? "Run failed")
            );
            break; // Exit the inner loop
          }
        }

        if (isCompleted) {
          break; // Exit the while loop
        }

        if (toolOutputs.length > 0) {
          currentStream = this.openai.beta.threads.runs.submitToolOutputsStream(
            this.run_id,
            {
              thread_id: this.openAiThread.id,
              tool_outputs: toolOutputs,
            }
          );
          toolOutputs = []; // Reset tool outputs
        }
      }

      // Track cost and usage
      await this.trackUsageAndCost();
    } catch (error) {
      logger.error("An error occurred during the run", {
        error: (error as Error).message,
        threadId: this.openAiThread.id,
        messageId: message_id,
      });
      await this.handleError(error as Error);
    } finally {
      await this.dispose();
    }
  };

  dispose = async () => {
    if (this.is_done) {
      return;
    }
    this.is_done = true;
    this.chatClient.off("ai_indicator.stop", this.handleStopGenerating);
    this.onDispose();

    logger.debug("Response handler disposed", {
      messageId: this.message.id,
      totalTokens: this.total_tokens_used,
      webSearches: this.web_search_count,
    });
  };

  private readonly handleStopGenerating = async (event: Event) => {
    if (this.is_done || event.message_id !== this.message.id) {
      return;
    }

    logger.info("Stop generating requested", {
      messageId: this.message.id,
      runId: this.run_id,
    });

    if (!this.openai || !this.openAiThread || !this.run_id) {
      return;
    }

    try {
      await this.openai.beta.threads.runs.cancel(this.run_id, {
        thread_id: this.openAiThread.id,
      });
    } catch (e) {
      logger.error("Error cancelling run", {
        error: (e as Error).message,
        runId: this.run_id,
      });
    }

    await this.channel.sendEvent({
      type: "ai_indicator.clear",
      cid: this.message.cid,
      message_id: this.message.id,
    });
    await this.dispose();
  };

  private readonly handleStreamEvent = (
    event: OpenAI.Beta.Assistants.AssistantStreamEvent
  ) => {
    const { cid, id } = this.message;

    if (event.event === "thread.run.created") {
      this.run_id = event.data.id;
      logger.debug("Run created", { runId: this.run_id });
    } else if (event.event === "thread.message.delta") {
      const textDelta = event.data.delta.content?.[0];
      if (textDelta?.type === "text" && textDelta.text) {
        this.message_text += textDelta.text.value || "";
        const now = Date.now();
        if (now - this.last_update_time > 1000) {
          this.chatClient.partialUpdateMessage(id, {
            set: { text: this.message_text },
          });
          this.last_update_time = now;
        }
        this.chunk_counter += 1;
      }
    } else if (event.event === "thread.message.completed") {
      const finalText =
        event.data.content[0].type === "text"
          ? event.data.content[0].text.value
          : this.message_text;

      this.chatClient.partialUpdateMessage(id, {
        set: { text: finalText },
      });

      // Save AI message to database
      conversationService.saveMessage({
        id: this.message.id,
        conversationId: this.openAiThread.id,
        role: "assistant",
        content: finalText,
        metadata: {
          model: "gpt-4o",
          webSearches: this.web_search_count,
        },
      });

      this.channel.sendEvent({
        type: "ai_indicator.clear",
        cid: cid,
        message_id: id,
      });

      logger.debug("Message completed", {
        messageId: id,
        length: finalText.length,
        chunks: this.chunk_counter,
      });
    } else if (event.event === "thread.run.step.created") {
      if (event.data.step_details.type === "message_creation") {
        this.channel.sendEvent({
          type: "ai_indicator.update",
          ai_state: "AI_STATE_GENERATING",
          cid: cid,
          message_id: id,
        });
      }
    }
  };

  private readonly handleError = async (error: Error) => {
    if (this.is_done) {
      return;
    }
    await this.channel.sendEvent({
      type: "ai_indicator.update",
      ai_state: "AI_STATE_ERROR",
      cid: this.message.cid,
      message_id: this.message.id,
    });
    await this.chatClient.partialUpdateMessage(this.message.id, {
      set: {
        text: error.message ?? "Error generating the message",
        message: error.toString(),
      },
    });
    await this.dispose();
  };

  private readonly performWebSearch = async (query: string): Promise<string> => {
    const TAVILY_API_KEY = env.TAVILY_API_KEY;

    if (!TAVILY_API_KEY) {
      logger.warn("Tavily API key not configured");
      return JSON.stringify({
        error: "Web search is not available. API key not configured.",
      });
    }

    logger.info("Performing web search", { query });

    return retryWithBackoff(
      async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(
          () => controller.abort(),
          LIMITS.WEB_SEARCH_TIMEOUT_MS
        );

        try {
          const response = await fetch("https://api.tavily.com/search", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${TAVILY_API_KEY}`,
            },
            body: JSON.stringify({
              query: query,
              search_depth: "advanced",
              max_results: LIMITS.MAX_WEB_SEARCH_RESULTS,
              include_answer: true,
              include_raw_content: false,
            }),
            signal: controller.signal,
          });

          clearTimeout(timeoutId);

          if (!response.ok) {
            const errorText = await response.text();
            logger.error("Tavily search failed", {
              query,
              status: response.status,
              error: errorText,
            });
            throw new Error(`Search failed with status: ${response.status}`);
          }

          const data = await response.json();
          logger.info("Tavily search successful", { query });
          return JSON.stringify(data);
        } finally {
          clearTimeout(timeoutId);
        }
      },
      { maxRetries: 2, initialDelay: 1000 }
    );
  };

  private readonly trackUsageAndCost = async () => {
    if (this.total_tokens_used === 0) return;

    // Estimate cost (GPT-4o pricing)
    const inputTokens = Math.floor(this.total_tokens_used * 0.6); // Rough estimate
    const outputTokens = this.total_tokens_used - inputTokens;

    const inputCost = (inputTokens / 1000) * OPENAI_COSTS["gpt-4o"].input;
    const outputCost = (outputTokens / 1000) * OPENAI_COSTS["gpt-4o"].output;
    const totalCost = inputCost + outputCost;
    const costCents = Math.round(totalCost * 100);

    logger.info("Usage tracked", {
      tokens: this.total_tokens_used,
      costCents,
      webSearches: this.web_search_count,
    });

    // Track metrics
    costTracker.inc({ service: "openai", model: "gpt-4o" }, totalCost);

    // Save to database
    const userId = this.message.user?.id;
    if (userId) {
      await conversationService.updateUsageStats(
        userId,
        this.total_tokens_used,
        costCents
      );
    }
  };
}
