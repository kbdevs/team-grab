import { scheduleHostAttachment } from "../../utils/mount-root.js";
import { HOST_CHECK_INTERVAL_MS } from "../constants.js";

// Frameworks that render the whole document can throw the host out while they
// start up or change pages. Only put it back when it's gone: moving it while
// it's attached would take focus away from someone who is typing.
export const keepAttached = (host: HTMLElement): void => {
  scheduleHostAttachment(host);
  window.setInterval(() => {
    if (document.readyState !== "loading" && !host.isConnected) document.body?.append(host);
  }, HOST_CHECK_INTERVAL_MS);
};
