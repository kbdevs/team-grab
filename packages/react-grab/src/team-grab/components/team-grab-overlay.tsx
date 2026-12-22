import {
  createMemo,
  createSignal,
  For,
  Index,
  onCleanup,
  onMount,
  Show,
  type Component,
} from "solid-js";
import { Surface } from "../../components/ui/surface.jsx";
import { OVERLAY_BORDER_COLOR_DEFAULT, OVERLAY_FILL_COLOR_DEFAULT } from "../../constants.js";
import { cn } from "../../utils/cn.js";
import { isEventFromOverlay } from "../../utils/is-event-from-overlay.js";
import { createOverlayLayout, type PlacedPin } from "../create-overlay-layout.js";
import type { TeamGrabState } from "../create-team-grab-state.js";
import { createVisibleElements } from "../create-visible-elements.js";
import { CommentList } from "./comment-list.jsx";
import { CommentThread } from "./comment-thread.jsx";
import { MessageComposer } from "./message-composer.jsx";

interface TeamGrabOverlayProps {
  teamGrab: TeamGrabState;
  host: HTMLElement;
  getToolbarElement: () => Element | null;
}

const NEW_PIN_KEY = "new";

export const TeamGrabOverlay: Component<TeamGrabOverlayProps> = (props) => {
  const [cardSize, setCardSize] = createSignal(
    { width: 0, height: 0 },
    {
      equals: (previous, next) => previous.width === next.width && previous.height === next.height,
    },
  );
  const [viewportVersion, setViewportVersion] = createSignal(0);
  const [hoveredPinKey, setHoveredPinKey] = createSignal<string | null>(null);

  const visibleElements = createVisibleElements(
    createMemo(() => props.teamGrab.locatedComments().map(({ element }) => element)),
  );
  // The comments themselves keep their identity between updates, so their pins
  // stay in the DOM and keep hover and focus when another comment comes in.
  const pinnedComments = createMemo(() =>
    props.teamGrab.locatedComments().map(({ comment }) => comment),
  );
  const openPinKey = (): string | null => {
    if (props.teamGrab.composerTarget()) return NEW_PIN_KEY;
    const thread = props.teamGrab.openThread();
    return thread ? String(thread.number) : null;
  };

  const pins = createMemo((): PlacedPin[] => {
    const placedPins: PlacedPin[] = props.teamGrab
      .locatedComments()
      .filter(
        ({ comment, element }) =>
          visibleElements().has(element) || comment.number === props.teamGrab.openThread()?.number,
      )
      .map(({ comment, element }) => ({
        key: String(comment.number),
        element,
        anchor: comment.anchor,
      }));
    const target = props.teamGrab.composerTarget();
    if (target) {
      placedPins.push({ key: NEW_PIN_KEY, element: target.elements[0], anchor: target.anchor });
    }
    return placedPins;
  });

  const outlinedElements = createMemo((): Element[] => {
    const target = props.teamGrab.composerTarget();
    if (target) return target.elements;
    const key = openPinKey() ?? hoveredPinKey();
    const pin = pins().find((placedPin) => placedPin.key === key);
    return pin ? [pin.element] : [];
  });

  const { pinPositions, cardPosition, outlines } = createOverlayLayout({
    host: props.host,
    pins,
    outlinedElements,
    openPinKey,
    cardSize,
    viewportVersion,
  });

  const isThreadLocated = (): boolean =>
    pins().some((pin) => pin.key === String(props.teamGrab.openThread()?.number));

  const cardResizeObserver = new ResizeObserver(([entry]) => {
    const [{ inlineSize, blockSize }] = entry.borderBoxSize;
    setCardSize({ width: inlineSize, height: blockSize });
  });
  let cardElement: HTMLDivElement | undefined;
  const handleCardRef = (card: HTMLDivElement): void => {
    cardElement = card;
    cardResizeObserver.disconnect();
    cardResizeObserver.observe(card);
  };

  const handlePinClick = (event: MouseEvent, number: number): void => {
    if (props.teamGrab.openThread()?.number === number) {
      props.teamGrab.closeCard();
      return;
    }
    props.teamGrab.showThread(number);
    // Opened from the keyboard: move into the thread, past the other pins.
    const isKeyboardClick = event.detail === 0;
    if (isKeyboardClick) cardElement?.focus({ preventScroll: true });
  };

  const closeCardFromKeyboard = (): void => {
    const pinSelector = `[data-team-grab-pin="${openPinKey()}"]`;
    const hadFocus = Boolean(cardElement?.matches(":focus-within"));
    props.teamGrab.closeCard();
    if (hadFocus) {
      props.host.shadowRoot
        ?.querySelector<HTMLElement>(pinSelector)
        ?.focus({ preventScroll: true });
    }
  };

  onMount(() => {
    const handleResize = (): void => {
      setViewportVersion((version) => version + 1);
    };
    // Pointer events, because after a tap browsers replay mousedown, and the
    // replay of the tap that opened the card would close it again.
    const handlePointerDown = (event: PointerEvent): void => {
      const openKey = openPinKey();
      if (openKey === null || isEventFromOverlay(event, "data-react-grab-ignore-events")) return;
      // A stray click shouldn't hide what someone is in the middle of writing.
      if (!props.teamGrab.getDraft(openKey).trim()) props.teamGrab.closeCard();
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || openPinKey() === null) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeCardFromKeyboard();
    };
    window.addEventListener("resize", handleResize);
    window.addEventListener("pointerdown", handlePointerDown, { capture: true });
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    onCleanup(() => {
      cardResizeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointerdown", handlePointerDown, { capture: true });
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
    });
  });

  return (
    <>
      <Index each={outlines()}>
        {(outline) => (
          <div
            data-team-grab-outline
            class="absolute top-0 left-0 pointer-events-none"
            style={{
              translate: `${outline().x}px ${outline().y}px`,
              width: `${outline().width}px`,
              height: `${outline().height}px`,
              "border-radius": outline().borderRadius,
              "background-color": OVERLAY_FILL_COLOR_DEFAULT,
              "box-shadow": `inset 0 0 0 1px ${OVERLAY_BORDER_COLOR_DEFAULT}`,
            }}
          />
        )}
      </Index>

      <For each={pinnedComments()}>
        {(comment) => {
          const key = String(comment.number);
          return (
            <Show when={pinPositions().get(key)}>
              {(position) => (
                <button
                  type="button"
                  data-react-grab-ignore-events
                  data-team-grab-pin={key}
                  aria-label={`Comment ${key} from ${comment.messages[0].author}: ${comment.messages[0].text}`}
                  aria-expanded={openPinKey() === key}
                  class={cn(
                    "team-grab-pin team-grab-hit-area focus-ring absolute top-0 left-0 flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full rounded-bl-[3px] font-sans text-[12px] leading-none font-semibold tabular-nums cursor-pointer select-none transition-opacity duration-150 ease-out",
                    // While picking, every click is a pick, even through a pin.
                    props.teamGrab.isSelecting()
                      ? "pointer-events-none opacity-40"
                      : "pointer-events-auto",
                    openPinKey() === key && "z-1",
                  )}
                  style={{ translate: `${position().x}px calc(${position().y}px - 100%)` }}
                  onClick={(event) => handlePinClick(event, comment.number)}
                  onPointerEnter={() => setHoveredPinKey(key)}
                  onPointerLeave={() => setHoveredPinKey(null)}
                  textContent={key}
                />
              )}
            </Show>
          );
        }}
      </For>
      <Show when={pinPositions().get(NEW_PIN_KEY)}>
        {(position) => (
          <div
            class="team-grab-pin absolute top-0 left-0 size-6 rounded-full rounded-bl-[3px] pointer-events-none"
            style={{ translate: `${position().x}px calc(${position().y}px - 100%)` }}
          />
        )}
      </Show>

      <Show when={openPinKey()} keyed>
        <div
          ref={handleCardRef}
          data-react-grab-ignore-events
          data-team-grab-card
          role="dialog"
          tabindex={-1}
          aria-label={
            props.teamGrab.composerTarget()
              ? "New comment"
              : `Comment ${props.teamGrab.openThread()?.number}`
          }
          class={cn(
            "z-2 w-[288px] max-w-[calc(100vw-16px)] font-sans antialiased [filter:var(--rg-drop-shadow)] pointer-events-auto transition-[opacity,scale] duration-150 ease-drawer starting:opacity-0 starting:scale-[0.97]",
            cardPosition() ? "absolute top-0 left-0" : "fixed left-1/2 bottom-16 -translate-x-1/2",
          )}
          style={{
            translate: cardPosition() ? `${cardPosition()?.x}px ${cardPosition()?.y}px` : undefined,
          }}
        >
          <Surface shape="panel" class="overflow-hidden">
            <Show
              when={props.teamGrab.openThread()}
              fallback={
                <Show when={props.teamGrab.composerTarget()} keyed>
                  {(target) => (
                    <MessageComposer
                      teamGrab={props.teamGrab}
                      draftKey={NEW_PIN_KEY}
                      label="Comment"
                      placeholder="Add a comment"
                      submitLabel="Post"
                      shouldFocus
                      onSubmit={(text) => props.teamGrab.submitComment(target, text)}
                    />
                  )}
                </Show>
              }
            >
              {(comment) => (
                <CommentThread
                  teamGrab={props.teamGrab}
                  comment={comment()}
                  isLocated={isThreadLocated()}
                />
              )}
            </Show>
          </Surface>
        </div>
      </Show>

      <CommentList teamGrab={props.teamGrab} getToolbarElement={props.getToolbarElement} />
      <div role="status" class="sr-only" textContent={props.teamGrab.announcement()} />
    </>
  );
};
