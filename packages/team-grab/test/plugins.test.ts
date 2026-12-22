import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build, type Rolldown } from "vite";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { teamGrab } from "../dist/vite.js";
import { withTeamGrab } from "../src/next.js";
import { getPreviewLink } from "../src/project/get-preview-link.js";
import { createStateDirectory } from "./start-server.js";

const PREVIEW = {
  TEAM_GRAB_KEY: "the-project-key",
  VERCEL: "1",
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "fix-nav",
  VERCEL_URL: "my-app-a1b2c3.vercel.app",
};
const PRODUCTION = { VERCEL: "1", VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "main" };
const PROJECT = { server: "https://comments.example.com", projectKey: "the-project-key" };
const overlayPath = fileURLToPath(new URL("../dist/overlay.js", import.meta.url));

const setEnvironment = (environment: Record<string, string>): void => {
  for (const [name, value] of Object.entries(environment)) vi.stubEnv(name, value);
};

const createProject = (files: Record<string, string>): string => {
  // Vite compares real paths, and macOS keeps its temporary folder behind a link.
  const directory = fs.realpathSync(createStateDirectory());
  for (const [fileName, contents] of Object.entries(files)) {
    const filePath = path.join(directory, fileName);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, contents);
  }
  return directory;
};

let consoleOutput: string[] = [];
beforeEach(() => {
  consoleOutput = [];
  vi.stubEnv("TEAM_GRAB_ANNOUNCED", undefined);
  vi.stubEnv("TEAM_GRAB_HOME", createStateDirectory());
  vi.spyOn(console, "log").mockImplementation((message) => consoleOutput.push(String(message)));
  return () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  };
});

describe("the Vite plugin", () => {
  const createSite = (): string =>
    createProject({
      "index.html":
        '<!doctype html><title>Site</title><script type="module" src="/main.js"></script>',
      "main.js": 'import "./main.css"; document.body.append("Hello");',
      "main.css": "body { margin: 0 }",
      "server.js": 'export const render = () => "Hello";',
    });

  const buildSite = async (
    root: string,
    plugins: Rolldown.Plugin[],
    options: { ssr?: string; input?: string[] } = {},
  ): Promise<Map<string, string>> => {
    const result = await build({
      root,
      plugins,
      configFile: false,
      logLevel: "silent",
      build: {
        write: false,
        ssr: options.ssr,
        rollupOptions: options.input ? { input: options.input } : {},
      },
    });
    const outputs = [result].flat().flatMap((bundle) => ("output" in bundle ? bundle.output : []));
    return new Map(
      outputs.map((file) => [
        file.fileName,
        file.type === "chunk" ? file.code : String(file.source),
      ]),
    );
  };

  test("adds the overlay to a preview, off to the side", async () => {
    setEnvironment(PREVIEW);
    const files = await buildSite(createSite(), [teamGrab({ server: PROJECT.server })]);
    const overlay = [...files].find(([fileName]) => /overlay-.*\.js$/.test(fileName));
    expect(overlay?.[1].length).toBeGreaterThan(fs.statSync(overlayPath).size / 2);
    const entry = [...files].find(([fileName]) => /index-.*\.js$/.test(fileName));
    expect(entry?.[1]).toContain(getPreviewLink(PROJECT, "fix-nav"));
    expect([...files.values()].join()).not.toContain(PROJECT.projectKey);
    expect(entry?.[1].length).toBeLessThan(5_000);
    expect(consoleOutput).toEqual(["Team Grab: comments are on for this preview of fix-nav."]);
  });

  test("leaves a production build exactly as it is without the plugin", async () => {
    setEnvironment(PRODUCTION);
    const root = createSite();
    const files = await buildSite(root, [teamGrab({ server: PROJECT.server })]);
    expect(files).toEqual(await buildSite(root, []));
    expect(consoleOutput).toEqual([]);
  });

  test("stays out of server code and stylesheets", async () => {
    setEnvironment(PREVIEW);
    const root = createSite();
    const plugins = [teamGrab({ server: PROJECT.server })];
    const serverFiles = await buildSite(root, plugins, { ssr: "server.js" });
    expect([...serverFiles.values()].join()).not.toContain("TEAM_GRAB");
    const input = [path.join(root, "main.css")];
    expect(await buildSite(root, plugins, { input })).toEqual(await buildSite(root, [], { input }));
  });

  test("never breaks a build over its own settings", async () => {
    setEnvironment(PREVIEW);
    const root = createSite();
    const plainFiles = await buildSite(root, []);
    expect(await buildSite(root, [teamGrab()])).toEqual(plainFiles);
    expect(consoleOutput[0]).toContain("Run npx team-grab init");

    vi.stubEnv("TEAM_GRAB_ANNOUNCED", undefined);
    vi.stubEnv("TEAM_GRAB_KEY", undefined);
    expect(await buildSite(root, [teamGrab({ server: PROJECT.server })])).toEqual(plainFiles);
    expect(consoleOutput[1]).toContain("settings for previews as TEAM_GRAB_KEY");

    vi.stubEnv("TEAM_GRAB_ANNOUNCED", undefined);
    fs.writeFileSync(path.join(root, "team-grab.json"), "{ nope");
    expect(await buildSite(root, [teamGrab()])).toEqual(plainFiles);
    expect(consoleOutput[2]).toContain("isn’t valid JSON");
  });

  test("doesn't take a key from the repository, and doesn't print it either", async () => {
    setEnvironment(PREVIEW);
    const root = createSite();
    const settings = { server: `${PROJECT.server}/${PROJECT.projectKey}` };
    fs.writeFileSync(path.join(root, "team-grab.json"), JSON.stringify(settings));
    expect(await buildSite(root, [teamGrab()])).toEqual(await buildSite(root, []));
    expect(consoleOutput[0]).toContain(`is only ${PROJECT.server}. Remove what comes after it.`);
    expect(consoleOutput[0]).toContain("deploy --new-key");
    expect(consoleOutput[0]).not.toContain(PROJECT.projectKey);
  });
});

describe("the Next.js wrapper", () => {
  const startInProject = (nextVersion: string): void => {
    const directory = createProject({
      "package.json": "{}",
      "team-grab.json": JSON.stringify({ server: PROJECT.server }),
      "node_modules/next/package.json": JSON.stringify({ version: nextVersion }),
    });
    vi.spyOn(process, "cwd").mockReturnValue(directory);
  };
  const nextConfig = {
    output: "export",
    env: { MODE: "x" },
    instrumentationClientInject: ["analytics"],
  };

  test("adds itself next to what the config already has", () => {
    startInProject("16.3.0");
    setEnvironment(PREVIEW);
    const { env, ...config } = withTeamGrab(nextConfig);
    expect(config).toEqual({
      output: "export",
      instrumentationClientInject: ["analytics", "team-grab/next-client"],
    });
    expect(env.MODE).toBe("x");
    expect(JSON.parse(Object(env).TEAM_GRAB_PREVIEW)).toEqual({
      link: getPreviewLink(PROJECT, "fix-nav"),
      hosts: ["my-app-a1b2c3.vercel.app"],
    });
  });

  test("hands a production config back untouched", () => {
    startInProject("16.3.0");
    setEnvironment(PRODUCTION);
    expect(withTeamGrab(nextConfig)).toBe(nextConfig);
  });

  test("works around older versions, which can't load extra code by themselves", () => {
    startInProject("15.5.2");
    setEnvironment(PREVIEW);
    const config: object = withTeamGrab({});
    expect(Object.keys(config)).toEqual(["env"]);
    setEnvironment(PRODUCTION);
    // Empty instead of missing: only then does Next drop the code that reads it.
    expect(withTeamGrab({})).toEqual({ env: { TEAM_GRAB_PREVIEW: "" } });
  });

  test("wraps a config that is a function", async () => {
    startInProject("16.4.0-canary.2");
    setEnvironment(PREVIEW);
    const createConfig = withTeamGrab(async (phase: string) => ({ env: { PHASE: phase } }));
    const { env } = await createConfig("phase-production-build");
    expect(env.PHASE).toBe("phase-production-build");
    expect(Object(env).TEAM_GRAB_PREVIEW).toContain("fix-nav");
  });
});
