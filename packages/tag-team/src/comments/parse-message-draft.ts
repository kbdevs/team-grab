import {
  TAG_TEAM_AUTHOR_MAX_LENGTH_CHARS,
  TAG_TEAM_GUEST_NAME,
  TAG_TEAM_MESSAGE_MAX_LENGTH_CHARS,
  type TagTeamMessage,
} from "../../../react-grab/src/tag-team/protocol.js";
import { isRecord } from "../utils/is-record.js";
import { readText } from "../utils/read-text.js";

export const parseMessageDraft = (body: unknown): TagTeamMessage => {
  const fields = isRecord(body) ? body : {};
  return {
    author: readText(fields.author, TAG_TEAM_AUTHOR_MAX_LENGTH_CHARS) || TAG_TEAM_GUEST_NAME,
    text: readText(fields.text, TAG_TEAM_MESSAGE_MAX_LENGTH_CHARS),
    createdAt: Date.now(),
    isAgent: fields.isAgent === true,
  };
};
