// Dialogs that trap focus pull it back as soon as it lands outside them, which
// makes it impossible to type a comment about a dialog. Menus close when they
// lose it. This runs before any listener of the page, so as far as the page can
// tell, focus never left.
export const hideFocusFromPage = (host: HTMLElement): void => {
  const hideFocusChange = (event: FocusEvent): void => {
    if (event.target === host || event.relatedTarget === host) event.stopImmediatePropagation();
  };
  window.addEventListener("focusin", hideFocusChange, { capture: true });
  window.addEventListener("focusout", hideFocusChange, { capture: true });
};
