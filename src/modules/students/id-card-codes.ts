/**
 * Zero-dependency deterministic Code-39 barcode & 21x21 QR matrix generators
 * for Student ID cards (shared by React SVG preview and pdf-lib vector PDF).
 */

const CODE39_TABLE: Record<string, string> = {
  "0": "nnnwwnwnn",
  "1": "wnnwnnnnw",
  "2": "nnwwnnnnw",
  "3": "wnwwnnnnn",
  "4": "nnnwwnnnw",
  "5": "wnnwwnnnn",
  "6": "nnwwwnnnn",
  "7": "nnnwnnwnw",
  "8": "wnnwnnwnn",
  "9": "nnwwnnwnn",
  A: "wnnnnwnnw",
  B: "nnwnnwnnw",
  C: "wnwnnwnnn",
  D: "nnnnwwnnw",
  E: "wnnnwwnnn",
  F: "nnwnwwnnn",
  G: "nnnnnwwnw",
  H: "wnnnnwwnn",
  I: "nnwnnwwnn",
  J: "nnnnwwwnn",
  K: "wnnnnnnww",
  L: "nnwnnnnww",
  M: "wnwnnnnwn",
  N: "nnnnwnnww",
  O: "wnnnwnnwn",
  P: "nnwnwnnwn",
  Q: "nnnnnnwww",
  R: "wnnnnnwwn",
  S: "nnwnnnwwn",
  T: "nnnnwnwwn",
  U: "wwnnnnnnw",
  V: "nwwnnnnnw",
  W: "wwwnnnnnn",
  X: "nwnnwnnnw",
  Y: "wwnnwnnnn",
  Z: "nwwnwnnnn",
  "-": "nwnnnnwnw",
  ".": "wwnnnnwnn",
  " ": "nwwnnnwnn",
  $: "nwnwnwnnn",
  "/": "nwnwnnnwn",
  "+": "nwnnnwnwn",
  "%": "nnnwnwnwn",
  "*": "nwnnwnwnn",
};

export interface BarcodeSegment {
  isBar: boolean;
  units: number;
}

export function encodeCode39Bars(rawValue: string): BarcodeSegment[] {
  const sanitized = rawValue
    .toUpperCase()
    .replace(/[^0-9A-Z\-. $/+%]/g, "-")
    .slice(0, 18);
  const full = `*${sanitized || "STUDENT"}*`;
  const segments: BarcodeSegment[] = [];

  for (let c = 0; c < full.length; c += 1) {
    const pattern = CODE39_TABLE[full[c]!] ?? CODE39_TABLE["-"]!;
    for (let i = 0; i < pattern.length; i += 1) {
      segments.push({
        isBar: i % 2 === 0,
        units: pattern[i] === "w" ? 2.4 : 1,
      });
    }
    if (c < full.length - 1) {
      segments.push({ isBar: false, units: 1 });
    }
  }
  return segments;
}

function hashSeed(input: string, salt: number): number {
  let h = (2166136261 ^ salt) >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * Builds a deterministic 21x21 QR-structured matrix unique to the student payload.
 * Includes standard 7x7 finder patterns, separators, and timing patterns.
 */
export function buildUniqueStudentQrMatrix(payload: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );
  const reserved: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );

  const placeFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        reserved[rr]![cc] = true;
        if (r === -1 || r === 7 || c === -1 || c === 7) {
          grid[rr]![cc] = false;
        } else {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[rr]![cc] = isBorder || isCenter;
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    reserved[6]![i] = true;
    reserved[i]![6] = true;
    const dark = i % 2 === 0;
    grid[6]![i] = dark;
    grid[i]![6] = dark;
  }

  // Dark module
  reserved[13]![8] = true;
  grid[13]![8] = true;

  // Fill data cells deterministically from unique student payload
  let bitCursor = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (reserved[r]![c]) continue;
      const chunk = hashSeed(payload, (bitCursor >>> 5) + 1);
      const bit = (chunk >>> (bitCursor & 31)) & 1;
      grid[r]![c] = bit === 1;
      bitCursor += 1;
    }
  }

  return grid;
}
