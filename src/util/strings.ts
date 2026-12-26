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

/**
 * Returns a readable form of a string by making invisible/control characters visible.
 * No regex.
 */
export function showInvisible(s: string): string {
  if (s === "") {
    return "(empty string)";
  }
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const code = s.charCodeAt(i);
    if (ch === "\\") {
      out += "\\\\";
    } else if (ch === "\t") {
      out += "\t";
    } else if (ch === "\n") {
      out += "\n";
    } else if (ch === "\r") {
      out += "\r";
    } else if (code >= 0x00 && code <= 0x1f) {
      out += "\\x" + code.toString(16).toUpperCase().padStart(2, "0");
    } else if (code === 0x7f || (code >= 0x80 && code <= 0x9f)) {
      out += "\\x" + code.toString(16).toUpperCase().padStart(2, "0");
    } else if (
      (code >= 0x200b && code <= 0x200f) ||
      code === 0x2028 ||
      code === 0x2029 ||
      code === 0xfeff
    ) {
      out += "\\u" + code.toString(16).toUpperCase().padStart(4, "0");
    } else {
      out += ch;
    }
  }
  return out;
}
