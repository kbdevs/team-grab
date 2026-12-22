import { getCommentEndpoint } from "../../../react-grab/src/team-grab/get-comment-endpoint.js";
import { TEAM_GRAB_SCRIPT_NAME } from "../../../react-grab/src/team-grab/protocol.js";
import {
  MAX_SEARCHED_SCRIPTS,
  PAGE_REQUEST_TIMEOUT_MS,
  PREVIEW_KEY_LENGTH_CHARS,
} from "../constants.js";

interface LoadedFile {
  address: string;
  isPage: boolean;
  contents: string;
}

// The preview's key, then its branch if the build knew it.
const PREVIEW_PATH_PATTERN = new RegExp(`^/[\\w-]{${PREVIEW_KEY_LENGTH_CHARS}}(?:/[\\w.~%-]+)?`);
const SEPARATOR_PATTERN = /[\s"'`()<>=?#\\]+/;
const SCRIPT_PATTERN = /\.m?js$/;

const load = async (address: string): Promise<LoadedFile> => {
  try {
    const response = await fetch(address, { signal: AbortSignal.timeout(PAGE_REQUEST_TIMEOUT_MS) });
    const isPage = response.headers.get("content-type")?.includes("html") ?? false;
    return { address: response.url, isPage, contents: await response.text() };
  } catch {
    return { address, isPage: false, contents: "" };
  }
};

const findPreviewLink = (contents: string, server: string): string | null => {
  for (const rest of contents.split(server).slice(1)) {
    const [path] = PREVIEW_PATH_PATTERN.exec(rest) ?? [];
    if (path) return `${server}${path.replace(`/${TEAM_GRAB_SCRIPT_NAME}`, "")}`;
  }
  return null;
};

// On the same host, which is where a build puts them.
const findScripts = ({ address, contents }: LoadedFile): string[] => {
  const { origin } = new URL(address);
  return contents
    .split(SEPARATOR_PATTERN)
    .filter((path) => SCRIPT_PATTERN.test(path) && URL.canParse(path, address))
    .map((path) => new URL(path, address))
    .filter((script) => script.origin === origin)
    .map(({ href }) => href);
};

// Whoever can open a preview can hand its comments to an agent, because the link
// to them is in the page, in one of its scripts or in something those import. Null
// when there is no button, or when the page asks people to sign in first.
export const findPreviewEndpoint = async (
  pageAddress: string,
  server: string,
): Promise<string | null> => {
  const page = await load(pageAddress);
  const searchedScripts = new Set<string>();
  let files = [page];
  while (files.length > 0) {
    for (const { contents } of files) {
      const previewLink = findPreviewLink(contents, server);
      if (previewLink) return getCommentEndpoint(previewLink, new URL(page.address).host);
    }
    const nextScripts = [...new Set(files.flatMap(findScripts))]
      .filter((script) => !searchedScripts.has(script))
      .slice(0, MAX_SEARCHED_SCRIPTS - searchedScripts.size);
    for (const script of nextScripts) searchedScripts.add(script);
    // Many hosts answer with a page when there is no such file.
    files = (await Promise.all(nextScripts.map(load))).filter(({ isPage }) => !isPage);
  }
  return null;
};
