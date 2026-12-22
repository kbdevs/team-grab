import { DelegatedEvents, delegateEvents, render } from "solid-js/web";
// @ts-expect-error - CSS imported as text via tsup loader
import cssText from "../../dist/styles.css";
import { COMMENT_ACTION_ID, USER_IGNORE_ATTRIBUTE } from "../constants.js";
import type { ReactGrabAPI } from "../types.js";
import { detectCspNonce } from "../utils/detect-csp-nonce.js";
import { watchAppTheme } from "../utils/detect-app-theme.js";
import { hideFromThirdParties } from "../utils/hide-from-third-parties.js";
import { REACT_GRAB_ATTRIBUTE_NAME } from "../utils/react-grab-attribute-name.js";
import { IconComment } from "./components/icon-comment.jsx";
import { TagTeamOverlay } from "./components/tag-team-overlay.jsx";
import { Z_INDEX_TAG_TEAM } from "./constants.js";
import { createTagTeamState, type TagTeamState } from "./create-tag-team-state.js";
import { hideFocusFromPage } from "./utils/hide-focus-from-page.js";
import { keepAttached } from "./utils/keep-attached.js";

const createHost = (): HTMLElement => {
  const host = document.createElement("div");
  host.setAttribute("data-tag-team", "");
  host.setAttribute(USER_IGNORE_ATTRIBUTE, "");
  hideFromThirdParties(host);
  // Zero-sized and in document coordinates: it never covers the page, and its
  // contents scroll with it.
  Object.assign(host.style, {
    position: "absolute",
    top: "0",
    left: "0",
    width: "0",
    height: "0",
    pointerEvents: "none",
    zIndex: String(Z_INDEX_TAG_TEAM),
  });
  return host;
};

const createShadowContainer = (host: HTMLElement): HTMLElement => {
  const shadowRoot = host.attachShadow({ mode: "open" });
  const styleElement = document.createElement("style");
  const nonce = detectCspNonce();
  if (nonce) styleElement.nonce = nonce;
  styleElement.textContent = typeof cssText === "string" ? cssText : "";
  const container = document.createElement("div");
  shadowRoot.append(styleElement, container);

  // Clicks and keys used here stay here, so typing doesn't trigger the app's
  // shortcuts and clicking a card doesn't close the dialog it is about. Solid
  // listens on the document by default, which is past that point, so it has to
  // listen on the shadow root instead.
  const eventNames = [...DelegatedEvents];
  delegateEvents(eventNames, shadowRoot as unknown as Document);
  for (const eventName of eventNames) {
    host.addEventListener(eventName, (event) => event.stopPropagation());
  }
  return container;
};

const getToolbarElement = (): Element | null =>
  document
    .querySelector(`[${REACT_GRAB_ATTRIBUTE_NAME}]`)
    ?.shadowRoot?.querySelector("[data-react-grab-toolbar]") ?? null;

const registerTagTeamPlugin = (api: ReactGrabAPI, tagTeam: TagTeamState): void => {
  // Same name as the built-in plugin, so it replaces the version that copies
  // comments to the visitor's own clipboard.
  api.registerPlugin({
    name: "comment",
    theme: { toolbar: { showLabel: true } },
    actions: [
      {
        id: COMMENT_ACTION_ID,
        label: "Comment",
        shortcut: "Enter",
        showInToolbarMenu: true,
        onAction: (context) => {
          const elements = [...context.elements];
          // First, because it clears the selection and hands focus back to
          // wherever it was on the page.
          context.hideContextMenu();
          context.cleanup();
          tagTeam.startComment(elements, context.position);
        },
      },
    ],
    setup: () => ({
      toolbarButtons: [
        {
          id: "tag-team-comments",
          label: "All comments",
          isActive: tagTeam.isListOpen,
          onClick: () => {
            api.deactivate();
            tagTeam.setIsListOpen(!tagTeam.isListOpen());
          },
          content: () => (
            <span class="flex items-center gap-1 text-[13px] leading-4 font-medium tabular-nums text-[var(--rg-text-secondary)] group-hover:text-[var(--rg-text-primary)] transition-colors">
              <IconComment size={14} />
              {tagTeam.openComments().length}
            </span>
          ),
        },
      ],
      hooks: {
        onStateChange: (state) => tagTeam.setIsSelecting(state.isActive),
      },
    }),
  });
  // Opens a file in the editor of whoever runs the preview, not the visitor's.
  api.unregisterPlugin("open");
  api.registerPlugin({ name: "tag-team-keep-files-closed", hooks: { onOpenFile: () => true } });

  if (!api.getToolbarState()) api.setToolbarState({ defaultAction: COMMENT_ACTION_ID });
};

export const startTagTeam = (api: ReactGrabAPI, endpoint: string): void => {
  const host = createHost();
  const container = createShadowContainer(host);
  hideFocusFromPage(host);
  render(() => {
    const tagTeam = createTagTeamState(endpoint);
    registerTagTeamPlugin(api, tagTeam);
    return <TagTeamOverlay tagTeam={tagTeam} host={host} getToolbarElement={getToolbarElement} />;
  }, container);
  watchAppTheme(host);
  keepAttached(host);
};
