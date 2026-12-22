import { init } from "./core/index.js";
import { getGlobalApi, setGlobalApi } from "./global-api.js";
import { startTeamGrab } from "./team-grab/start-team-grab.js";
import { findEndpoint } from "./team-grab/utils/find-endpoint.js";

declare global {
  interface Window {
    __TEAM_GRAB__?: boolean;
  }
}

// Browsers say when a script is driving them. End-to-end tests and screenshots
// of a preview should get the site as it is.
const endpoint = typeof window === "undefined" || navigator.webdriver ? null : findEndpoint();

if (endpoint && !window.__TEAM_GRAB__) {
  window.__TEAM_GRAB__ = true;
  // React Grab's version check would send the address of a private preview to
  // react-grab.com.
  const api = init({ telemetry: false });
  setGlobalApi(api);
  window.dispatchEvent(new CustomEvent("react-grab:init", { detail: getGlobalApi() }));
  startTeamGrab(api, endpoint);
}

// Frameworks that render the whole document compare it with the server's HTML,
// so leave no trace of the added tag by the time they do.
if (typeof document !== "undefined") document.currentScript?.remove();
