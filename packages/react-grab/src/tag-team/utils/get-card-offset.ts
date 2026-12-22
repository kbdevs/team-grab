import type { Position } from "../../types.js";
import { clampToViewport } from "../../utils/clamp-to-viewport.js";
import { getVisualViewport } from "../../utils/get-visual-viewport.js";
import { CARD_GAP_PX, CARD_VIEWPORT_MARGIN_PX, PIN_SIZE_PX } from "../constants.js";

interface CardSize {
  width: number;
  height: number;
}

// Where the card goes relative to its pin: beside it when there is room,
// otherwise above or below so it never covers what the comment is about.
export const getCardOffset = (pin: Position, card: CardSize): Position => {
  const viewport = getVisualViewport();
  const clampLeft = (left: number): number =>
    viewport.offsetLeft +
    clampToViewport(
      left - viewport.offsetLeft,
      card.width,
      viewport.width,
      CARD_VIEWPORT_MARGIN_PX,
    );
  const clampTop = (top: number): number =>
    viewport.offsetTop +
    clampToViewport(
      top - viewport.offsetTop,
      card.height,
      viewport.height,
      CARD_VIEWPORT_MARGIN_PX,
    );

  const viewportRight = viewport.offsetLeft + viewport.width - CARD_VIEWPORT_MARGIN_PX;
  const rightOfPin = pin.x + PIN_SIZE_PX + CARD_GAP_PX;
  const leftOfPin = pin.x - CARD_GAP_PX - card.width;
  const pinTop = pin.y - PIN_SIZE_PX;
  if (rightOfPin + card.width <= viewportRight) {
    return { x: rightOfPin - pin.x, y: clampTop(pinTop) - pin.y };
  }
  if (leftOfPin >= viewport.offsetLeft + CARD_VIEWPORT_MARGIN_PX) {
    return { x: leftOfPin - pin.x, y: clampTop(pinTop) - pin.y };
  }

  const belowPin = pin.y + CARD_GAP_PX;
  const abovePin = pinTop - CARD_GAP_PX - card.height;
  const hasRoomBelow = belowPin + card.height <= viewport.offsetTop + viewport.height;
  return {
    x: clampLeft(pin.x) - pin.x,
    y: clampTop(hasRoomBelow ? belowPin : abovePin) - pin.y,
  };
};
