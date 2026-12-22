import { createEffect, createSignal, onCleanup, type Accessor } from "solid-js";
import { createElementBounds } from "../utils/create-element-bounds.js";
import { nativeCancelAnimationFrame, nativeRequestAnimationFrame } from "../utils/native-raf.js";
import { BOUNDS_COORDINATE_COUNT } from "./constants.js";

// Ticks when any of the elements moves or resizes, whatever the reason: layout,
// scrolling containers, animation. There is no event for that, so it compares
// bounds every frame, but only while there is something to track.
export const createMovementClock = (trackedElements: Accessor<Element[]>): Accessor<number> => {
  const [movementCount, setMovementCount] = createSignal(0);

  createEffect(() => {
    const elements = trackedElements();
    if (elements.length === 0) return;

    const lastCoordinates = new Float64Array(elements.length * BOUNDS_COORDINATE_COUNT);
    let frameId = 0;
    const checkMovement = (): void => {
      let didMove = false;
      for (let index = 0; index < elements.length; index += 1) {
        const { x, y, width, height } = createElementBounds(elements[index]);
        const offset = index * BOUNDS_COORDINATE_COUNT;
        if (
          lastCoordinates[offset] !== x ||
          lastCoordinates[offset + 1] !== y ||
          lastCoordinates[offset + 2] !== width ||
          lastCoordinates[offset + 3] !== height
        ) {
          lastCoordinates[offset] = x;
          lastCoordinates[offset + 1] = y;
          lastCoordinates[offset + 2] = width;
          lastCoordinates[offset + 3] = height;
          didMove = true;
        }
      }
      if (didMove) setMovementCount((count) => count + 1);
      frameId = nativeRequestAnimationFrame(checkMovement);
    };
    checkMovement();
    onCleanup(() => nativeCancelAnimationFrame(frameId));
  });

  return movementCount;
};
