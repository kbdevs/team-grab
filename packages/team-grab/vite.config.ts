import fs from "node:fs";
import { defineConfig } from "vite-plus";
import type { PackUserConfig } from "vite-plus/pack";

const packageJson: { version: string } = JSON.parse(fs.readFileSync("package.json", "utf8"));

const sharedPack: PackUserConfig = {
  format: ["esm"],
  dts: false,
  clean: false,
  fixedExtension: false,
};

export default defineConfig({
  pack: [
    {
      ...sharedPack,
      entry: ["src/cli.ts"],
      platform: "node",
      banner: "#!/usr/bin/env node",
      define: {
        "process.env.VERSION": JSON.stringify(packageJson.version),
      },
    },
    { ...sharedPack, entry: ["src/vite.ts"], platform: "node", dts: true },
    // Projects write next.config in either module format.
    { ...sharedPack, entry: ["src/next.ts"], format: ["esm", "cjs"], platform: "node", dts: true },
    // These two run in someone else's bundle, next to a file that is copied in.
    {
      ...sharedPack,
      entry: ["src/next-client.ts"],
      platform: "browser",
      deps: { neverBundle: [/overlay\.js$/] },
    },
    {
      ...sharedPack,
      entry: ["src/worker.ts"],
      platform: "neutral",
      deps: { neverBundle: [/overlay\.txt$/, /^node:/] },
    },
  ],
  test: {
    include: ["test/**/*.test.ts"],
  },
});
