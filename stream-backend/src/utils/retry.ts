import { logger } from "./logger";

export class HTTPError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "HTTPError";
  }
}

interface RetryOptions {
  maxRetries?: number;
  initialDelay?: number;
  maxDelay?: number;
  backoffFactor?: number;
  retryableStatuses?: number[];
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxRetries = 3,
    initialDelay = 1000,
    maxDelay = 30000,
    backoffFactor = 2,
    retryableStatuses = [408, 429, 500, 502, 503, 504],
  } = options;

  let lastError: Error;
  let delay = initialDelay;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;

      if (attempt === maxRetries) {
        logger.error("Max retries reached", {
          error: lastError.message,
          attempts: attempt + 1,
        });
        break;
      }

      // Don't retry on client errors (4xx) except for specific cases
      if (error instanceof HTTPError) {
        if (!retryableStatuses.includes(error.status)) {
          logger.warn("Non-retryable HTTP error", {
            status: error.status,
            message: error.message,
          });
          throw error;
        }
      }

      logger.warn(`Attempt ${attempt + 1} failed, retrying in ${delay}ms...`, {
        error: lastError.message,
        attempt: attempt + 1,
        maxRetries,
      });

      await sleep(delay);
      delay = Math.min(delay * backoffFactor, maxDelay);
    }
  }

  throw lastError!;
}
