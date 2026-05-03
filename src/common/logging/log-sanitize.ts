const SENSITIVE_KEYS = new Set([
  'password',
  'oldpassword',
  'newpassword',
  'refreshtoken',
  'accesstoken',
  'authorization',
  'token',
  'apikey',
  'gemini_api_key',
  'x-goog-api-key',
]);

const REDACTED = '[REDACTED]';

export function sanitizeForLog(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForLog(item));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = REDACTED;
      } else {
        out[k] = sanitizeForLog(v);
      }
    }
    return out;
  }
  return value;
}
