import { DRAFTS_STORAGE_KEY } from "../constants.js";
import { readStoredText, writeStoredText } from "./browser-storage.js";

const getStorage = (): Storage => sessionStorage;

// An agent's edit can reload the page while someone is typing.
export const readStoredDrafts = (): Record<string, string> => {
  try {
    const storedDrafts: unknown = JSON.parse(readStoredText(getStorage, DRAFTS_STORAGE_KEY));
    if (typeof storedDrafts !== "object" || storedDrafts === null) return {};
    return Object.fromEntries(
      Object.entries(storedDrafts).filter(([, text]) => typeof text === "string"),
    );
  } catch {
    return {};
  }
};

export const writeStoredDrafts = (drafts: Record<string, string>): void =>
  writeStoredText(getStorage, DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
