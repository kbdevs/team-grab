import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, test } from "vite-plus/test";
import { getPreviewLink } from "../src/project/get-preview-link.js";

const cliPath = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const toolPath = fileURLToPath(new URL("./stand-ins/tool.mjs", import.meta.url));
const commentServerPath = fileURLToPath(new URL("./stand-ins/comment-server.mjs", import.meta.url));
const { version }: { version: string } = JSON.parse(
  fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

const VITE_CONFIG = `import { defineConfig } from "vite";

export default defineConfig({
  plugins: [],
});
`;

interface ToolCall {
  tool: string;
  arguments: string[];
  config?: { name: string };
  secrets?: { PROJECT_KEY: string };
  hasWorker?: boolean;
  hasOverlay?: boolean;
}

interface RunResult {
  status: number;
  output: string;
  toolCalls: ToolCall[];
}

const testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "team-grab-init-"));
afterAll(() => fs.rmSync(testDirectory, { recursive: true, force: true }));

const createApp = (files: Record<string, string>) => {
  const root = fs.mkdtempSync(path.join(testDirectory, "test-"));
  const directory = path.join(root, "app");
  const toolDirectory = path.join(root, "tools");
  fs.mkdirSync(toolDirectory);
  for (const tool of ["npx", "npm", "pnpm", "yarn", "bun"]) {
    fs.copyFileSync(toolPath, path.join(toolDirectory, tool));
    fs.chmodSync(path.join(toolDirectory, tool), 0o755);
  }
  for (const [fileName, contents] of Object.entries(files)) {
    const filePath = path.join(directory, fileName);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, contents);
  }

  return {
    directory,
    read: (fileName: string): string => fs.readFileSync(path.join(directory, fileName), "utf8"),
    getKeyPath: (host: string): string => path.join(root, ".team-grab/keys", host),
    // Not spawnSync, so the tests in this file can run side by side.
    run: async (
      cliArguments: string[],
      environment: Record<string, string> = {},
    ): Promise<RunResult> => {
      const logPath = path.join(root, "calls.ndjson");
      fs.rmSync(logPath, { force: true });
      const { status, output } = await new Promise<Omit<RunResult, "toolCalls">>((resolve) => {
        execFile(
          process.execPath,
          ["--import", commentServerPath, cliPath, ...cliArguments],
          {
            cwd: directory,
            env: {
              HOME: root,
              PATH: [toolDirectory, path.dirname(process.execPath), "/usr/bin", "/bin"].join(":"),
              STAND_IN_LOG: logPath,
              ...environment,
            },
          },
          (error, stdout, stderr) =>
            resolve({ status: Number(error?.code ?? 0), output: `${stdout}${stderr}` }),
        );
      });
      const log = fs.existsSync(logPath) ? fs.readFileSync(logPath, "utf8") : "";
      return {
        status,
        output,
        toolCalls: log
          .split("\n")
          .filter(Boolean)
          .map((line): ToolCall => JSON.parse(line)),
      };
    },
  };
};

const createViteApp = (files: Record<string, string> = {}) =>
  createApp({
    "package.json": JSON.stringify({ name: "@acme/Web App", devDependencies: { vite: "^8.0.0" } }),
    "vite.config.ts": VITE_CONFIG,
    ...files,
  });

describe.concurrent("team-grab init", () => {
  test("sets up a comment server, the package and the config in one go", async () => {
    const app = createViteApp();
    const { status, output, toolCalls } = await app.run(["init", "--deploy"]);
    expect(status, output).toBe(0);

    const [deployCall, installCall] = toolCalls;
    expect(deployCall).toMatchObject({
      tool: "npx",
      arguments: ["--yes", "wrangler@4", "deploy", "--secrets-file", "secrets.json"],
      hasWorker: true,
      hasOverlay: true,
    });
    const name = deployCall.config?.name ?? "";
    const projectKey = deployCall.secrets?.PROJECT_KEY ?? "";
    expect(name).toMatch(/^team-grab-acme-web-app-[0-9a-f]{4}$/);
    expect(projectKey).toMatch(/^[\w-]{22}$/);
    // Wrangler prints the config, and people share what is in their terminal.
    expect(JSON.stringify(deployCall.config)).not.toContain(projectKey);
    expect(output).not.toContain(projectKey);
    expect(installCall).toEqual({
      tool: "npm",
      arguments: ["install", "-D", `team-grab@^${version}`],
    });

    const host = `${name}.example.workers.dev`;
    expect(JSON.parse(app.read("team-grab.json"))).toEqual({ server: `https://${host}` });
    expect(app.read("vite.config.ts")).toContain("plugins: [teamGrab()]");
    expect(output).toContain("Changed:\n  package.json\n  team-grab.json\n  vite.config.ts");

    const keyPath = app.getKeyPath(host);
    expect(fs.statSync(keyPath).mode & 0o777).toBe(0o600);
    expect(fs.statSync(path.dirname(keyPath)).mode & 0o777).toBe(0o700);
    expect(output).toContain(" key | npx vercel env add TEAM_GRAB_KEY");
    expect((await app.run(["key"])).output).toBe(`${projectKey}\n`);
  });

  test("changes nothing the second time", async () => {
    const app = createViteApp();
    await app.run(["init", "--deploy"]);
    const before = [app.read("team-grab.json"), app.read("vite.config.ts")];
    const { status, output, toolCalls } = await app.run(["init"]);
    expect(status, output).toBe(0);
    expect(output).toContain("nothing changed");
    expect(toolCalls).toEqual([]);
    expect([app.read("team-grab.json"), app.read("vite.config.ts")]).toEqual(before);
  });

  test("leaves the project alone when the deploy fails", async () => {
    const app = createViteApp();
    const { status, output, toolCalls } = await app.run(["init", "--deploy"], {
      STAND_IN_DEPLOY_FAILS: "true",
    });
    expect(status).toBe(1);
    expect(output).toContain("npx wrangler@4 login");
    expect(toolCalls).toHaveLength(1);
    expect(fs.readdirSync(app.directory).sort()).toEqual(["package.json", "vite.config.ts"]);
    expect(app.read("vite.config.ts")).toBe(VITE_CONFIG);
  });

  test("doesn't deploy anything for an agent that hasn't been told to", async () => {
    const app = createViteApp();
    const { status, output, toolCalls } = await app.run(["init"]);
    expect(status).toBe(1);
    expect(output).toContain("init --deploy");
    expect(output).toContain("init --server <address>");
    expect(toolCalls).toEqual([]);
  });

  test("uses a server that is already there", async () => {
    const app = createViteApp();
    for (const [address, problem] of [
      ["comments.example.com/secret", "isn’t complete"],
      ["https://comments.example.com/secret", "is only https://comments.example.com."],
    ]) {
      const { status, output } = await app.run(["init", "--server", address]);
      expect(status).toBe(1);
      expect(output).toContain(problem);
      expect(output).not.toContain("secret");
    }

    const { toolCalls } = await app.run(["init", "--server", "https://comments.example.com/"]);
    expect(toolCalls.map(({ tool }) => tool)).toEqual(["npm"]);
    expect(JSON.parse(app.read("team-grab.json"))).toEqual({
      server: "https://comments.example.com",
    });
    const { status, output } = await app.run(["key"]);
    expect(status).toBe(1);
    expect(output).toContain("doesn’t have the key to https://comments.example.com.");
  });

  test.each([
    ["pnpm-lock.yaml", "pnpm", ["add", "-D"]],
    ["yarn.lock", "yarn", ["add", "-D"]],
    ["bun.lock", "bun", ["add", "-D"]],
    ["package-lock.json", "npm", ["install", "-D"]],
  ])("with a %s it installs through %s", async (lockfile, tool, expectedArguments) => {
    const { toolCalls } = await createViteApp({ [lockfile]: "" }).run(["init", "--deploy"]);
    expect(toolCalls[1].tool).toBe(tool);
    expect(toolCalls[1].arguments.slice(0, -1)).toEqual(expectedArguments);
  });

  test("writes down a production branch with an unusual name", async () => {
    const app = createViteApp();
    const git = (...gitArguments: string[]) =>
      execFileSync("git", gitArguments, { cwd: app.directory });
    git("init", "--quiet");
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/release");
    await app.run(["init", "--deploy"]);
    expect(JSON.parse(app.read("team-grab.json")).productionBranch).toBe("release");
  });

  test("explains the edit when it can't make it", async () => {
    const viteConfig = "export default makeConfig();\n";
    const app = createViteApp({ "vite.config.ts": viteConfig });
    const { status, output } = await app.run(["init", "--deploy"]);
    expect(status).toBe(0);
    expect(app.read("vite.config.ts")).toBe(viteConfig);
    expect(output).toContain('import { teamGrab } from "team-grab/vite";');
  });

  test("says what Turborepo needs to know, and only in a repository that uses it", async () => {
    const withoutTurborepo = await createViteApp().run(["init", "--deploy"]);
    expect(withoutTurborepo.output).not.toContain("turbo.json");
    const { output } = await createViteApp({ "turbo.json": "{}" }).run(["init", "--deploy"]);
    expect(output).toContain('"env": ["TEAM_GRAB", "TEAM_GRAB_KEY", "VERCEL_ENV", ');
    expect(output).toContain('"passThroughEnv": ["VERCEL_URL", ');
  });

  test("tells other kinds of app what to add to their build, or to their pages", async () => {
    const app = createApp({ "package.json": JSON.stringify({ name: "blog" }) });
    const { output, toolCalls } = await app.run(["init", "--deploy"]);
    expect(output).toContain("\n  && team-grab inject dist\n");
    expect(output).toMatch(/This prints it:\n\n  .* script\n/);
    expect(toolCalls.map(({ tool }) => tool)).toEqual(["npx", "npm"]);

    const { server } = JSON.parse(app.read("team-grab.json"));
    const siteLink = getPreviewLink({ server, projectKey: "the-key" }, "");
    const script = await app.run(["script"], { TEAM_GRAB_KEY: "the-key" });
    expect(script.output).toBe(`${siteLink}/team-grab.js\n`);
  });

  test("has nothing left to say to a site that already has the build step", async () => {
    const app = createApp({
      "package.json": JSON.stringify({
        name: "old-name",
        scripts: { build: "eleventy && team-grab inject _site" },
        devDependencies: { "team-grab": "*" },
      }),
    });
    const { output, toolCalls } = await app.run(["init", "--deploy", "--name", "Docs site"]);
    expect(toolCalls).toHaveLength(1);
    expect(toolCalls[0].config?.name).toMatch(/^team-grab-docs-site-[0-9a-f]{4}$/);
    expect(output).toContain("Changed:\n  team-grab.json\n\nGive your host the key");
    expect(output).not.toContain("by hand");
  });

  test("works for a site without a package.json, as long as it's in a repository", async () => {
    const app = createApp({ "hugo.toml": "" });
    const refused = await app.run(["init", "--deploy"]);
    expect(refused.status).toBe(1);
    expect(refused.output).toContain("There’s no app here");
    expect(refused.toolCalls).toEqual([]);

    execFileSync("git", ["init", "--quiet"], { cwd: app.directory });
    const { status, output, toolCalls } = await app.run(["init", "--deploy"]);
    expect(status, output).toBe(0);
    expect(output).toContain(`\n  && npx --yes team-grab@${version} inject dist\n`);
    expect(toolCalls.map(({ tool }) => tool)).toEqual(["npx"]);
    expect(fs.readdirSync(app.directory).sort()).toEqual([".git", "hugo.toml", "team-grab.json"]);
  });

  test.each([
    ["16.3.0", ["next.config.mjs", "node_modules", "package.json", "team-grab.json"]],
    [
      "15.5.2",
      [
        "instrumentation-client.js",
        "next.config.mjs",
        "node_modules",
        "package.json",
        "team-grab.json",
      ],
    ],
  ])("a Next.js %s app gets what that version needs", async (nextVersion, expectedFiles) => {
    const app = createApp({
      "package.json": JSON.stringify({ name: "shop", dependencies: { next: nextVersion } }),
      "node_modules/next/package.json": JSON.stringify({ name: "next", version: nextVersion }),
    });
    const { status, output, toolCalls } = await app.run(["init", "--deploy"]);
    expect(status, output).toBe(0);
    // `next start` reads the config after development packages may be gone.
    expect(toolCalls[1].arguments).toEqual(["install", `team-grab@^${version}`]);
    expect(fs.readdirSync(app.directory).sort()).toEqual(expectedFiles);
    expect(app.read("next.config.mjs")).toContain("export default withTeamGrab({});");
  });

  test("keeps what is already in an instrumentation file", async () => {
    const app = createApp({
      "package.json": JSON.stringify({ name: "shop", dependencies: { next: "15.5.2" } }),
      "node_modules/next/package.json": JSON.stringify({ name: "next", version: "15.5.2" }),
      "next.config.ts": "export default {};\n",
      "src/app/layout.tsx": "",
      "src/instrumentation-client.ts": "import posthog from 'posthog-js'\n\nposthog.init()\n",
    });
    await app.run(["init", "--deploy"]);
    expect(app.read("src/instrumentation-client.ts")).toBe(
      "import 'team-grab/next-client'\nimport posthog from 'posthog-js'\n\nposthog.init()\n",
    );
  });
});

describe.concurrent("team-grab deploy", () => {
  test("updates the same server, with the same key", async () => {
    const app = createViteApp();
    const { toolCalls: firstCalls } = await app.run(["init", "--deploy"]);
    const { status, output, toolCalls } = await app.run(["deploy"]);
    expect(status, output).toBe(0);
    expect(toolCalls).toHaveLength(1);
    expect(toolCalls[0].config).toEqual(firstCalls[0].config);
    expect(toolCalls[0].secrets).toEqual(firstCalls[0].secrets);
  });

  test("asks for the name of a server on its own domain", async () => {
    const app = createViteApp({
      "team-grab.json": JSON.stringify({ server: "https://comments.acme.com" }),
    });
    const environment = { TEAM_GRAB_KEY: "the-key" };
    const refused = await app.run(["deploy"], environment);
    expect(refused.status).toBe(1);
    expect(refused.output).toContain("deploy --name");
    const { toolCalls } = await app.run(["deploy", "--name", "team-grab-acme"], environment);
    expect(toolCalls[0].config?.name).toBe("team-grab-acme");
    expect(toolCalls[0].secrets).toEqual({ PROJECT_KEY: "the-key" });
  });

  test("leaves the server alone on a computer that doesn't have the key", async () => {
    const app = createViteApp({
      "team-grab.json": JSON.stringify({ server: "https://team-grab-x.example.workers.dev" }),
    });
    const { status, output, toolCalls } = await app.run(["deploy"]);
    expect(status).toBe(1);
    expect(output).toContain("Set it as TEAM_GRAB_KEY.");
    expect(toolCalls).toEqual([]);
  });

  test("notices when Wrangler is signed in to another account", async () => {
    const server = "https://team-grab-x.my-account.workers.dev";
    const app = createViteApp({ "team-grab.json": JSON.stringify({ server }) });
    const { status, output } = await app.run(["deploy", "--new-key"]);
    expect(status).toBe(1);
    expect(output).toContain("there is a new one at https://team-grab-x.example.workers.dev");
    expect((await app.run(["key"])).status).toBe(1);
  });

  test("replaces the key without showing it", async () => {
    const app = createViteApp();
    await app.run(["init", "--deploy"]);
    const { output: oldKey } = await app.run(["key"]);

    const failed = await app.run(["deploy", "--new-key"], { STAND_IN_DEPLOY_FAILS: "true" });
    expect(failed.status).toBe(1);
    expect((await app.run(["key"])).output).toBe(oldKey);

    const { status, output, toolCalls } = await app.run(["deploy", "--new-key"]);
    expect(status, output).toBe(0);
    const newKey = toolCalls[0].secrets?.PROJECT_KEY ?? "";
    expect(newKey).toMatch(/^[\w-]{22}$/);
    expect(newKey).not.toBe(oldKey.trim());
    expect(output).not.toContain(newKey);
    expect(output).toContain("The old one no longer works");
    expect((await app.run(["key"])).output).toBe(`${newKey}\n`);
    expect((await app.run(["deploy"])).toolCalls[0].secrets).toEqual({ PROJECT_KEY: newKey });
  });

  test("points to init in a project without a server", async () => {
    const { status, output } = await createViteApp().run(["deploy"]);
    expect(status).toBe(1);
    expect(output).toContain("has no comment server yet");
  });
});
