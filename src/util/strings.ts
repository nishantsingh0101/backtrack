/**
 * Strips trailing '0' characters with a loop, then removes one trailing '.' if present.
 * No regex. Matches: s.replace(/0+$/, "").replace(/\.$/, "")
 */
export function stripTrailingZerosAndDot(s: string): string {
  let end = s.length;
  while (end > 0 && s.charCodeAt(end - 1) === 48 /* '0' */) {
    end -= 1;
  }
  if (end > 0 && s.charCodeAt(end - 1) === 46 /* '.' */) {
    end -= 1;
  }
  return s.slice(0, end);
}

/**
 * Strips all trailing '/' characters. No regex.
 */
export function stripTrailingSlashes(s: string): string {
  let end = s.length;
  while (end > 0 && s.charCodeAt(end - 1) === 47 /* '/' */) {
    end -= 1;
  }
  return s.slice(0, end);
}
