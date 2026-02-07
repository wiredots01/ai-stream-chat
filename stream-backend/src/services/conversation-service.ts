import { eq, and } from "drizzle-orm";
import { getDatabase, schema } from "@/db";
import { logger } from "@/utils/logger";

export class ConversationService {
  private db = getDatabase();

  async saveConversation(data: {
    id: string;
    channelId: string;
    userId: string;
    title?: string;
  }) {
    if (!this.db) return;

    try {
      await this.db.insert(schema.conversations).values(data).onConflictDoUpdate({
        target: schema.conversations.id,
        set: {
          updatedAt: new Date(),
        },
      });
      logger.debug("Conversation saved", { conversationId: data.id });
    } catch (error) {
      logger.error("Failed to save conversation", {
        error: (error as Error).message,
        conversationId: data.id,
      });
    }
  }

  async saveMessage(data: {
    id: string;
    conversationId: string;
    role: "user" | "assistant";
    content: string;
    metadata?: Record<string, unknown>;
  }) {
    if (!this.db) return;

    try {
      await this.db.insert(schema.messages).values(data);
      logger.debug("Message saved", { messageId: data.id });
    } catch (error) {
      logger.error("Failed to save message", {
        error: (error as Error).message,
        messageId: data.id,
      });
    }
  }

  async updateUsageStats(userId: string, tokensUsed: number, costCents: number) {
    if (!this.db) return;

    try {
      const today = new Date().toISOString().split("T")[0];
      const id = `${userId}-${today}`;

      await this.db
        .insert(schema.usageStats)
        .values({
          id,
          userId,
          date: today,
          totalMessages: 1,
          totalTokens: tokensUsed,
          estimatedCost: costCents,
        })
        .onConflictDoUpdate({
          target: schema.usageStats.id,
          set: {
            totalMessages: (schema.usageStats.totalMessages as any) + 1,
            totalTokens: (schema.usageStats.totalTokens as any) + tokensUsed,
            estimatedCost: (schema.usageStats.estimatedCost as any) + costCents,
            updatedAt: new Date(),
          },
        });

      logger.debug("Usage stats updated", { userId, tokensUsed, costCents });
    } catch (error) {
      logger.error("Failed to update usage stats", {
        error: (error as Error).message,
        userId,
      });
    }
  }

  async getDailyUsage(userId: string): Promise<number> {
    if (!this.db) return 0;

    try {
      const today = new Date().toISOString().split("T")[0];
      const result = await this.db
        .select()
        .from(schema.usageStats)
        .where(and(eq(schema.usageStats.userId, userId), eq(schema.usageStats.date, today)))
        .limit(1);

      return result[0]?.estimatedCost || 0;
    } catch (error) {
      logger.error("Failed to get daily usage", {
        error: (error as Error).message,
        userId,
      });
      return 0;
    }
  }
}

export const conversationService = new ConversationService();
