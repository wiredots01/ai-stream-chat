import cors from "cors";
import { env } from "@/config/env";
import { logger } from "@/utils/logger";

// Define allowed origins based on environment
const getAllowedOrigins = (): string[] => {
  if (env.NODE_ENV === "production") {
    // In production, read from environment variable or use defaults
    const originsEnv = process.env.ALLOWED_ORIGINS;
    return originsEnv ? originsEnv.split(",") : ["https://yourdomain.com"];
  }

  // Development origins
  return [
    "http://localhost:5173",
    "http://localhost:3000",
    "http://localhost:4173",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:3000",
  ];
};

const allowedOrigins = getAllowedOrigins();

export const corsConfig = cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) {
      return callback(null, true);
    }

    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      logger.warn("CORS blocked request from unauthorized origin", { origin });
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  exposedHeaders: ["X-RateLimit-Limit", "X-RateLimit-Remaining"],
  maxAge: 86400, // 24 hours
});
