const LITERAL_PATTERN =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/g;

// Blanks out comments and strings but keeps every position the same, so a
// search for code can't match inside them.
export const maskLiterals = (source: string): string =>
  source.replace(LITERAL_PATTERN, (literal) => literal.replace(/[^\n]/g, " "));
