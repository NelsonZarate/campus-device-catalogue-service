import { randomUUID } from 'crypto';
import { HttpRequest, InvocationContext } from '@azure/functions';

/**
 * Supported log level for structured logging.
 */
export type LogLevel = 'info' | 'warn' | 'error';

/**
 * Structured log format for consistent logging across the application.
 */
export interface StructuredLog {
  timestamp: string;
  level: LogLevel;
  correlationId: string;
  functionName: string;
  message: string;
  meta?: Record<string, unknown>;
}

/**
 * Extracts or generates a correlation ID for request tracing.
 * Propagates x-correlation-id header or generates a new UUID.
 * @param request - Incoming HTTP request.
 * @returns Correlation ID from header or new UUID.
 */
export function getOrCreateCorrelationId(request: HttpRequest): string {
  const incomingId = request.headers.get('x-correlation-id');
  return incomingId && incomingId.trim().length > 0 ? incomingId.trim() : randomUUID();
}

/**
 * Creates a structured logger instance with correlation ID propagation.
 * Used by Presentation HTTP Triggers to log request context.
 * @param context - Azure Functions invocation context.
 * @param correlationId - Unique request identifier for tracing.
 * @returns Logger object with info, warn, and error methods.
 */
export function createLogger(context: InvocationContext, correlationId: string) {
  const write = (level: LogLevel, message: string, meta?: Record<string, unknown>) => {
    const payload: StructuredLog = {
      timestamp: new Date().toISOString(),
      level,
      correlationId,
      functionName: context.functionName,
      message,
      ...(meta ? { meta } : {}),
    };

    const serialized = JSON.stringify(payload);

    if (level === 'error') {
      context.error(serialized);
    } else if (level === 'warn') {
      context.warn(serialized);
    } else {
      context.log(serialized);
    }
  };

  return {
    info: (message: string, meta?: Record<string, unknown>) => write('info', message, meta),
    warn: (message: string, meta?: Record<string, unknown>) => write('warn', message, meta),
    error: (message: string, meta?: Record<string, unknown>) => write('error', message, meta),
  };
}
