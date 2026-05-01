type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LOG_COLORS = {
  debug: '\x1b[36m',  // cyan
  info: '\x1b[32m',   // green
  warn: '\x1b[33m',   // yellow
  error: '\x1b[31m',  // red
} as const;

const RESET = '\x1b[0m';

let currentLevel: LogLevel = 'info';

/**
 * 设置日志级别
 */
export function setLogLevel(level: LogLevel): void {
  currentLevel = level;
}

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

function shouldLog(level: LogLevel): boolean {
  return LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[currentLevel];
}

function formatMessage(level: LogLevel, message: string): string {
  const color = LOG_COLORS[level];
  const timestamp = new Date().toISOString();
  return `${color}[${level.toUpperCase()}]${RESET} ${timestamp} ${message}`;
}

/**
 * 输出 debug 级别日志
 */
export function debug(message: string): void {
  if (shouldLog('debug')) {
    console.log(formatMessage('debug', message));
  }
}

/**
 * 输出 info 级别日志
 */
export function info(message: string): void {
  if (shouldLog('info')) {
    console.log(formatMessage('info', message));
  }
}

/**
 * 输出 warn 级别日志
 */
export function warn(message: string): void {
  if (shouldLog('warn')) {
    console.warn(formatMessage('warn', message));
  }
}

/**
 * 输出 error 级别日志
 */
export function error(message: string): void {
  if (shouldLog('error')) {
    console.error(formatMessage('error', message));
  }
}

/**
 * 创建带前缀的 logger
 */
export function createLogger(prefix: string) {
  return {
    debug: (msg: string) => debug(`[${prefix}] ${msg}`),
    info: (msg: string) => info(`[${prefix}] ${msg}`),
    warn: (msg: string) => warn(`[${prefix}] ${msg}`),
    error: (msg: string) => error(`[${prefix}] ${msg}`),
  };
}