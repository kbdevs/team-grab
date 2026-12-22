import { generateId } from "../../utils/generate-id.js";
import { VISITOR_STORAGE_KEY } from "../constants.js";
import { readStoredText, writeStoredText } from "./browser-storage.js";

let visitorKey = "";

// Proves which comments are this visitor's, so they can delete their own.
export const getVisitorKey = (): string => {
  if (visitorKey) return visitorKey;
  visitorKey = readStoredText(() => localStorage, VISITOR_STORAGE_KEY);
  if (!visitorKey) {
    // randomUUID only exists on https and localhost.
    visitorKey = window.crypto.randomUUID?.() ?? generateId("visitor");
    writeStoredText(() => localStorage, VISITOR_STORAGE_KEY, visitorKey);
  }
  return visitorKey;
};
