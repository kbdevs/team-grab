import { MAX_PREVIEW_NAME_LENGTH_CHARS } from "../constants.js";

// Branches can't hold spaces or control characters, so neither can these.
const PREVIEW_NAME_PATTERN = new RegExp(`^[^\\s\\p{C}]{1,${MAX_PREVIEW_NAME_LENGTH_CHARS}}$`, "u");

export const isPreviewName = (value: unknown): value is string =>
  typeof value === "string" && PREVIEW_NAME_PATTERN.test(value);
