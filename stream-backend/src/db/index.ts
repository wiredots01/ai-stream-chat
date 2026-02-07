import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/config/env";
import { logger } from "@/utils/logger";
import * as schema from "./schema";

let db: ReturnType<typeof drizzle> | null = null;
let pool: Pool | null = null;

export function getDatabase() {
  if (!env.DATABASE_URL) {
    logger.warn("DATABASE_URL not configured, database features disabled");
    return null;
  }

  if (!db) {
    try {
      pool = new Pool({
        connectionString: env.DATABASE_URL,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 2000,
      });

      pool.on("error", (err) => {
        logger.error("Unexpected database pool error", { error: err.message });
      });

      pool.on("connect", () => {
        logger.info("Database pool connected");
      });

      db = drizzle(pool, { schema });
      logger.info("Database initialized successfully");
    } catch (error) {
      logger.error("Failed to initialize database", {
        error: (error as Error).message,
      });
      return null;
    }
  }

  return db;
}

export async function closeDatabase() {
  if (pool) {
    await pool.end();
    db = null;
    pool = null;
    logger.info("Database connection closed");
  }
}

export { schema };
