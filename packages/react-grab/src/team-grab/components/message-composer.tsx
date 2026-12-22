import { createSignal, onMount, Show, type Component, type JSX } from "solid-js";
import { autoResizeTextarea } from "../../utils/auto-resize-textarea.js";
import { isKeyboardEventComposing } from "../../utils/is-keyboard-event-composing.js";
import { normalizeErrorMessage } from "../../utils/normalize-error.js";
import { MESSAGE_INPUT_MAX_HEIGHT_PX } from "../constants.js";
import type { TeamGrabState } from "../create-team-grab-state.js";
import {
  TEAM_GRAB_AUTHOR_MAX_LENGTH_CHARS,
  TEAM_GRAB_MESSAGE_MAX_LENGTH_CHARS,
} from "../protocol.js";
import { TextButton } from "./text-button.jsx";

interface MessageComposerProps {
  teamGrab: TeamGrabState;
  draftKey: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  shouldFocus?: boolean;
  onSubmit: (text: string) => Promise<void>;
  secondaryActions?: JSX.Element;
}

export const MessageComposer: Component<MessageComposerProps> = (props) => {
  let textareaRef: HTMLTextAreaElement | undefined;
  const [isSending, setIsSending] = createSignal(false);
  const [errorMessage, setErrorMessage] = createSignal("");
  const [typedName, setTypedName] = createSignal("");

  const draft = () => props.teamGrab.getDraft(props.draftKey);
  const canSend = () => Boolean(draft().trim()) && !isSending();

  const submit = async (): Promise<void> => {
    if (!canSend()) return;
    const draftKey = props.draftKey;
    if (typedName().trim()) props.teamGrab.setAuthor(typedName().trim());
    setIsSending(true);
    setErrorMessage("");
    try {
      await props.onSubmit(draft().trim());
      props.teamGrab.setDraft(draftKey, "");
      if (textareaRef) autoResizeTextarea(textareaRef, MESSAGE_INPUT_MAX_HEIGHT_PX);
    } catch (error) {
      setErrorMessage(normalizeErrorMessage(error, ""));
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Enter" || event.shiftKey || isKeyboardEventComposing(event)) return;
    event.preventDefault();
    void submit();
  };

  onMount(() => {
    if (!textareaRef) return;
    autoResizeTextarea(textareaRef, MESSAGE_INPUT_MAX_HEIGHT_PX);
    if (props.shouldFocus) textareaRef.focus({ preventScroll: true });
  });

  return (
    <form
      class="flex flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <textarea
        ref={textareaRef}
        data-team-grab-input
        rows={1}
        aria-label={props.label}
        placeholder={props.placeholder}
        enterkeyhint="send"
        maxlength={TEAM_GRAB_MESSAGE_MAX_LENGTH_CHARS}
        class="team-grab-field w-full px-3 pt-2.5 pb-1 bg-transparent border-none resize-none text-[13px] leading-[18px] text-[var(--rg-text-primary)] placeholder:text-[var(--rg-text-secondary)] wrap-break-word overflow-y-auto"
        style={{ "max-height": `${MESSAGE_INPUT_MAX_HEIGHT_PX}px` }}
        value={draft()}
        onInput={(event) => {
          props.teamGrab.setDraft(props.draftKey, event.currentTarget.value);
          autoResizeTextarea(event.currentTarget, MESSAGE_INPUT_MAX_HEIGHT_PX);
        }}
        onKeyDown={handleKeyDown}
      />
      <Show when={errorMessage()}>
        <p
          role="alert"
          class="px-3 pt-1 text-[12px] leading-4 text-[var(--rg-error-text)] text-pretty"
          textContent={errorMessage()}
        />
      </Show>
      <div class="flex items-center gap-1 pl-1 pr-2 pt-1.5 pb-2">
        <Show when={!props.teamGrab.author()}>
          <input
            data-team-grab-name
            aria-label="Your name"
            placeholder="Your name"
            autocomplete="off"
            maxlength={TEAM_GRAB_AUTHOR_MAX_LENGTH_CHARS}
            data-1p-ignore
            class="team-grab-field min-w-0 flex-1 h-7 px-2 rounded-lg bg-transparent border-none text-[13px] leading-4 text-[var(--rg-text-primary)] placeholder:text-[var(--rg-text-secondary)] hover:bg-[var(--rg-surface-hover)] focus:bg-[var(--rg-surface-hover)] transition-colors"
            value={typedName()}
            onInput={(event) => setTypedName(event.currentTarget.value)}
            onKeyDown={handleKeyDown}
          />
        </Show>
        {props.secondaryActions}
        <TextButton
          type="submit"
          variant="primary"
          data-team-grab-submit
          class="ml-auto"
          disabled={!canSend()}
          aria-busy={isSending()}
        >
          {props.submitLabel}
        </TextButton>
      </div>
    </form>
  );
};
