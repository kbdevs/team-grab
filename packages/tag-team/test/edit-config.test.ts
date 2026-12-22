import { describe, expect, test } from "vite-plus/test";
import { addToNextConfig } from "../src/install/add-to-next-config.js";
import { addToViteConfig } from "../src/install/add-to-vite-config.js";

describe("adding the plugin to a Vite config", () => {
  test("keeps the file's own quotes, semicolons and layout", () => {
    expect(
      addToViteConfig(`/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
})
`),
    ).toBe(`/// <reference types="vitest/config" />
import { tagTeam } from 'tag-team-react-grab/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [tagTeam(), react()],
})
`);
  });

  test("goes into Vite's own list, one plugin per line if that's how it is written", () => {
    expect(
      addToViteConfig(`import { defineConfig } from "vite";

export default defineConfig(({ command }) => {
  // plugins: [notThisOne()]
  return {
    build: { rolldownOptions: { plugins: [visualizer()] } },
    worker: {
      plugins: () => [wasm()],
    },
    plugins: [
      tanstackStart({ plugins: ["a"] }),
      react(),
    ],
  };
});
`),
    ).toBe(`import { tagTeam } from "tag-team-react-grab/vite";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => {
  // plugins: [notThisOne()]
  return {
    build: { rolldownOptions: { plugins: [visualizer()] } },
    worker: {
      plugins: () => [wasm()],
    },
    plugins: [
      tagTeam(),
      tanstackStart({ plugins: ["a"] }),
      react(),
    ],
  };
});
`);
  });

  test("fills an empty list and works without imports", () => {
    expect(addToViteConfig("export default { plugins: [] };\n")).toBe(
      'import { tagTeam } from "tag-team-react-grab/vite";\n\nexport default { plugins: [tagTeam()] };\n',
    );
  });

  test.each([
    ["no plugin list", "export default defineConfig({ base: '/app' });"],
    ["a list kept elsewhere", "const plugins = [react()];\nexport default { plugins };"],
    ["two lists", "const a = { plugins: [] };\nconst b = { plugins: [] };\nexport default a;"],
    ["only a nested list", "export default { css: { postcss: { plugins: [autoprefixer()] } } };"],
  ])("leaves a config with %s to a person", (_name, source) => {
    expect(addToViteConfig(source)).toBeNull();
  });
});

describe("wrapping a Next.js config", () => {
  test("wraps what a TypeScript config exports", () => {
    expect(
      addToNextConfig(`import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
};

export default nextConfig;
`),
    ).toBe(`import { withTagTeam } from "tag-team-react-grab/next";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
};

export default withTagTeam(nextConfig);
`);
  });

  test("wraps CommonJS configs, keeping the type comment on the config", () => {
    expect(
      addToNextConfig(`// @ts-check

/** @type {import('next').NextConfig} */
const nextConfig = {}

module.exports = nextConfig
`),
    ).toBe(`// @ts-check

const { withTagTeam } = require("tag-team-react-grab/next");

/** @type {import('next').NextConfig} */
const nextConfig = {}

module.exports = withTagTeam(nextConfig)
`);
  });

  test("wraps other wrappers, objects and functions", () => {
    const wrap = (source: string) => addToNextConfig(source)?.split("\n\n").slice(1).join("\n\n");
    expect(wrap("export default withMDX({ page: ['mdx'] })(nextConfig);\n")).toBe(
      "export default withTagTeam(withMDX({ page: ['mdx'] })(nextConfig));\n",
    );
    expect(wrap("export default {\n  env: { a: ';' },\n} satisfies NextConfig;\n")).toBe(
      "export default withTagTeam({\n  env: { a: ';' },\n} satisfies NextConfig);\n",
    );
    expect(wrap("export default async (phase) => {\n  return {};\n};\n")).toBe(
      "export default withTagTeam(async (phase) => {\n  return {};\n});\n",
    );
    expect(wrap("module.exports = withPlugins(\n  [a, b],\n  config,\n)\nconsole.log(1)\n")).toBe(
      "module.exports = withTagTeam(withPlugins(\n  [a, b],\n  config,\n))\nconsole.log(1)\n",
    );
  });

  test.each([
    ["a declared function", "export default async function config() {\n  return {};\n}\n"],
    ["no export", "const nextConfig = {};\n"],
    ["an export in a comment", "// export default nextConfig;\nexports.default = {};\n"],
  ])("leaves a config with %s to a person", (_name, source) => {
    expect(addToNextConfig(source)).toBeNull();
  });
});
