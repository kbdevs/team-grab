import { createSignal, For, Show, type Component } from "solid-js";
import { normalizeErrorMessage } from "../../utils/normalize-error.js";
import type { TeamGrabState } from "../create-team-grab-state.js";
import type { TeamGrabComment, TeamGrabCommentAction } from "../protocol.js";
import { formatRelativeTime } from "../utils/format-relative-time.js";
import { MessageComposer } from "./message-composer.jsx";
import { TextButton } from "./text-button.jsx";

interface CommentThreadProps {
  teamGrab: TeamGrabState;
  comment: TeamGrabComment;
  isLocated: boolean;
}

export const CommentThread: Component<CommentThreadProps> = (props) => {
  const [errorMessage, setErrorMessage] = createSignal("");

  const runAction = async (action: TeamGrabCommentAction): Promise<void> => {
    setErrorMessage("");
    try {
      await props.teamGrab.submitAction(props.comment.number, action);
      if (action !== "reopen") props.teamGrab.closeCard();
    } catch (error) {
      setErrorMessage(normalizeErrorMessage(error, ""));
    }
  };

  return (
    <>
      <div
        data-team-grab-messages
        class="flex flex-col gap-3 px-3 pt-2.5 pb-3 max-h-[min(280px,45vh)] overflow-y-auto overscroll-contain"
      >
        <For each={props.comment.messages}>
          {(message) => (
            <div class="flex flex-col gap-0.5">
              <div class="flex items-baseline gap-1.5 text-[12px] leading-4">
                <span
                  class="min-w-0 truncate font-medium text-[var(--rg-text-primary)]"
                  textContent={message.author}
                />
                <time
                  class="shrink-0 tabular-nums text-[var(--rg-text-secondary)]"
                  dateTime={new Date(message.createdAt).toISOString()}
                  textContent={formatRelativeTime(message.createdAt, props.teamGrab.now())}
                />
              </div>
              <p
                class="text-[13px] leading-[18px] text-[var(--rg-text-primary)] whitespace-pre-wrap wrap-anywhere select-text cursor-text"
                textContent={message.text}
              />
            </div>
          )}
        </For>
        <Show when={!props.isLocated}>
          <p class="text-[12px] leading-4 text-[var(--rg-text-secondary)] text-pretty">
            The part of the page this points to has changed or is hidden.
          </p>
        </Show>
        <Show when={errorMessage()}>
          <p
            role="alert"
            class="text-[12px] leading-4 text-[var(--rg-error-text)] text-pretty"
            textContent={errorMessage()}
          />
        </Show>
      </div>
      <div class="[border-top-width:0.5px] border-solid border-[var(--rg-border-subtle)]">
        <MessageComposer
          teamGrab={props.teamGrab}
          draftKey={String(props.comment.number)}
          label={`Reply to comment ${props.comment.number}`}
          placeholder={props.comment.isResolved ? "Reply to reopen" : "Reply"}
          submitLabel="Reply"
          onSubmit={(text) => props.teamGrab.submitAction(props.comment.number, "reply", text)}
          secondaryActions={
            <>
              <TextButton
                data-team-grab-resolve
                onClick={() => void runAction(props.comment.isResolved ? "reopen" : "resolve")}
              >
                {props.comment.isResolved ? "Reopen" : "Resolve"}
              </TextButton>
              <Show when={props.comment.canDelete}>
                <TextButton data-team-grab-delete onClick={() => void runAction("delete")}>
                  Delete
                </TextButton>
              </Show>
            </>
          }
        />
      </div>
    </>
  );
};
