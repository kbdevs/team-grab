import type { Component } from "solid-js";
import { cn } from "../../utils/cn.js";

interface ToolbarLabelProps {
  text: string;
  activeText: string;
  isActive: boolean;
}

// Both words share one grid cell, so switching between them never resizes the
// toolbar under the pointer.
export const ToolbarLabel: Component<ToolbarLabelProps> = (props) => (
  <span class="ml-1.5 grid text-[13px] leading-4 font-medium text-[var(--rg-text-primary)]">
    <span
      class={cn("col-start-1 row-start-1", props.isActive && "invisible")}
      textContent={props.text}
    />
    <span
      class={cn("col-start-1 row-start-1", !props.isActive && "invisible")}
      textContent={props.activeText}
    />
  </span>
);
