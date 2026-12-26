export interface MentionMemberLike {
  userId: string;
  userName: string;
  loginId?: string | null;
  username?: string | null;
}

export interface ActiveMentionQuery {
  query: string;
  startIndex: number;
  endIndex: number;
}

export interface MentionTextSegment {
  kind: "text" | "mention";
  value: string;
  username?: string;
}

const USERNAME_SANITIZE_RE = /[^a-z0-9._-]+/g;
const USERNAME_TRIM_RE = /^[._-]+|[._-]+$/g;

/**
 * Derives a clean, mention-safe `@username` handle (lowercase `[a-z0-9._-]`)
 * from an explicit `loginId` (preferred), display name, or fallback ID.
 */
export function deriveUsernameHandle(input: {
  username?: string | null;
  loginId?: string | null;
  name?: string | null;
  fallbackId?: string | null;
}): string {
  const candidates = [input.username, input.loginId, input.name];
  for (const raw of candidates) {
    if (!raw || typeof raw !== "string") continue;
    const cleaned = raw
      .trim()
      .toLowerCase()
      .replace(/^@+/, "")
      .replace(/\s+/g, "_")
      .replace(USERNAME_SANITIZE_RE, "")
      .replace(USERNAME_TRIM_RE, "")
      .slice(0, 32);
    if (cleaned.length >= 2) {
      return cleaned;
    }
  }
  const idPart = (input.fallbackId || "user")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 8);
  return `user_${idPart || "member"}`;
}

/**
 * Assigns deterministic, unique `@username` handles to a list of members.
 * Preserves existing unique handles and appends `_2`, `_3`, ... on collisions.
 */
export function assignUniqueUsernames<T extends MentionMemberLike>(
  members: T[],
): Array<T & { username: string }> {
  const used = new Set<string>();
  return members.map((member) => {
    const base = deriveUsernameHandle({
      username: member.username,
      loginId: member.loginId,
      name: member.userName,
      fallbackId: member.userId,
    });
    let candidate = base;
    let counter = 2;
    while (used.has(candidate)) {
      const suffix = `_${counter}`;
      candidate = `${base.slice(0, Math.max(1, 32 - suffix.length))}${suffix}`;
      counter += 1;
    }
    used.add(candidate);
    return { ...member, username: candidate };
  });
}

/**
 * Detects an active `@mention` query at the end of `text` (or at `cursorIndex`).
 * Avoids triggering on email addresses such as `name@domain.com`.
 */
export function extractActiveMentionQuery(
  text: string,
  cursorIndex?: number,
): ActiveMentionQuery | null {
  const end =
    typeof cursorIndex === "number" && cursorIndex >= 0 && cursorIndex <= text.length
      ? cursorIndex
      : text.length;
  const slice = text.slice(0, end);
  const match = /(^|[\s([{"'])@([a-zA-Z0-9._-]{0,32})$/.exec(slice);
  if (!match) return null;
  const leading = match[1] ?? "";
  const query = (match[2] ?? "").toLowerCase();
  const startIndex = slice.length - query.length - 1;
  // Extra guard: verify the char right before `@` is boundary or leading match
  if (startIndex > 0 && leading.length === 0) return null;
  return { query, startIndex, endIndex: end };
}

/**
 * Replaces the active `@query` span with `@username ` while preserving trailing text.
 */
export function insertMentionAtQuery(
  text: string,
  match: ActiveMentionQuery,
  username: string,
): string {
  const safeHandle = deriveUsernameHandle({ username });
  const before = text.slice(0, match.startIndex);
  const after = text.slice(match.endIndex);
  const needsSpace = after.length === 0 || !/^\s/.test(after);
  return `${before}@${safeHandle}${needsSpace ? " " : ""}${after}`;
}

/**
 * Tokenizes a chat message into plain text and `@username` mention segments.
 * Does not match email addresses (`user@example.com`).
 */
export function parseTextWithMentions(text: string): MentionTextSegment[] {
  if (!text) return [];
  const segments: MentionTextSegment[] = [];
  const re = /(^|[\s([{"'])(@[a-zA-Z0-9][a-zA-Z0-9._-]{0,31})/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const prefix = m[1] ?? "";
    const token = m[2] ?? "";
    const tokenStart = m.index + prefix.length;
    if (tokenStart > lastIndex) {
      segments.push({ kind: "text", value: text.slice(lastIndex, tokenStart) });
    }
    // Strip trailing punctuation like `.` or `,` attached to the sentence
    const trimmedToken = token.replace(/[.,!?;:]+$/, "");
    const trailing = token.slice(trimmedToken.length);
    const uname = trimmedToken.slice(1).toLowerCase();
    if (uname.length >= 2) {
      segments.push({ kind: "mention", value: trimmedToken, username: uname });
      if (trailing) {
        segments.push({ kind: "text", value: trailing });
      }
    } else {
      segments.push({ kind: "text", value: token });
    }
    lastIndex = tokenStart + token.length;
  }
  if (lastIndex < text.length) {
    segments.push({ kind: "text", value: text.slice(lastIndex) });
  }
  return segments;
}

/**
 * Returns unique lowercase `@username` handles referenced in `text`,
 * optionally filtered against the room's known valid usernames.
 */
export function extractMentionedUsernames(
  text: string,
  validUsernames?: ReadonlySet<string>,
): string[] {
  const out = new Set<string>();
  for (const seg of parseTextWithMentions(text)) {
    if (seg.kind !== "mention" || !seg.username) continue;
    if (validUsernames && !validUsernames.has(seg.username)) continue;
    out.add(seg.username);
  }
  return Array.from(out);
}
