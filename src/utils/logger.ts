import { randomUUID } from 'node:crypto';
import { HttpRequest, InvocationContext } from '@azure/functions';

export type LogLevel = 'info' | 'warn' | 'error';

export interface StructuredLog {
  timestamp: string;
  level: LogLevel;
  correlationId: string;
  functionName: string;
  message: string;
  meta?: Record<string, unknown>;
}

export function getOrCreateCorrelationId(request: HttpRequest): string {
  const incomingId = request.headers.get('x-correlation-id');
  return incomingId && incomingId.trim().length > 0 ? incomingId.trim() : randomUUID();
}

export function createLogger(context: InvocationContext, correlationId: string) {
  const write = (level: LogLevel, message: string, meta?: Record<string, unknown>) => {
    const payload: StructuredLog = {
      timestamp: new Date().toISOString(),
      level,
      correlationId,
      functionName: context.functionName,
      message,
      ...(meta ? { meta } : {})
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
    error: (message: string, meta?: Record<string, unknown>) => write('error', message, meta)
  };
}
