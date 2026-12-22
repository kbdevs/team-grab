import type { Component } from "solid-js";

interface IconCommentProps {
  size?: number;
  class?: string;
}

export const IconComment: Component<IconCommentProps> = (props) => {
  const size = () => props.size ?? 14;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size()}
      height={size()}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      class={props.class}
    >
      <path d="M12 3C6.477 3 2 6.91 2 11.733c0 2.63 1.332 4.988 3.434 6.59-.13 1.02-.556 1.93-1.228 2.68-.38.425-.09 1.107.48 1.074 1.93-.11 3.62-.73 4.93-1.77.77.156 1.567.238 2.384.238 5.523 0 10-3.91 10-8.812C22 6.91 17.523 3 12 3Z" />
    </svg>
  );
};
