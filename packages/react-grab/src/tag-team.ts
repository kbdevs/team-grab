import { init } from "./core/index.js";
import { getGlobalApi, setGlobalApi } from "./global-api.js";
import { startTagTeam } from "./tag-team/start-tag-team.js";
import { findEndpoint } from "./tag-team/utils/find-endpoint.js";

declare global {
  interface Window {
    __TAG_TEAM__?: boolean;
  }
}

const endpoint = typeof window === "undefined" ? null : findEndpoint();

if (endpoint && !window.__TAG_TEAM__) {
  window.__TAG_TEAM__ = true;
  // React Grab's version check would send the address of a private preview to
  // react-grab.com.
  const api = init({ telemetry: false });
  setGlobalApi(api);
  window.dispatchEvent(new CustomEvent("react-grab:init", { detail: getGlobalApi() }));
  startTagTeam(api, endpoint);
}

// Frameworks that render the whole document compare it with the server's HTML,
// so leave no trace of the added tag by the time they do.
if (typeof document !== "undefined") document.currentScript?.remove();
