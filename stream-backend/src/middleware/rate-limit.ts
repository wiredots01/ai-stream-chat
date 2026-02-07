import rateLimit from "express-rate-limit";
import { LIMITS } from "@/config/limits";
import { logger } from "@/utils/logger";

export const tokenLimiter = rateLimit({
  windowMs: LIMITS.RATE_LIMIT_WINDOW_MS,
  max: LIMITS.TOKEN_RATE_LIMIT_MAX,
  message: {
    error: "Too many token requests from this IP, please try again later",
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn("Rate limit exceeded for token endpoint", {
      ip: req.ip,
      path: req.path,
    });
    res.status(429).json({
      error: "Too many token requests from this IP, please try again later",
    });
  },
});

export const agentLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: LIMITS.AGENT_RATE_LIMIT_MAX,
  message: {
    error: "Too many agent operations, please try again later",
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn("Rate limit exceeded for agent endpoint", {
      ip: req.ip,
      path: req.path,
    });
    res.status(429).json({
      error: "Too many agent operations, please try again later",
    });
  },
});

export const generalLimiter = rateLimit({
  windowMs: LIMITS.RATE_LIMIT_WINDOW_MS,
  max: LIMITS.RATE_LIMIT_MAX_REQUESTS,
  message: {
    error: "Too many requests from this IP, please try again later",
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn("Rate limit exceeded", {
      ip: req.ip,
      path: req.path,
    });
    res.status(429).json({
      error: "Too many requests from this IP, please try again later",
    });
  },
});
