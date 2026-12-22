import { defineConfig, devices, type Project } from "@playwright/test";
import type { WorkerOptions } from "./e2e/fixtures.js";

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

// Commenting has to feel the same however Team Grab got into the page, so both
// ways run the same specs, plus the ones about that way.
const inBothModes = (project: Project): Array<Project<object, WorkerOptions>> =>
  (["shared", "installed"] as const).map((mode) => ({
    ...project,
    name: mode === "shared" ? project.name : `${project.name}-installed`,
    use: { ...project.use, mode },
    testIgnore: [
      project.testIgnore ?? [],
      mode === "shared" ? /installed\.spec\.ts/ : /command-line\.spec\.ts/,
    ].flat(),
  }));

export default defineConfig<object, WorkerOptions>({
  testDir: "./e2e",
  globalSetup: "./e2e/build-site.ts",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: 4,
  timeout: 20_000,
  expect: { timeout: 8_000 },
  reporter: "list",
  use: { actionTimeout: 5_000 },
  projects: [...chromeProjects, ...(process.env.ALL_BROWSERS ? otherProjects : [])].flatMap(
    inBothModes,
  ),
});
