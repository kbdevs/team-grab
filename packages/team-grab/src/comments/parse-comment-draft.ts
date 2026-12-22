import {
  TEAM_GRAB_AUTHOR_MAX_LENGTH_CHARS,
  TEAM_GRAB_GUEST_NAME,
  TEAM_GRAB_MESSAGE_MAX_LENGTH_CHARS,
  type TeamGrabCommentDraft,
  type TeamGrabElement,
} from "../../../react-grab/src/team-grab/protocol.js";
import {
  MAX_ELEMENTS_PER_COMMENT,
  MAX_ELEMENT_CONTEXT_LENGTH_CHARS,
  MAX_ELEMENT_TEXT_LENGTH_CHARS,
  MAX_PAGE_LENGTH_CHARS,
  MAX_SELECTOR_LENGTH_CHARS,
  MAX_VIEWPORT_DIMENSION_PX,
} from "../constants.js";
import { HttpError } from "../utils/http-error.js";
import { isRecord } from "../utils/is-record.js";
import { readNumberInRange } from "../utils/read-number-in-range.js";
import { readText } from "../utils/read-text.js";
import { parsePage } from "./parse-page.js";

const parseElements = (value: unknown): TeamGrabElement[] => {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, MAX_ELEMENTS_PER_COMMENT)
    .filter(isRecord)
    .map((element) => ({
      context: readText(element.context, MAX_ELEMENT_CONTEXT_LENGTH_CHARS),
      text: readText(element.text, MAX_ELEMENT_TEXT_LENGTH_CHARS),
      selector: readText(element.selector, MAX_SELECTOR_LENGTH_CHARS),
    }));
};

export const parseCommentDraft = (body: unknown): TeamGrabCommentDraft => {
  const fields = isRecord(body) ? body : {};
  const text = readText(fields.text, TEAM_GRAB_MESSAGE_MAX_LENGTH_CHARS);
  if (!text) throw new HttpError(400, "Write something before posting.");

  const anchor = isRecord(fields.anchor) ? fields.anchor : {};
  const viewport = isRecord(fields.viewport) ? fields.viewport : {};
  return {
    text,
    author: readText(fields.author, TEAM_GRAB_AUTHOR_MAX_LENGTH_CHARS) || TEAM_GRAB_GUEST_NAME,
    page: parsePage(readText(fields.page, MAX_PAGE_LENGTH_CHARS)),
    elements: parseElements(fields.elements),
    anchor: {
      x: readNumberInRange(anchor.x, 0, 1),
      y: readNumberInRange(anchor.y, 0, 1),
    },
    viewport: {
      width: readNumberInRange(viewport.width, 0, MAX_VIEWPORT_DIMENSION_PX),
      height: readNumberInRange(viewport.height, 0, MAX_VIEWPORT_DIMENSION_PX),
      isTouch: viewport.isTouch === true,
    },
  };
};
