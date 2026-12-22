import { splitProps, type Component, type JSX } from "solid-js";
import { cn } from "../../utils/cn.js";
import { createVariants } from "../../utils/create-variants.js";

const textButtonVariants = createVariants(
  "relative team-grab-hit-area focus-ring shrink-0 inline-flex items-center justify-center h-7 rounded-lg text-[13px] leading-4 font-medium cursor-pointer transition-[scale,background-color,color,opacity] duration-150 ease-out active:scale-[0.97] disabled:opacity-40 disabled:cursor-default",
  {
    variants: {
      variant: {
        primary: "px-2.5 bg-[var(--rg-submit-bg)] text-[var(--rg-submit-fg)]",
        quiet:
          "px-2 text-[var(--rg-text-secondary)] hover:bg-[var(--rg-surface-hover)] hover:text-[var(--rg-text-primary)]",
        selected: "px-2 text-[var(--rg-text-primary)]",
      },
    },
    defaultVariants: { variant: "quiet" },
  },
);

interface TextButtonProps extends JSX.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "quiet" | "selected";
}

export const TextButton: Component<TextButtonProps> = (props) => {
  const [local, rest] = splitProps(props, ["variant", "class", "type"]);
  return (
    <button
      type={local.type ?? "button"}
      class={cn(textButtonVariants({ variant: local.variant }), local.class)}
      {...rest}
    />
  );
};
