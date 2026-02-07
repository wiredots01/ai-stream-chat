import { Request, Response, NextFunction } from "express";
import { logger } from "@/utils/logger";
import { apiRequestCounter } from "@/utils/metrics";

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();

  // Log when response finishes
  res.on("finish", () => {
    const duration = Date.now() - start;
    const { method, originalUrl, ip } = req;
    const { statusCode } = res;

    // Increment metrics
    apiRequestCounter.inc({
      method,
      endpoint: originalUrl.split("?")[0],
      status: statusCode,
    });

    // Log based on status code
    const logLevel = statusCode >= 500 ? "error" : statusCode >= 400 ? "warn" : "info";

    logger[logLevel]("HTTP Request", {
      method,
      url: originalUrl,
      statusCode,
      duration: `${duration}ms`,
      ip,
      userAgent: req.get("user-agent"),
    });
  });

  next();
}
