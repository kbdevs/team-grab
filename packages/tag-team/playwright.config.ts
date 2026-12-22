import { defineConfig, devices, type Project } from "@playwright/test";

const isCI = Boolean(process.env.CI);
const PHONE_SPEC_PATTERN = /phone\.spec\.ts/;
const chromeOptions = {
  // Use Chrome preinstalled on GitHub Actions runners.
  channel: isCI ? "chrome" : undefined,
  permissions: ["clipboard-read", "clipboard-write"],
};

const chromeProjects: Project[] = [
  {
    name: "desktop",
    use: { ...devices["Desktop Chrome"], ...chromeOptions },
    testIgnore: PHONE_SPEC_PATTERN,
  },
  {
    name: "phone",
    use: { ...devices["Pixel 7"], ...chromeOptions },
    testMatch: PHONE_SPEC_PATTERN,
  },
];

// Reviewers open a preview in whatever they have. Needs
// `playwright install webkit firefox`, so it's opt-in: ALL_BROWSERS=1.
const otherProjects: Project[] = [
  { name: "safari", use: devices["Desktop Safari"], testIgnore: PHONE_SPEC_PATTERN },
  { name: "firefox", use: devices["Desktop Firefox"], testIgnore: PHONE_SPEC_PATTERN },
  { name: "iphone", use: devices["iPhone 15"], testMatch: PHONE_SPEC_PATTERN },
];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: 4,
  timeout: 20_000,
  expect: { timeout: 8_000 },
  reporter: "list",
  use: { actionTimeout: 5_000 },
  projects: process.env.ALL_BROWSERS ? [...chromeProjects, ...otherProjects] : chromeProjects,
});
