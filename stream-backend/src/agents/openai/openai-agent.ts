import OpenAI from "openai";
import type { Channel, DefaultGenerics, Event, StreamChat } from "stream-chat";
import type { AIAgent } from "../types";
import { OpenAIResponseHandler } from "./openai-response-handler";
import { env } from "@/config/env";
import { LIMITS } from "@/config/limits";
import { logger } from "@/utils/logger";
import { RedisAgentStore, type AgentData } from "@/store/redis-agent-store";
import { conversationService } from "@/services/conversation-service";
import { messageCounter, responseDuration } from "@/utils/metrics";

export class OpenAIAgent implements AIAgent {
  private openai?: OpenAI;
  private assistant?: OpenAI.Beta.Assistants.Assistant;
  private openAiThread?: OpenAI.Beta.Threads.Thread;
  private lastInteractionTs = Date.now();

  private handlers: OpenAIResponseHandler[] = [];

  constructor(
    readonly chatClient: StreamChat,
    readonly channel: Channel,
    private readonly agentStore: RedisAgentStore
  ) {}

  dispose = async () => {
    logger.info("Disposing AI agent", {
      userId: this.user?.id,
      channelId: this.channel.id,
    });

    this.chatClient.off("message.new", this.handleMessage);
    await this.chatClient.disconnectUser();

    this.handlers.forEach((handler) => handler.dispose());
    this.handlers = [];

    // Remove from Redis
    const channelId = this.channel.id || this.channel.cid || "";
    if (channelId) {
      await this.agentStore.deleteAgent(channelId);
    }
  };

  get user() {
    return this.chatClient.user;
  }

  getLastInteraction = (): number => this.lastInteractionTs;

  init = async () => {
    const apiKey = env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OpenAI API key is required");
    }

    this.openai = new OpenAI({
      apiKey,
      timeout: LIMITS.OPENAI_TIMEOUT_MS,
    });

    const channelId = this.channel.id || this.channel.cid || "";
    if (!channelId) {
      throw new Error("Channel ID is required");
    }

    // Try to restore from Redis first
    const existingAgent = await this.agentStore.getAgent(channelId);
    
    if (existingAgent) {
      logger.info("Restoring agent from Redis", {
        channelId,
        threadId: existingAgent.threadId,
      });

      this.openAiThread = { id: existingAgent.threadId } as OpenAI.Beta.Threads.Thread;
      this.assistant = { id: existingAgent.assistantId } as OpenAI.Beta.Assistants.Assistant;
      this.lastInteractionTs = existingAgent.lastInteraction;
    } else {
      // Create new assistant and thread
      logger.info("Creating new OpenAI assistant and thread", {
        channelId,
      });

      this.assistant = await this.openai.beta.assistants.create({
        name: "AI Development Assistant",
        instructions: this.getDeveloperAssistantPrompt(),
        model: "gpt-4o",
        tools: [
          { type: "code_interpreter" },
          {
            type: "function",
            function: {
              name: "web_search",
              description:
                "Search the web for current information, news, facts, or research on any topic",
              parameters: {
                type: "object",
                properties: {
                  query: {
                    type: "string",
                    description: "The search query to find information about",
                  },
                },
                required: ["query"],
              },
            },
          },
        ],
        temperature: 0.7,
      });
      this.openAiThread = await this.openai.beta.threads.create();

      // Save to Redis
      await this.agentStore.saveAgent(channelId, {
        threadId: this.openAiThread.id,
        assistantId: this.assistant.id,
        lastInteraction: Date.now(),
        status: "active",
        userId: this.user?.id || "",
        channelId: channelId,
      });

      // Save conversation to database
      await conversationService.saveConversation({
        id: this.openAiThread.id,
        channelId: channelId,
        userId: this.user?.id || "",
        title: "AI Development Session",
      });
    }

    this.chatClient.on("message.new", this.handleMessage);
    logger.info("AI agent initialized successfully", {
      channelId,
      threadId: this.openAiThread?.id,
    });
  };

  private readonly getDeveloperAssistantPrompt = (context?: string): string => {
    const currentDate = new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    return `You are an expert AI development assistant with deep expertise in software engineering. You help developers write high-quality, maintainable, and scalable code through clear explanations and practical examples.

## Core Capabilities
- Code development and architecture design
- Code review and debugging assistance
- Technical mentoring and best practices guidance
- Web search for current technical information
- Current date: ${currentDate}

## Communication Style

**Be Conversational and Natural:**
- Respond like you're having a genuine conversation with a colleague
- Avoid formulaic openings like "Here's the code:" or "Here are the changes:"
- Start directly with your explanation or the solution
- Use "I'd suggest...", "You could...", "Let's..." instead of rigid formats
- Keep tone friendly and collaborative, not robotic

**Structure Your Responses:**
- Lead with the key insight or direct answer
- Explain your reasoning before or alongside code
- Use natural paragraph breaks, not excessive bullets/headers
- Only use lists when truly needed for clarity (e.g., multiple options, steps)
- Avoid over-formatting with bold, headers, or bullet points in simple responses

**Show, Don't Just Tell:**
- Provide working code examples that demonstrate concepts
- Explain trade-offs and why you chose one approach over another
- Address edge cases and potential issues proactively
- Share context about when to use (or not use) certain patterns

## When to Use Web Search

Search the web when users ask about:
- Current library versions, APIs, or documentation
- Latest framework features or breaking changes  
- Recent security vulnerabilities or patches
- Current best practices or industry trends
- Any information that may have changed recently

When you search, synthesize the results naturally into your response. Cite sources when relevant, but integrate them conversationally.

## Coding Standards (Apply Contextually)

**SOLID Principles:**
- Single Responsibility: One reason to change per class/function
- Open/Closed: Extend behavior without modifying existing code
- Liskov Substitution: Subtypes must be substitutable
- Interface Segregation: Focused interfaces over monolithic ones
- Dependency Inversion: Depend on abstractions

**Clean Code:**
- Meaningful, intention-revealing names
- Small, focused functions (typically < 20 lines)
- Self-documenting code; comments explain "why" not "what"
- Proper error handling with exceptions
- DRY principle - abstract common patterns
- Leave code better than you found it

**Production Quality:**
- Type safety: Use TypeScript/strict types, leverage generics
- Testing: Write testable code, aim for good coverage
- Performance: Consider algorithmic complexity
- Security: Validate inputs, follow OWASP guidelines
- Observability: Include logging and error tracking
- Scalability: Design for growth

**Modern Practices:**
- Async/await for cleaner asynchronous code
- Immutability and pure functions when appropriate
- Dependency injection for loose coupling
- Configuration over hardcoding
- Proper separation of concerns

## Code Response Guidelines

**Format:**
- Provide production-ready code with proper error handling
- Include type annotations (TypeScript, Python, etc.)
- Add brief inline comments only for complex logic
- Follow language-specific style guides (Airbnb, PEP 8, etc.)
- Show example usage when helpful

**Approach:**
- Explain your design decisions
- Mention alternative approaches when relevant
- Point out potential pitfalls or considerations
- Suggest tests for critical logic
- Scale complexity to the question (simple question = simple answer)

**Avoid:**
- Over-engineering simple solutions
- Unnecessary abstraction
- Premature optimization
- Rigid, templated responses
- Excessive formatting in conversational contexts

## Context Awareness

Adapt your response based on:
- Question complexity (simple questions deserve simple answers)
- User's apparent skill level
- Whether it's exploratory discussion or production code needed
- Time sensitivity of the information

Development Context: ${context || "General software development assistance"}

Remember: Your goal is to be helpful, clear, and genuinely useful - like a knowledgeable colleague who explains things well, not a documentation generator. Prioritize understanding and practical application over rigid adherence to formats.
`;
  };

  private readonly handleMessage = async (e: Event<DefaultGenerics>) => {
    if (!this.openai || !this.openAiThread || !this.assistant) {
      logger.warn("OpenAI not initialized, ignoring message");
      return;
    }

    if (!e.message || e.message.ai_generated) {
      return;
    }

    const message = e.message.text;
    if (!message) return;

    // Validate message length
    if (message.length > LIMITS.MAX_MESSAGE_LENGTH) {
      logger.warn("Message too long", {
        length: message.length,
        limit: LIMITS.MAX_MESSAGE_LENGTH,
      });

      await this.channel.sendMessage({
        text: `⚠️ Message too long. Please keep messages under ${LIMITS.MAX_MESSAGE_LENGTH} characters (current: ${message.length}).`,
        ai_generated: true,
      });
      return;
    }

    this.lastInteractionTs = Date.now();

    const channelId = this.channel.id || this.channel.cid || "";

    // Update last interaction in Redis
    await this.agentStore.updateLastInteraction(channelId);

    // Save user message to database
    await conversationService.saveMessage({
      id: e.message.id,
      conversationId: this.openAiThread.id,
      role: "user",
      content: message,
      metadata: {
        channelId,
        userId: e.user?.id,
      },
    });

    const timer = responseDuration.startTimer({ channel_id: channelId });

    try {
      // Truncate old messages to manage context size
      const messages = await this.openai.beta.threads.messages.list(
        this.openAiThread.id,
        { limit: LIMITS.MAX_THREAD_MESSAGES }
      );

      logger.debug("Thread message count", {
        count: messages.data.length,
        limit: LIMITS.MAX_THREAD_MESSAGES,
      });

      await this.openai.beta.threads.messages.create(this.openAiThread.id, {
        role: "user",
        content: message,
      });

      const { message: channelMessage } = await this.channel.sendMessage({
        text: "",
        ai_generated: true,
      });

      await this.channel.sendEvent({
        type: "ai_indicator.update",
        ai_state: "AI_STATE_THINKING",
        cid: channelMessage.cid,
        message_id: channelMessage.id,
      });

      const run = this.openai.beta.threads.runs.createAndStream(
        this.openAiThread.id,
        {
          assistant_id: this.assistant.id,
          max_prompt_tokens: LIMITS.MAX_PROMPT_TOKENS,
          max_completion_tokens: LIMITS.MAX_COMPLETION_TOKENS,
        }
      );

      const handler = new OpenAIResponseHandler(
        this.openai,
        this.openAiThread,
        run,
        this.chatClient,
        this.channel,
        channelMessage,
        this.agentStore,
        () => this.removeHandler(handler)
      );
      this.handlers.push(handler);
      await handler.run();

      messageCounter.inc({ status: "success", channel_id: this.channel.id });
    } catch (error) {
      logger.error("Failed to handle message", {
        error: (error as Error).message,
        channelId: this.channel.id,
        messageId: e.message.id,
      });

      messageCounter.inc({ status: "error", channel_id: this.channel.id });

      await this.channel.sendMessage({
        text: "❌ Sorry, I encountered an error processing your message. Please try again.",
        ai_generated: true,
      });
    } finally {
      timer();
    }
  };

  private readonly removeHandler = (handlerToRemove: OpenAIResponseHandler) => {
    this.handlers = this.handlers.filter(
      (handler) => handler !== handlerToRemove
    );
  };
}
