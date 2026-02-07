import { pgTable, text, timestamp, jsonb, index, integer } from "drizzle-orm/pg-core";

export const conversations = pgTable(
  "conversations",
  {
    id: text("id").primaryKey(),
    channelId: text("channel_id").notNull(),
    userId: text("user_id").notNull(),
    title: text("title"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    channelIdx: index("conversation_channel_idx").on(table.channelId),
    userIdx: index("conversation_user_idx").on(table.userId),
    createdIdx: index("conversation_created_idx").on(table.createdAt),
  })
);

export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id")
      .references(() => conversations.id, { onDelete: "cascade" })
      .notNull(),
    role: text("role").$type<"user" | "assistant">().notNull(),
    content: text("content").notNull(),
    metadata: jsonb("metadata").$type<{
      model?: string;
      tokens?: number;
      cost?: number;
      webSearches?: number;
      [key: string]: unknown;
    }>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    convIdx: index("message_conversation_idx").on(table.conversationId),
    createdIdx: index("message_created_idx").on(table.createdAt),
    roleIdx: index("message_role_idx").on(table.role),
  })
);

export const usageStats = pgTable(
  "usage_stats",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    date: text("date").notNull(), // YYYY-MM-DD format
    totalMessages: integer("total_messages").default(0).notNull(),
    totalTokens: integer("total_tokens").default(0).notNull(),
    estimatedCost: integer("estimated_cost_cents").default(0).notNull(), // Cost in cents
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    userDateIdx: index("usage_user_date_idx").on(table.userId, table.date),
    dateIdx: index("usage_date_idx").on(table.date),
  })
);
