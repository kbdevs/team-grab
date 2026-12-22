import { createMemo, untrack, type Accessor } from "solid-js";
import type { OverlayBounds, Position } from "../types.js";
import { createElementBounds } from "../utils/create-element-bounds.js";
import { isElementConnected } from "../utils/is-element-connected.js";
import { PIN_EDGE_MARGIN_PX, PIN_SIZE_PX } from "./constants.js";
import { createMovementClock } from "./create-movement-clock.js";
import type { TeamGrabAnchor } from "./protocol.js";
import { getCardOffset } from "./utils/get-card-offset.js";

export interface PlacedPin {
  key: string;
  element: Element;
  anchor: TeamGrabAnchor;
}

interface CardSize {
  width: number;
  height: number;
}

interface OverlayLayoutOptions {
  host: HTMLElement;
  pins: Accessor<PlacedPin[]>;
  outlinedElements: Accessor<Element[]>;
  openPinKey: Accessor<string | null>;
  cardSize: Accessor<CardSize>;
  viewportVersion: Accessor<number>;
}

const isOverlapping = (position: Position, otherPosition: Position): boolean =>
  Math.abs(position.x - otherPosition.x) < PIN_SIZE_PX &&
  Math.abs(position.y - otherPosition.y) < PIN_SIZE_PX;

// All positions are relative to the host, which scrolls with the document, so
// pins stay glued to the page while it scrolls instead of chasing it.
export const createOverlayLayout = (options: OverlayLayoutOptions) => {
  const trackedElements = createMemo(() => [
    ...new Set([...options.pins().map(({ element }) => element), ...options.outlinedElements()]),
  ]);
  const movementCount = createMovementClock(trackedElements);

  const pinPositions = createMemo((previousPositions: Map<string, Position>) => {
    movementCount();
    const origin = options.host.getBoundingClientRect();
    const pageBounds = document.documentElement.getBoundingClientRect();
    // A pin past the document's edge would add a scrollbar to the page.
    const minimumX = pageBounds.left + PIN_EDGE_MARGIN_PX;
    const maximumX = pageBounds.left + document.documentElement.scrollWidth - PIN_SIZE_PX;
    const minimumY = pageBounds.top + PIN_SIZE_PX + PIN_EDGE_MARGIN_PX;

    const positions = new Map<string, Position>();
    for (const { key, element, anchor } of options.pins()) {
      const previousPosition = previousPositions.get(key);
      // The page replaced the element. Hold still until it's found again, so a
      // card someone is writing in doesn't jump to the corner.
      if (previousPosition && !isElementConnected(element)) {
        positions.set(key, previousPosition);
        continue;
      }
      const bounds = createElementBounds(element);
      const position: Position = {
        x: Math.min(
          maximumX - PIN_EDGE_MARGIN_PX,
          Math.max(minimumX, bounds.x + bounds.width * anchor.x),
        ),
        y: Math.max(minimumY, bounds.y + bounds.height * anchor.y),
      };
      position.x -= origin.x;
      position.y -= origin.y;
      while ([...positions.values()].some((placed) => isOverlapping(position, placed))) {
        position.y += PIN_SIZE_PX;
      }
      positions.set(key, position);
    }
    return positions;
  }, new Map());

  // Placed once per opening and then moved with its pin: re-fitting it to the
  // viewport on every scroll would make it slide around under the reader.
  const cardOffset = createMemo((): Position | null => {
    const key = options.openPinKey();
    const cardSize = options.cardSize();
    options.viewportVersion();
    const pinPosition = key === null ? undefined : untrack(pinPositions).get(key);
    if (!pinPosition || cardSize.width === 0) return null;
    const origin = options.host.getBoundingClientRect();
    return getCardOffset({ x: pinPosition.x + origin.x, y: pinPosition.y + origin.y }, cardSize);
  });

  const cardPosition = createMemo((): Position | null => {
    const key = options.openPinKey();
    const pinPosition = key === null ? undefined : pinPositions().get(key);
    const offset = cardOffset();
    return pinPosition && offset
      ? { x: pinPosition.x + offset.x, y: pinPosition.y + offset.y }
      : null;
  });

  const outlines = createMemo((): OverlayBounds[] => {
    movementCount();
    const origin = options.host.getBoundingClientRect();
    return options
      .outlinedElements()
      .filter(isElementConnected)
      .map((element) => {
        const bounds = createElementBounds(element);
        return { ...bounds, x: bounds.x - origin.x, y: bounds.y - origin.y };
      });
  });

  return { pinPositions, cardPosition, outlines };
};
