import { createEffect, createSignal, For, onCleanup, Show, type Component } from "solid-js";
import { AnchoredDropdownSurface } from "../../components/ui/anchored-dropdown-surface.jsx";
import { Surface } from "../../components/ui/surface.jsx";
import type { DropdownAnchor } from "../../types.js";
import { cn } from "../../utils/cn.js";
import { copyContent } from "../../utils/copy-content.js";
import { getDropdownAnchor } from "../../utils/get-dropdown-anchor.js";
import { nativeCancelAnimationFrame, nativeRequestAnimationFrame } from "../../utils/native-raf.js";
import { COPIED_FEEDBACK_MS } from "../constants.js";
import type { TagTeamState } from "../create-tag-team-state.js";
import { formatComments } from "../format-comments.js";
import { TAG_TEAM_AUTHOR_MAX_LENGTH_CHARS, type TagTeamComment } from "../protocol.js";
import { formatRelativeTime } from "../utils/format-relative-time.js";
import { TextButton } from "./text-button.jsx";

interface CommentListProps {
  tagTeam: TagTeamState;
  getToolbarElement: () => Element | null;
}

interface CommentRowProps {
  tagTeam: TagTeamState;
  comment: TagTeamComment;
}

const CommentRow: Component<CommentRowProps> = (props) => {
  const lastMessage = () => props.comment.messages[props.comment.messages.length - 1];
  const details = (): string => {
    const parts = [props.comment.messages[0].author];
    if (!props.tagTeam.isOnThisPage(props.comment)) parts.push(props.comment.page);
    return parts.join(" · ");
  };

  return (
    <a
      href={props.comment.page}
      data-tag-team-row={props.comment.number}
      class="focus-ring flex gap-2 px-2 py-2 rounded-lg no-underline cursor-pointer hover:bg-[var(--rg-surface-hover)] transition-colors duration-100"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        if (!props.tagTeam.isOnThisPage(props.comment)) {
          props.tagTeam.openOnNextPage(props.comment.number);
          return;
        }
        event.preventDefault();
        props.tagTeam.revealThread(props.comment.number);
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
              props.tagTeam.now(),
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
    if (!props.tagTeam.isListOpen()) return;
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

  const resolvedComments = () => props.tagTeam.comments().filter((comment) => comment.isResolved);
  const shownComments = () =>
    [...(isShowingResolved() ? resolvedComments() : props.tagTeam.openComments())].reverse();

  const copyForAgent = (): void => {
    const didSucceed = copyContent(
      formatComments({
        comments: props.tagTeam.openComments(),
        previewUrl: window.location.origin,
        endpoint: props.tagTeam.endpoint,
      }),
    );
    if (!didSucceed) return;
    setDidCopy(true);
    window.clearTimeout(copiedTimeoutId);
    copiedTimeoutId = window.setTimeout(() => setDidCopy(false), COPIED_FEEDBACK_MS);
  };

  return (
    <AnchoredDropdownSurface
      position={props.tagTeam.isListOpen() ? anchor() : null}
      dataAttribute="data-tag-team-list"
      onDismiss={() => props.tagTeam.setIsListOpen(false)}
    >
      <Surface shape="panel" class="flex flex-col w-[320px] max-w-[calc(100vw-16px)]">
        <div class="flex items-center px-1.5 pt-1.5">
          <TextButton
            data-tag-team-tab="open"
            aria-pressed={!isShowingResolved()}
            variant={isShowingResolved() ? "quiet" : "selected"}
            class="tabular-nums"
            onClick={() => setIsShowingResolved(false)}
          >
            Open {props.tagTeam.openComments().length}
          </TextButton>
          <TextButton
            data-tag-team-tab="resolved"
            aria-pressed={isShowingResolved()}
            variant={isShowingResolved() ? "selected" : "quiet"}
            class="tabular-nums"
            onClick={() => setIsShowingResolved(true)}
          >
            Resolved {resolvedComments().length}
          </TextButton>
          <Show when={props.tagTeam.openComments().length > 0 && !isShowingResolved()}>
            <TextButton data-tag-team-copy class="ml-auto" onClick={copyForAgent}>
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
              data-tag-team-empty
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
              {(comment) => <CommentRow tagTeam={props.tagTeam} comment={comment} />}
            </For>
          </div>
        </Show>
        <label class="flex items-center gap-2 px-3.5 py-1.5 [border-top-width:0.5px] border-solid border-[var(--rg-border-subtle)] text-[12px] leading-4 text-[var(--rg-text-secondary)]">
          <span class="shrink-0">Your name</span>
          <input
            placeholder="Guest"
            autocomplete="off"
            maxlength={TAG_TEAM_AUTHOR_MAX_LENGTH_CHARS}
            data-1p-ignore
            class="tag-team-field min-w-0 flex-1 h-7 bg-transparent border-none text-[13px] text-[var(--rg-text-primary)] placeholder:text-[var(--rg-text-secondary)]"
            value={props.tagTeam.author()}
            onChange={(event) => props.tagTeam.setAuthor(event.currentTarget.value.trim())}
          />
        </label>
      </Surface>
    </AnchoredDropdownSurface>
  );
};
