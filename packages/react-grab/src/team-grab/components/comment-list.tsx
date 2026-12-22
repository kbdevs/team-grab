import { createEffect, createSignal, For, onCleanup, Show, type Component } from "solid-js";
import { AnchoredDropdownSurface } from "../../components/ui/anchored-dropdown-surface.jsx";
import { Surface } from "../../components/ui/surface.jsx";
import type { DropdownAnchor } from "../../types.js";
import { cn } from "../../utils/cn.js";
import { copyContent } from "../../utils/copy-content.js";
import { getDropdownAnchor } from "../../utils/get-dropdown-anchor.js";
import { nativeCancelAnimationFrame, nativeRequestAnimationFrame } from "../../utils/native-raf.js";
import { COPIED_FEEDBACK_MS } from "../constants.js";
import type { TeamGrabState } from "../create-team-grab-state.js";
import { formatComments } from "../format-comments.js";
import { TEAM_GRAB_AUTHOR_MAX_LENGTH_CHARS, type TeamGrabComment } from "../protocol.js";
import { formatRelativeTime } from "../utils/format-relative-time.js";
import { TextButton } from "./text-button.jsx";

interface CommentListProps {
  teamGrab: TeamGrabState;
  getToolbarElement: () => Element | null;
}

interface CommentRowProps {
  teamGrab: TeamGrabState;
  comment: TeamGrabComment;
}

const CommentRow: Component<CommentRowProps> = (props) => {
  const lastMessage = () => props.comment.messages[props.comment.messages.length - 1];
  const details = (): string => {
    const parts = [props.comment.messages[0].author];
    if (!props.teamGrab.isOnThisPage(props.comment)) parts.push(props.comment.page);
    return parts.join(" · ");
  };

  return (
    <a
      href={props.comment.page}
      data-team-grab-row={props.comment.number}
      class="focus-ring flex gap-2 px-2 py-2 rounded-lg no-underline cursor-pointer hover:bg-[var(--rg-surface-hover)] transition-colors duration-100"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        if (!props.teamGrab.isOnThisPage(props.comment)) {
          props.teamGrab.openOnNextPage(props.comment.number);
          return;
        }
        event.preventDefault();
        props.teamGrab.revealThread(props.comment.number);
      }}
    >
      <span
        class="shrink-0 min-w-5 text-right text-[13px] leading-[18px] tabular-nums text-[var(--rg-text-secondary)]"
        textContent={props.comment.number}
      />
      <span class="min-w-0 flex-1 flex flex-col gap-0.5">
        <span
          class="text-[13px] leading-[18px] text-[var(--rg-text-primary)] line-clamp-2 wrap-anywhere"
          textContent={props.comment.messages[0].text}
        />
        <span class="flex gap-1.5 text-[12px] leading-4 text-[var(--rg-text-secondary)]">
          <span class="min-w-0 truncate" textContent={details()} />
          <span
            class="shrink-0 ml-auto tabular-nums"
            textContent={formatRelativeTime(
              props.comment.messages[0].createdAt,
              props.teamGrab.now(),
            )}
          />
        </span>
        <Show when={props.comment.messages.length > 1}>
          <span
            class="text-[12px] leading-4 text-[var(--rg-text-secondary)] truncate"
            textContent={`${lastMessage().author}: ${lastMessage().text}`}
          />
        </Show>
      </span>
    </a>
  );
};

export const CommentList: Component<CommentListProps> = (props) => {
  const [anchor, setAnchor] = createSignal<DropdownAnchor | null>(null);
  const [isShowingResolved, setIsShowingResolved] = createSignal(false);
  const [didCopy, setDidCopy] = createSignal(false);
  let copiedTimeoutId = 0;

  // Follows the toolbar, which people can drag to any edge while this is open.
  createEffect(() => {
    if (!props.teamGrab.isListOpen()) return;
    let frameId = 0;
    const followToolbar = (): void => {
      const toolbarElement = props.getToolbarElement();
      if (toolbarElement) setAnchor(getDropdownAnchor(toolbarElement));
      frameId = nativeRequestAnimationFrame(followToolbar);
    };
    followToolbar();
    onCleanup(() => nativeCancelAnimationFrame(frameId));
  });
  onCleanup(() => window.clearTimeout(copiedTimeoutId));

  const resolvedComments = () => props.teamGrab.comments().filter((comment) => comment.isResolved);
  const shownComments = () =>
    [...(isShowingResolved() ? resolvedComments() : props.teamGrab.openComments())].reverse();

  const copyForAgent = (): void => {
    const didSucceed = copyContent(
      formatComments({
        comments: props.teamGrab.openComments(),
        previewUrl: window.location.origin,
        endpoint: props.teamGrab.endpoint,
      }),
    );
    if (!didSucceed) return;
    setDidCopy(true);
    window.clearTimeout(copiedTimeoutId);
    copiedTimeoutId = window.setTimeout(() => setDidCopy(false), COPIED_FEEDBACK_MS);
  };

  return (
    <AnchoredDropdownSurface
      position={props.teamGrab.isListOpen() ? anchor() : null}
      dataAttribute="data-team-grab-list"
      onDismiss={() => props.teamGrab.setIsListOpen(false)}
    >
      <Surface shape="panel" class="flex flex-col w-[320px] max-w-[calc(100vw-16px)]">
        <div class="flex items-center px-1.5 pt-1.5">
          <TextButton
            data-team-grab-tab="open"
            aria-pressed={!isShowingResolved()}
            variant={isShowingResolved() ? "quiet" : "selected"}
            class="tabular-nums"
            onClick={() => setIsShowingResolved(false)}
          >
            Open {props.teamGrab.openComments().length}
          </TextButton>
          <TextButton
            data-team-grab-tab="resolved"
            aria-pressed={isShowingResolved()}
            variant={isShowingResolved() ? "selected" : "quiet"}
            class="tabular-nums"
            onClick={() => setIsShowingResolved(true)}
          >
            Resolved {resolvedComments().length}
          </TextButton>
          <Show when={props.teamGrab.openComments().length > 0 && !isShowingResolved()}>
            <TextButton data-team-grab-copy class="ml-auto" onClick={copyForAgent}>
              <span class="grid justify-items-end">
                <span class={cn("col-start-1 row-start-1", didCopy() && "invisible")}>
                  Copy for agent
                </span>
                <span class={cn("col-start-1 row-start-1", !didCopy() && "invisible")}>Copied</span>
              </span>
            </TextButton>
          </Show>
        </div>
        <Show
          when={shownComments().length > 0}
          fallback={
            <p
              data-team-grab-empty
              class="px-3.5 pt-3 pb-4 text-[13px] leading-[18px] text-[var(--rg-text-secondary)] text-pretty"
              textContent={
                isShowingResolved()
                  ? "Comments land here once they’re resolved."
                  : "No open comments. Choose Comment, then pick anything on the page."
              }
            />
          }
        >
          <div class="flex flex-col px-1.5 pt-1 pb-1.5 max-h-[min(420px,60vh)] overflow-y-auto overscroll-contain">
            <For each={shownComments()}>
              {(comment) => <CommentRow teamGrab={props.teamGrab} comment={comment} />}
            </For>
          </div>
        </Show>
        <label class="flex items-center gap-2 px-3.5 py-1.5 [border-top-width:0.5px] border-solid border-[var(--rg-border-subtle)] text-[12px] leading-4 text-[var(--rg-text-secondary)]">
          <span class="shrink-0">Your name</span>
          <input
            placeholder="Guest"
            autocomplete="off"
            maxlength={TEAM_GRAB_AUTHOR_MAX_LENGTH_CHARS}
            data-1p-ignore
            class="team-grab-field min-w-0 flex-1 h-7 bg-transparent border-none text-[13px] text-[var(--rg-text-primary)] placeholder:text-[var(--rg-text-secondary)]"
            value={props.teamGrab.author()}
            onChange={(event) => props.teamGrab.setAuthor(event.currentTarget.value.trim())}
          />
        </label>
      </Surface>
    </AnchoredDropdownSurface>
  );
};
