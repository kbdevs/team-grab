import { createEffect, createSignal, onCleanup, type Accessor } from "solid-js";
import { PINNED_ELEMENT_MARGIN_PX } from "./constants.js";

// Hidden tabs, closed menus and rows scrolled out of a list all still have a
// position. The observer accounts for every clipping ancestor, so pins don't
// float over unrelated parts of the page.
export const createVisibleElements = (elements: Accessor<Element[]>): Accessor<Set<Element>> => {
  const [visibleElements, setVisibleElements] = createSignal(new Set<Element>());

  createEffect(() => {
    const observedElements = elements();
    // Elements that stay keep their state, so pins don't blink on every update.
    setVisibleElements(
      (previousElements) =>
        new Set(observedElements.filter((element) => previousElements.has(element))),
    );
    const observer = new IntersectionObserver(
      (entries) => {
        setVisibleElements((previousElements) => {
          const nextElements = new Set(previousElements);
          for (const entry of entries) {
            if (entry.isIntersecting) nextElements.add(entry.target);
            else nextElements.delete(entry.target);
          }
          return nextElements;
        });
      },
      { rootMargin: `${PINNED_ELEMENT_MARGIN_PX}px` },
    );
    for (const element of observedElements) observer.observe(element);
    onCleanup(() => observer.disconnect());
  });

  return visibleElements;
};
