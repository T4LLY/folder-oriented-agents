function findStringEnd(text: string, start: number): number {
  for (let index = start + 1; index < text.length; index += 1) {
    const character = text.charAt(index);
    if (character === "\\") index += 1;
    else if (character === '"') return index;
  }
  return text.length - 1;
}

function isJsonWhitespace(character: string): boolean {
  return character === " " || character === "\t" || character === "\r" || character === "\n";
}

function stripComments(text: string): string {
  let output = "";
  for (let index = 0; index < text.length; index += 1) {
    const character = text.charAt(index);
    if (character === '"') {
      const end = findStringEnd(text, index);
      output += text.slice(index, end + 1);
      index = end;
      continue;
    }

    const next = text.charAt(index + 1);
    if (character === "/" && next === "/") {
      let end = index + 2;
      while (end < text.length && !["\r", "\n"].includes(text.charAt(end))) end += 1;
      output += " ".repeat(end - index);
      index = end - 1;
      continue;
    }

    if (character === "/" && next === "*") {
      const end = text.indexOf("*/", index + 2);
      if (end < 0) throw new SyntaxError("Unterminated block comment in JSONC");
      output += text.slice(index, end + 2).replace(/[^\r\n]/g, " ");
      index = end + 1;
      continue;
    }
    output += character;
  }
  return output;
}

function stripTrailingCommas(text: string): string {
  let output = "";
  let previous = "";
  for (let index = 0; index < text.length; index += 1) {
    const character = text.charAt(index);
    if (character === '"') {
      const end = findStringEnd(text, index);
      output += text.slice(index, end + 1);
      index = end;
      previous = '"';
      continue;
    }

    if (character === ",") {
      let lookahead = index + 1;
      while (isJsonWhitespace(text.charAt(lookahead))) lookahead += 1;
      // An empty container or a missing value is not a trailing comma.
      // Keep the original previous token even when a comma is removed.
      if (previous !== "" && !["{", "[", ",", ":"].includes(previous) &&
          ["}", "]"].includes(text.charAt(lookahead))) {
        output += " ";
        previous = character;
        continue;
      }
    }
    output += character;
    if (!isJsonWhitespace(character)) previous = character;
  }
  return output;
}

export function parseJsonc(text: string): unknown {
  return JSON.parse(stripTrailingCommas(stripComments(text))) as unknown;
}
