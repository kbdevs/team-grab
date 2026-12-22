export const readText = (value: unknown, maxLengthChars: number): string =>
  typeof value === "string" ? value.trim().slice(0, maxLengthChars) : "";
