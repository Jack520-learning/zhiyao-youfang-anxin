import { getAppLocale, tr } from "./i18n";

const DEFAULT_ERROR_FALLBACK = "操作没有完成，请稍后重试。";

function readStructuredError(value: unknown, depth = 0): string {
  if (depth > 3 || value == null) return "";
  if (typeof value === "string") {
    const clean = value.trim();
    if (!clean) return "";
    if (/^[\{\[]/.test(clean)) {
      try {
        return readStructuredError(JSON.parse(clean), depth + 1);
      } catch {
        return "";
      }
    }
    return clean;
  }
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 3)) {
      const candidate = readStructuredError(item, depth + 1);
      if (candidate) return candidate;
    }
    return "";
  }
  if (typeof value !== "object") {
    return "";
  }
  const record = value as Record<string, unknown>;
  for (const key of [
    "error",
    "message",
    "detail",
    "reason",
    "description"
  ]) {
    const candidate = readStructuredError(record[key], depth + 1);
    if (candidate) return candidate;
  }
  return "";
}

function extractStructuredMessage(message: string): string {
  const trimmed = message.trim();
  if (!trimmed) return "";
  if (/^[\{\[]/.test(trimmed)) {
    const parsed = readStructuredError(trimmed);
    if (parsed) return parsed;
  }
  const objectStart = trimmed.indexOf("{");
  if (objectStart >= 0) {
    const nested = readStructuredError(
      trimmed.slice(objectStart)
    );
    if (nested) return nested;
  }
  const arrayStart = trimmed.indexOf("[");
  if (arrayStart >= 0) {
    const nested = readStructuredError(
      trimmed.slice(arrayStart)
    );
    if (nested) return nested;
  }
  return "";
}

function containsTechnicalPayload(message: string): boolean {
  return [
    /[{}<>]/,
    /\[[^\]]*"[^"]*"\s*:/,
    /\b(?:request[_-]?id|trace[_-]?id|span[_-]?id|internal(?:server)?error|typeerror|referenceerror|syntaxerror|exception|stack\s*trace|err_[a-z_]+|econn[a-z]+|etimedout|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i,
    /\b(?:http|status|code)(?:\s*(?:code|status))?\s*[:：=]?\s*[45]\d{2}\b/i,
    /(?:失败|错误|异常|返回|请求)\s*[（(：:]?\s*[45]\d{2}\s*[）)]?/i,
    /\b(?:undefined|null|nan|\[object object\])\b/i,
    /https?:\/\/|file:\/\//i,
    /\bat\s+[^\n]+:\d+:\d+/i
  ].some((pattern) => pattern.test(message));
}

function cleanPlainMessage(message: string): string {
  return message
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

export function toChineseErrorMessage(
  error: unknown,
  fallback = DEFAULT_ERROR_FALLBACK
): string {
  const original =
    error instanceof Error
      ? error.message.trim()
      : typeof error === "string"
        ? error.trim()
        : readStructuredError(error).trim();
  const structured = extractStructuredMessage(original);
  const message = cleanPlainMessage(structured || original);
  if (
    /fetch failed|failed to fetch|networkerror|load failed|network request failed|connection refused/i.test(
      original
    )
  ) {
    return tr("网络连接失败，请检查网络后重试。");
  }
  if (/abort|timeout|timed out|operation was aborted/i.test(original)) {
    return tr("请求超时，请稍后重试。");
  }
  if (
    containsTechnicalPayload(message) ||
    (!structured && containsTechnicalPayload(original))
  ) {
    return tr(fallback || DEFAULT_ERROR_FALLBACK);
  }
  if (/\p{Script=Han}/u.test(message)) {
    if (getAppLocale() === "zh-CN") return message;
    const translated = tr(message);
    return translated !== message
      ? translated
      : tr(fallback || DEFAULT_ERROR_FALLBACK);
  }
  return tr(fallback || DEFAULT_ERROR_FALLBACK);
}
