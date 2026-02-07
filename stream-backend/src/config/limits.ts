export const LIMITS = {
  // Message limits
  MAX_MESSAGE_LENGTH: 4000,
  MAX_THREAD_MESSAGES: 50,

  // Token limits (OpenAI)
  MAX_PROMPT_TOKENS: 16000,
  MAX_COMPLETION_TOKENS: 2000,

  // Web search limits
  MAX_WEB_SEARCHES_PER_RUN: 3,
  MAX_WEB_SEARCH_RESULTS: 5,

  // Cost limits (USD)
  DAILY_COST_LIMIT_PER_USER: 10,
  DAILY_COST_LIMIT_TOTAL: 100,

  // Agent limits
  AGENT_INACTIVITY_TIMEOUT: 8 * 60 * 60 * 1000, // 8 hours in milliseconds
  MAX_CONCURRENT_AGENTS: 100,

  // Rate limits
  RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  RATE_LIMIT_MAX_REQUESTS: 100,
  TOKEN_RATE_LIMIT_MAX: 10,
  AGENT_RATE_LIMIT_MAX: 5,

  // Timeouts
  OPENAI_TIMEOUT_MS: 120000, // 2 minutes
  WEB_SEARCH_TIMEOUT_MS: 10000, // 10 seconds
} as const;

export const OPENAI_COSTS = {
  "gpt-4o": {
    input: 0.0025, // per 1K tokens
    output: 0.01, // per 1K tokens
  },
  "gpt-4o-mini": {
    input: 0.00015,
    output: 0.0006,
  },
} as const;
