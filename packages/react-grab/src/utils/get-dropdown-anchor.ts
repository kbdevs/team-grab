import type { DropdownAnchor } from "../types.js";
import { getNearestEdge } from "./get-nearest-edge.js";

export const getDropdownAnchor = (toolbarElement: Element): DropdownAnchor => {
  const toolbarRect = toolbarElement.getBoundingClientRect();
  const edge = getNearestEdge(toolbarRect);

  if (edge === "left" || edge === "right") {
    return {
      x: edge === "left" ? toolbarRect.right : toolbarRect.left,
      y: toolbarRect.top + toolbarRect.height / 2,
      edge,
    };
  }

  return {
    x: toolbarRect.left + toolbarRect.width / 2,
    y: edge === "top" ? toolbarRect.bottom : toolbarRect.top,
    edge,
  };
};
