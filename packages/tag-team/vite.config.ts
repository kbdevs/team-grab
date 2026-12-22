import fs from "node:fs";
import { defineConfig } from "vite-plus";

const packageJson: { version: string } = JSON.parse(fs.readFileSync("package.json", "utf8"));

export default defineConfig({
  pack: {
    entry: ["src/cli.ts"],
    format: ["esm"],
    dts: false,
    clean: false,
    platform: "node",
    fixedExtension: false,
    banner: "#!/usr/bin/env node",
    define: {
      "process.env.VERSION": JSON.stringify(packageJson.version),
    },
  },
  test: {
    include: ["test/**/*.test.ts"],
  },
});
