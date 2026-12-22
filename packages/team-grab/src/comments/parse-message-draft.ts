import {
  TEAM_GRAB_AUTHOR_MAX_LENGTH_CHARS,
  TEAM_GRAB_GUEST_NAME,
  TEAM_GRAB_MESSAGE_MAX_LENGTH_CHARS,
  type TeamGrabMessage,
} from "../../../react-grab/src/team-grab/protocol.js";
import { isRecord } from "../utils/is-record.js";
import { readText } from "../utils/read-text.js";

export const parseMessageDraft = (body: unknown): TeamGrabMessage => {
  const fields = isRecord(body) ? body : {};
  return {
    author: readText(fields.author, TEAM_GRAB_AUTHOR_MAX_LENGTH_CHARS) || TEAM_GRAB_GUEST_NAME,
    text: readText(fields.text, TEAM_GRAB_MESSAGE_MAX_LENGTH_CHARS),
    createdAt: Date.now(),
    isAgent: fields.isAgent === true,
  };
};
