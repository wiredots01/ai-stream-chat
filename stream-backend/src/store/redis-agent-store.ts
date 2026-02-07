import Redis from "ioredis";
import { logger } from "@/utils/logger";

export interface AgentData {
  threadId: string;
  assistantId: string;
  lastInteraction: number;
  status: "active" | "inactive";
  userId: string;
  channelId: string;
}

export class RedisAgentStore {
  private redis: Redis;
  private readonly keyPrefix = "agent:";
  private readonly ttl = 8 * 60 * 60; // 8 hours in seconds

  constructor(redisUrl?: string) {
    this.redis = new Redis(redisUrl || process.env.REDIS_URL || "redis://localhost:6379", {
      retryStrategy(times) {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      lazyConnect: false,
    });

    this.redis.on("connect", () => {
      logger.info("Redis connected successfully");
    });

    this.redis.on("error", (error) => {
      logger.error("Redis connection error", { error: error.message });
    });

    this.redis.on("reconnecting", () => {
      logger.warn("Redis reconnecting...");
    });
  }

  private getKey(channelId: string): string {
    return `${this.keyPrefix}${channelId}`;
  }

  async saveAgent(channelId: string, data: Partial<AgentData>): Promise<void> {
    try {
      const key = this.getKey(channelId);
      const agentData = {
        ...data,
        lastInteraction: Date.now(),
      };

      await this.redis.hset(key, agentData as Record<string, string | number>);
      await this.redis.expire(key, this.ttl);

      logger.debug("Agent state saved to Redis", { channelId, key });
    } catch (error) {
      logger.error("Failed to save agent to Redis", {
        channelId,
        error: (error as Error).message,
      });
      throw error;
    }
  }

  async getAgent(channelId: string): Promise<AgentData | null> {
    try {
      const key = this.getKey(channelId);
      const data = await this.redis.hgetall(key);

      if (!data || !data.threadId) {
        return null;
      }

      return {
        threadId: data.threadId,
        assistantId: data.assistantId,
        lastInteraction: parseInt(data.lastInteraction, 10),
        status: data.status as "active" | "inactive",
        userId: data.userId,
        channelId: data.channelId,
      };
    } catch (error) {
      logger.error("Failed to get agent from Redis", {
        channelId,
        error: (error as Error).message,
      });
      return null;
    }
  }

  async updateLastInteraction(channelId: string): Promise<void> {
    try {
      const key = this.getKey(channelId);
      await this.redis.hset(key, "lastInteraction", Date.now());
      await this.redis.expire(key, this.ttl);
    } catch (error) {
      logger.error("Failed to update last interaction", {
        channelId,
        error: (error as Error).message,
      });
    }
  }

  async deleteAgent(channelId: string): Promise<void> {
    try {
      const key = this.getKey(channelId);
      await this.redis.del(key);
      logger.debug("Agent deleted from Redis", { channelId });
    } catch (error) {
      logger.error("Failed to delete agent from Redis", {
        channelId,
        error: (error as Error).message,
      });
    }
  }

  async getAllActiveAgents(): Promise<string[]> {
    try {
      const keys = await this.redis.keys(`${this.keyPrefix}*`);
      return keys.map((key) => key.replace(this.keyPrefix, ""));
    } catch (error) {
      logger.error("Failed to get all agents", {
        error: (error as Error).message,
      });
      return [];
    }
  }

  async getInactiveAgents(inactivityThreshold: number): Promise<string[]> {
    try {
      const allChannels = await this.getAllActiveAgents();
      const inactiveChannels: string[] = [];
      const now = Date.now();

      for (const channelId of allChannels) {
        const agent = await this.getAgent(channelId);
        if (agent && now - agent.lastInteraction > inactivityThreshold) {
          inactiveChannels.push(channelId);
        }
      }

      return inactiveChannels;
    } catch (error) {
      logger.error("Failed to get inactive agents", {
        error: (error as Error).message,
      });
      return [];
    }
  }

  async disconnect(): Promise<void> {
    await this.redis.quit();
    logger.info("Redis disconnected");
  }

  isConnected(): boolean {
    return this.redis.status === "ready";
  }
}
