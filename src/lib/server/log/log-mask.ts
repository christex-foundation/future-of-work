const SENSITIVE_KEYS = new Set([
  'authorization',
  'clientip',
  'cookie',
  'email',
  'firstname',
  'ip',
  'lastname',
  'name',
  'password',
  'phone',
  'secret',
  'telephone',
  'token',
  'username',
  'wallet',
  'walletaddress',
]);

const STRING_PATTERNS: readonly {
  readonly pattern: RegExp;
  readonly replacement: string;
}[] = [
  {
    pattern: /([?&](?:api_key|apikey)=)[^&#\s]*/gi,
    replacement: '$1[redacted]',
  },
  {
    pattern: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    replacement: '[token]',
  },
  {
    pattern: /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi,
    replacement: 'Bearer [token]',
  },
  {
    pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    replacement: '[email]',
  },
  {
    pattern: /\b0x[a-fA-F0-9]{40}\b/g,
    replacement: '[wallet]',
  },
  {
    pattern: /\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g,
    replacement: '[wallet]',
  },
  {
    pattern: /\b(?:[a-z]{3,8} ){11}(?:(?:[a-z]{3,8} ){12})?[a-z]{3,8}\b/g,
    replacement: '[seed]',
  },
  {
    pattern: /(?<!\w)\+\d{8,15}\b/g,
    replacement: '[phone]',
  },
  {
    pattern:
      /(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|::ffff:(?:\d{1,3}\.){3}\d{1,3}|(?:[0-9a-fA-F]{1,4}:){1,6}(?::[0-9a-fA-F]{0,4}){1,6}|:(?::[0-9a-fA-F]{1,4}){1,7}/g,
    replacement: '[ip]',
  },
  {
    pattern:
      /\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b/g,
    replacement: '[ip]',
  },
];

const MAX_DEPTH = 6;

export function maskLogString(value: string): string {
  let masked = value;
  for (const { pattern, replacement } of STRING_PATTERNS) {
    masked = masked.replace(pattern, replacement);
  }
  return masked;
}

export function maskLogValue(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) {
    return '[truncated]';
  }
  if (typeof value === 'string') {
    return maskLogString(value);
  }
  if (
    value === null ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'undefined'
  ) {
    return value;
  }
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: maskLogString(value.message),
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => maskLogValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const masked: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      masked[key] = SENSITIVE_KEYS.has(key.toLowerCase())
        ? '[redacted]'
        : maskLogValue(nested, depth + 1);
    }
    return masked;
  }
  return maskLogString(String(value));
}
