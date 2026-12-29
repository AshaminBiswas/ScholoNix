export type ByteRangeParseResult =
  | { kind: "none" }
  | { kind: "range"; start: number; end: number; total: number }
  | { kind: "unsatisfiable"; total: number };

/**
 * Parses an HTTP `Range: bytes=...` header against a buffer of `total` bytes.
 * Returns `"none"` when the header is missing or not a single-byte-range specifier
 * (falling back cleanly to a full 200 response), `"unsatisfiable"` for out-of-bounds
 * ranges (mapped to HTTP 416), or `"range"` with inclusive `[start, end]` bounds
 * (mapped to HTTP 206 Partial Content).
 */
export function parseByteRangeHeader(
  rangeHeader: string | null | undefined,
  total: number,
): ByteRangeParseResult {
  if (!rangeHeader) return { kind: "none" };
  const trimmed = rangeHeader.trim();
  if (!/^bytes=/i.test(trimmed)) return { kind: "none" };

  const spec = trimmed.slice(6).trim();
  if (!spec || spec.includes(",")) {
    return { kind: "none" };
  }

  if (total <= 0) {
    return { kind: "unsatisfiable", total: 0 };
  }

  const dashIdx = spec.indexOf("-");
  if (dashIdx === -1) {
    return { kind: "none" };
  }

  const startStr = spec.slice(0, dashIdx).trim();
  const endStr = spec.slice(dashIdx + 1).trim();

  if (!startStr && !endStr) {
    return { kind: "none" };
  }

  if (!startStr) {
    if (!/^\d+$/.test(endStr)) return { kind: "none" };
    const suffixLength = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return { kind: "unsatisfiable", total };
    }
    const start = Math.max(0, total - suffixLength);
    const end = total - 1;
    return { kind: "range", start, end, total };
  }

  if (!/^\d+$/.test(startStr)) return { kind: "none" };
  const start = Number.parseInt(startStr, 10);
  if (!Number.isFinite(start) || start < 0 || start >= total) {
    return { kind: "unsatisfiable", total };
  }

  if (!endStr) {
    return { kind: "range", start, end: total - 1, total };
  }

  if (!/^\d+$/.test(endStr)) return { kind: "none" };
  const requestedEnd = Number.parseInt(endStr, 10);
  if (!Number.isFinite(requestedEnd) || requestedEnd < start) {
    return { kind: "unsatisfiable", total };
  }

  return {
    kind: "range",
    start,
    end: Math.min(requestedEnd, total - 1),
    total,
  };
}
