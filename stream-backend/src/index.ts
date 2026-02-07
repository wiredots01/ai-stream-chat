import cors from "cors";
import "dotenv/config";
import express from "express";
import { createAgent } from "./agents/create-agents";
import { AgentPlatform, AIAgent } from "./agents/types";
import { serverClient } from "./server-client";
import { env } from "./config/env";
import { LIMITS } from "./config/limits";
import { logger } from "./utils/logger";
import { RedisAgentStore } from "./store/redis-agent-store";
import { corsConfig } from "./middleware/cors";
import { tokenLimiter, agentLimiter, generalLimiter } from "./middleware/rate-limit";
import { requestLogger } from "./middleware/request-logger";
import { register, activeAgents } from "./utils/metrics";
import { getDatabase, closeDatabase } from "./db";

const app = express();
app.use(express.json());

// Apply middleware
app.use(corsConfig);
app.use(requestLogger);
app.use(generalLimiter);

// Initialize Redis
const agentStore = new RedisAgentStore(env.REDIS_URL);

// Initialize database (optional)
const db = getDatabase();
if (db) {
  logger.info("Database features enabled");
} else {
  logger.warn("Database features disabled (DATABASE_URL not configured)");
}

// Map to store the AI Agent instances
// [user_id string]: AI Agent
const aiAgentCache = new Map<string, AIAgent>();
const pendingAiAgents = new Set<string>();

// Periodically check for inactive AI agents and dispose of them
const inactivityCheckInterval = setInterval(async () => {
  try {
    const inactiveChannels = await agentStore.getInactiveAgents(
      LIMITS.AGENT_INACTIVITY_TIMEOUT
    );

    for (const channelId of inactiveChannels) {
      const userId = `ai-bot-${channelId.replace(/[!]/g, "")}`;
      const aiAgent = aiAgentCache.get(userId);

      if (aiAgent) {
        logger.info("Disposing AI Agent due to inactivity", {
          userId,
          channelId,
        });
        await disposeAiAgent(aiAgent);
        aiAgentCache.delete(userId);
        activeAgents.dec();
      }
    }
  } catch (error) {
    logger.error("Error during inactivity check", {
      error: (error as Error).message,
    });
  }
}, 5000);

// Health check endpoint
app.get("/health", (req, res) => {
  const health = {
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    redis: agentStore.isConnected() ? "connected" : "disconnected",
    database: db ? "connected" : "disabled",
    activeAgents: aiAgentCache.size,
  };

  const statusCode = agentStore.isConnected() ? 200 : 503;
  res.status(statusCode).json(health);
});

// Metrics endpoint (Prometheus format)
app.get("/metrics", async (req, res) => {
  try {
    res.set("Content-Type", register.contentType);
    const metrics = await register.metrics();
    res.end(metrics);
  } catch (error) {
    logger.error("Error generating metrics", {
      error: (error as Error).message,
    });
    res.status(500).end();
  }
});

app.get("/", (req, res) => {
  res.json({
    message: "AI Development Assistant Server",
    version: "2.0.0",
    activeAgents: aiAgentCache.size,
    environment: env.NODE_ENV,
  });
});

/**
 * Handle the request to start the AI Agent
 */
app.post("/start-ai-agent", agentLimiter, async (req, res) => {
  const { channel_id, channel_type = "messaging" } = req.body;
  logger.info("Start AI agent request", { channelId: channel_id });

  // Validation
  if (!channel_id) {
    res.status(400).json({ error: "Missing required field: channel_id" });
    return;
  }

  // Check agent limit
  if (aiAgentCache.size >= LIMITS.MAX_CONCURRENT_AGENTS) {
    logger.warn("Maximum concurrent agents reached", {
      current: aiAgentCache.size,
      limit: LIMITS.MAX_CONCURRENT_AGENTS,
    });
    res.status(429).json({
      error: "Maximum concurrent agents limit reached. Please try again later.",
    });
    return;
  }

  const user_id = `ai-bot-${channel_id.replace(/[!]/g, "")}`;

  try {
    // Prevent multiple agents from being created for the same channel simultaneously
    if (!aiAgentCache.has(user_id) && !pendingAiAgents.has(user_id)) {
      logger.info("Creating new agent", { userId: user_id });
      pendingAiAgents.add(user_id);

      await serverClient.upsertUser({
        id: user_id,
        name: "AI Development Assistant",
      });

      const channel = serverClient.channel(channel_type, channel_id);
      await channel.addMembers([user_id]);

      const agent = await createAgent(
        user_id,
        AgentPlatform.OPENAI,
        channel_type,
        channel_id,
        agentStore
      );

      await agent.init();

      // Final check to prevent race conditions
      if (aiAgentCache.has(user_id)) {
        logger.warn("Agent already exists, disposing duplicate", { userId: user_id });
        await agent.dispose();
      } else {
        aiAgentCache.set(user_id, agent);
        activeAgents.inc();
        logger.info("Agent started successfully", { userId: user_id });
      }
    } else {
      logger.info("Agent already started or pending", { userId: user_id });
    }

    res.json({ message: "AI Agent started", data: [] });
  } catch (error) {
    const errorMessage = (error as Error).message;
    logger.error("Failed to start AI Agent", {
      error: errorMessage,
      userId: user_id,
      channelId: channel_id,
    });
    res.status(500).json({
      error: "Failed to start AI Agent",
      reason: errorMessage,
    });
  } finally {
    pendingAiAgents.delete(user_id);
  }
});

/**
 * Handle the request to stop the AI Agent
 */
app.post("/stop-ai-agent", agentLimiter, async (req, res) => {
  const { channel_id } = req.body;
  logger.info("Stop AI agent request", { channelId: channel_id });

  if (!channel_id) {
    res.status(400).json({ error: "Missing required field: channel_id" });
    return;
  }

  const user_id = `ai-bot-${channel_id.replace(/[!]/g, "")}`;

  try {
    const aiAgent = aiAgentCache.get(user_id);
    if (aiAgent) {
      logger.info("Disposing agent", { userId: user_id });
      await disposeAiAgent(aiAgent);
      aiAgentCache.delete(user_id);
      activeAgents.dec();
    } else {
      logger.warn("Agent not found in cache", { userId: user_id });
    }
    res.json({ message: "AI Agent stopped", data: [] });
  } catch (error) {
    const errorMessage = (error as Error).message;
    logger.error("Failed to stop AI Agent", {
      error: errorMessage,
      userId: user_id,
    });
    res.status(500).json({
      error: "Failed to stop AI Agent",
      reason: errorMessage,
    });
  }
});

app.get("/agent-status", (req, res) => {
  const { channel_id } = req.query;

  if (!channel_id || typeof channel_id !== "string") {
    return res.status(400).json({ error: "Missing channel_id parameter" });
  }

  const user_id = `ai-bot-${channel_id.replace(/[!]/g, "")}`;
  logger.debug("Agent status check", { userId: user_id, channelId: channel_id });

  if (aiAgentCache.has(user_id)) {
    res.json({ status: "connected" });
  } else if (pendingAiAgents.has(user_id)) {
    res.json({ status: "connecting" });
  } else {
    res.json({ status: "disconnected" });
  }
});

// Token provider endpoint - generates secure tokens
app.post("/token", tokenLimiter, async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({
        error: "userId is required",
      });
    }

    // Create token with expiration (1 hour) and issued at time for security
    const issuedAt = Math.floor(Date.now() / 1000);
    const expiration = issuedAt + 60 * 60; // 1 hour from now

    const token = serverClient.createToken(userId, expiration, issuedAt);

    logger.debug("Token generated", { userId });
    res.json({ token });
  } catch (error) {
    logger.error("Error generating token", {
      error: (error as Error).message,
    });
    res.status(500).json({
      error: "Failed to generate token",
    });
  }
});

async function disposeAiAgent(aiAgent: AIAgent) {
  await aiAgent.dispose();
  if (!aiAgent.user) {
    return;
  }
  await serverClient.deleteUser(aiAgent.user.id, {
    hard_delete: true,
  });
}

// Graceful shutdown
async function gracefulShutdown(signal: string) {
  logger.info(`${signal} received, starting graceful shutdown...`);

  clearInterval(inactivityCheckInterval);

  // Stop accepting new requests
  server.close(async () => {
    logger.info("HTTP server closed");

    // Dispose all agents
    logger.info(`Disposing ${aiAgentCache.size} active agents...`);
    const disposePromises = Array.from(aiAgentCache.values()).map(
      (agent) => disposeAiAgent(agent).catch((err) =>
        logger.error("Error disposing agent", { error: err.message })
      )
    );
    await Promise.all(disposePromises);
    aiAgentCache.clear();

    // Close Redis connection
    await agentStore.disconnect();

    // Close database connection
    await closeDatabase();

    logger.info("Graceful shutdown completed");
    process.exit(0);
  });

  // Force shutdown after 30 seconds
  setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 30000);
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

// Handle uncaught exceptions
process.on("uncaughtException", (error) => {
  logger.error("Uncaught exception", {
    error: error.message,
    stack: error.stack,
  });
  gracefulShutdown("uncaughtException");
});

process.on("unhandledRejection", (reason, promise) => {
  logger.error("Unhandled rejection", {
    reason,
    promise,
  });
});

// Start the Express server
const port = env.PORT || 3000;
const server = app.listen(port, () => {
  logger.info(`🚀 Server is running on http://localhost:${port}`, {
    environment: env.NODE_ENV,
    port,
  });
  logger.info("System initialized", {
    redis: agentStore.isConnected() ? "✅ Connected" : "❌ Disconnected",
    database: db ? "✅ Enabled" : "⚠️  Disabled",
  });
});
