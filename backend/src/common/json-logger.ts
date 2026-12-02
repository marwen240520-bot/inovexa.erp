import { ConsoleLogger, LogLevel } from '@nestjs/common';

/**
 * Journaux structurés (une ligne JSON par message) en production : exploitables par Render, Datadog, Loki, Grafana…
 * Hors production, le format lisible de Nest est conservé. Aucune donnée de requête n'est ajoutée ici (pas de corps, pas d'en-têtes).
 */
export class JsonLogger extends ConsoleLogger {
  private emit(level: string, message: unknown, optional: unknown[]) {
    const context = typeof optional[optional.length - 1] === 'string' ? (optional[optional.length - 1] as string) : undefined;
    const extra = context ? optional.slice(0, -1) : optional;
    const line: Record<string, unknown> = {
      time: new Date().toISOString(),
      level,
      context,
      message: typeof message === 'string' ? message : JSON.stringify(message),
    };
    if (extra.length) line.detail = extra.map((e) => (e instanceof Error ? e.stack || e.message : e));
    const out = JSON.stringify(line);
    if (level === 'error' || level === 'warn') process.stderr.write(out + '\n');
    else process.stdout.write(out + '\n');
  }
  log(message: unknown, ...optional: unknown[]) { this.emit('log', message, optional); }
  error(message: unknown, ...optional: unknown[]) { this.emit('error', message, optional); }
  warn(message: unknown, ...optional: unknown[]) { this.emit('warn', message, optional); }
  debug(message: unknown, ...optional: unknown[]) { this.emit('debug', message, optional); }
  verbose(message: unknown, ...optional: unknown[]) { this.emit('verbose', message, optional); }
}

/** Niveaux conservés en production. */
export const PRODUCTION_LOG_LEVELS: LogLevel[] = ['log', 'warn', 'error'];
