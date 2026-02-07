import promClient from "prom-client";

// Create a Registry
export const register = new promClient.Registry();

// Add default metrics (CPU, memory, etc.)
promClient.collectDefaultMetrics({ register });

// Custom metrics
export const messageCounter = new promClient.Counter({
  name: "ai_messages_total",
  help: "Total AI messages generated",
  labelNames: ["status", "channel_id"],
  registers: [register],
});

export const responseDuration = new promClient.Histogram({
  name: "ai_response_duration_seconds",
  help: "AI response generation duration in seconds",
  labelNames: ["channel_id"],
  buckets: [1, 5, 10, 30, 60, 120],
  registers: [register],
});

export const activeAgents = new promClient.Gauge({
  name: "ai_active_agents",
  help: "Number of active AI agents",
  registers: [register],
});

export const webSearchCounter = new promClient.Counter({
  name: "ai_web_searches_total",
  help: "Total web searches performed",
  labelNames: ["status"],
  registers: [register],
});

export const apiRequestCounter = new promClient.Counter({
  name: "api_requests_total",
  help: "Total API requests",
  labelNames: ["method", "endpoint", "status"],
  registers: [register],
});

export const costTracker = new promClient.Counter({
  name: "ai_cost_estimate_dollars",
  help: "Estimated AI costs in dollars",
  labelNames: ["service", "model"],
  registers: [register],
});
