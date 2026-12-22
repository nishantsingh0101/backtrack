export interface RegexLiteral {
  source: string;
  flags: string;
}

/**
 * Parses a JS regex literal like /ab+c/gi into source and flags.
 * Returns null when the input is not a valid regex literal.
 */
export function parseLiteral(input: string): RegexLiteral | null {
  if (!input.startsWith("/")) {
    return null;
  }

  // Find the closing slash that is not escaped.
  let closing = -1;
  for (let i = 1; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === "\\") {
      i += 1; // skip escaped char
      continue;
    }
    if (ch === "/") {
      closing = i;
      break;
    }
  }

  if (closing <= 0) {
    return null;
  }

  const source = input.slice(1, closing);
  const flags = input.slice(closing + 1);

  // Flags must be only valid JS regex flag chars and unique.
  if (!/^[dgimsuvy]*$/.test(flags)) {
    return null;
  }
  if (new Set(flags).size !== flags.length) {
    return null;
  }

  try {
    // Validate by constructing.
    // eslint-disable-next-line no-new
    new RegExp(source, flags);
    return { source, flags };
  } catch {
    return null;
  }
}
