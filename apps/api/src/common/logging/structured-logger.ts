/**
 * Veyora Structured Logger
 * JSON-lines logging for production observability (no extra dependencies).
 * Correlation IDs and request context enrichments are added in later phases
 * via AsyncLocalStorage once the request pipeline is complete.
 */

import { ConsoleLogger, type LoggerService } from '@nestjs/common';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  context?: string;
  message: unknown;
  stack?: string;
  [key: string]: unknown;
}

export class StructuredLogger extends ConsoleLogger implements LoggerService {
  private emit(level: LogLevel, message: unknown, context?: string, stack?: string): void {
    const entry: StructuredLogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
    };
    if (context) entry.context = context;
    if (stack) entry.stack = stack;
    // ConsoleLogger handles formatting for TTY humans; we always emit JSON lines
    // so log shippers can parse them uniformly.
    process.stdout.write(`${JSON.stringify(entry)}\n`);
  }

  log(message: unknown, context?: string): void {
    this.emit('info', message, context);
  }

  error(message: unknown, stack?: string, context?: string): void {
    this.emit('error', message, context, stack);
  }

  warn(message: unknown, context?: string): void {
    this.emit('warn', message, context);
  }

  debug(message: unknown, context?: string): void {
    if (process.env['NODE_ENV'] === 'production') return;
    this.emit('debug', message, context);
  }

  verbose(message: unknown, context?: string): void {
    this.debug(message, context);
  }
}
