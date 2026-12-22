import type { Position } from "../../types.js";
import { createElementBounds } from "../../utils/create-element-bounds.js";
import { CENTER_RATIO } from "../constants.js";
import type { TeamGrabAnchor } from "../protocol.js";

const getRatio = (offset: number, size: number): number => {
  const ratio = size > 0 ? offset / size : CENTER_RATIO;
  // With several elements selected, the click can be outside the first one.
  return ratio >= 0 && ratio <= 1 ? ratio : CENTER_RATIO;
};

export const getAnchorInElement = (element: Element, position: Position): TeamGrabAnchor => {
  const bounds = createElementBounds(element);
  return {
    x: getRatio(position.x - bounds.x, bounds.width),
    y: getRatio(position.y - bounds.y, bounds.height),
  };
};
