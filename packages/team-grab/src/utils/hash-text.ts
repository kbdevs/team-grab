import { createHash } from "node:crypto";

export const hashText = (text: string, lengthChars: number): string =>
  createHash("sha256").update(text).digest("hex").slice(0, lengthChars);
