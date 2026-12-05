import { maskLogString, maskLogValue } from './log-mask';
import { acceptedRequestId } from '@/lib/request-id';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

type RequestIdReader = () => string | null;

type LogGlobals = typeof globalThis & {
  __fowRequestId?: RequestIdReader;
};

const logGlobals = globalThis as LogGlobals;

function currentRequestId(): string | null {
  const reader = logGlobals.__fowRequestId;
  if (reader === undefined) {
    return null;
  }
  try {
    return acceptedRequestId(reader());
  } catch {
    return null;
  }
}

function appEnv(): string {
  const value = process.env.APP_ENV?.trim();
  if (value === undefined || value.length === 0) {
    return 'unset';
  }
  return value;
}

function gitSha(): string | undefined {
  const value = process.env.GIT_SHA?.trim();
  if (value === undefined || value.length === 0) {
    return undefined;
  }
  return value;
}

function messageText(message: unknown): string {
  if (typeof message === 'string') {
    return maskLogString(message);
  }
  if (message instanceof Error) {
    return maskLogString(message.message);
  }
  try {
    return JSON.stringify(maskLogValue(message)) ?? 'null';
  } catch {
    return '[unserializable]';
  }
}

function writeLine(level: LogLevel, line: string): void {
  const encoded = `${line}\n`;
  try {
    const stream =
      level === 'warn' || level === 'error' ? process.stderr : process.stdout;
    if (typeof stream?.write === 'function') {
      stream.write(encoded);
      return;
    }
  } catch {}
  if (level === 'warn' || level === 'error') {
    console.error(line);
    return;
  }
  console.log(line);
}

function write(
  level: LogLevel,
  message: unknown,
  rest: readonly unknown[],
): void {
  const line: Record<string, unknown> = {
    time: new Date().toISOString(),
    level,
    msg: messageText(message),
    requestId: currentRequestId(),
    env: appEnv(),
  };
  const sha = gitSha();
  if (sha !== undefined) {
    line.sha = sha;
  }
  if (rest.length === 1) {
    line.data = maskLogValue(rest[0]);
  } else if (rest.length > 1) {
    line.data = maskLogValue(rest);
  }
  try {
    writeLine(level, JSON.stringify(line));
  } catch {
    writeLine(
      level,
      JSON.stringify({
        time: line.time,
        level,
        msg: '[unserializable]',
        requestId: line.requestId,
        env: line.env,
      }),
    );
  }
}

const debug = (message: unknown, ...rest: unknown[]): void => {
  write('debug', message, rest);
};

const info = (message: unknown, ...rest: unknown[]): void => {
  write('info', message, rest);
};

const warn = (message: unknown, ...rest: unknown[]): void => {
  write('warn', message, rest);
};

const error = (message: unknown, ...rest: unknown[]): void => {
  write('error', message, rest);
};

const logger = { debug, info, warn, error };

export default logger;
