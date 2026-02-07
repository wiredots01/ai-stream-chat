export type AgentStatus = "connected" | "disconnected" | "connecting";

export interface StartAgentRequest {
  channel_id: string;
  channel_type?: string;
}

export interface StartAgentResponse {
  message: string;
  data: [];
}

export interface StopAgentRequest {
  channel_id: string;
}

export interface StopAgentResponse {
  message: string;
  data: [];
}

export interface AgentStatusResponse {
  status: AgentStatus;
}

export interface TokenRequest {
  userId: string;
}

export interface TokenResponse {
  token: string;
}

export interface HealthResponse {
  status: "ok" | "degraded" | "down";
  timestamp: string;
  uptime: number;
  redis: "connected" | "disconnected";
  database: "connected" | "disabled";
  activeAgents: number;
}

export interface ErrorResponse {
  error: string;
  reason?: string;
  details?: string;
}

export interface AIMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  metadata?: {
    model?: string;
    tokens?: number;
    cost?: number;
    webSearches?: number;
    [key: string]: unknown;
  };
  createdAt: Date;
}

export interface Conversation {
  id: string;
  channelId: string;
  userId: string;
  title?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface UsageStats {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  totalMessages: number;
  totalTokens: number;
  estimatedCostCents: number;
}

export const AI_STATES = {
  THINKING: "AI_STATE_THINKING",
  GENERATING: "AI_STATE_GENERATING",
  EXTERNAL_SOURCES: "AI_STATE_EXTERNAL_SOURCES",
  ERROR: "AI_STATE_ERROR",
} as const;

export type AIState = (typeof AI_STATES)[keyof typeof AI_STATES];
