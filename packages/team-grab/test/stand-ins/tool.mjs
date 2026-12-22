#!/usr/bin/env node
// Takes the place of npx and the package managers. Writes down how it was
// called, then does the one thing the command line relies on afterwards.
import fs from "node:fs";
import path from "node:path";

const tool = path.basename(process.argv[1]);
const toolArguments = process.argv.slice(2);
const call = { tool, arguments: toolArguments };

if (tool === "npx") {
  const config = JSON.parse(fs.readFileSync("wrangler.json", "utf8"));
  call.config = config;
  const secretsPath = toolArguments[toolArguments.indexOf("--secrets-file") + 1];
  call.secrets = JSON.parse(fs.readFileSync(secretsPath, "utf8"));
  call.hasWorker = fs.readFileSync(config.main, "utf8").includes("ProjectComments");
  call.hasOverlay = fs.statSync("overlay.txt").size > 0;
  if (!process.env.STAND_IN_DEPLOY_FAILS) {
    const target = `https://${config.name}.example.workers.dev`;
    fs.appendFileSync(
      process.env.WRANGLER_OUTPUT_FILE_PATH,
      `${JSON.stringify({ type: "wrangler-session" })}\n${JSON.stringify({ type: "deploy", targets: [target] })}\n`,
    );
  }
} else {
  const packageJson = JSON.parse(fs.readFileSync("package.json", "utf8"));
  packageJson.dependencies = { ...packageJson.dependencies, "team-grab": "*" };
  fs.writeFileSync("package.json", JSON.stringify(packageJson));
}

fs.appendFileSync(process.env.STAND_IN_LOG, `${JSON.stringify(call)}\n`);
process.exit(tool === "npx" && process.env.STAND_IN_DEPLOY_FAILS ? 1 : 0);
