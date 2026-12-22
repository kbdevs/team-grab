import { execFileSync } from "node:child_process";
import { expect, test } from "vite-plus/test";
import { toShellArgument } from "../src/utils/to-shell-argument.js";

test.each([
  "fix-nav",
  "feature/new_menu.2",
  "feat(nav)",
  "$(touch${IFS}/tmp/oops)",
  "`id`",
  "it's;ls&&id|cat>x",
  '"quoted"\\',
  "--help",
])("a shell passes %s on exactly as it is", (value) => {
  const output = execFileSync("sh", ["-c", `printf '%s' ${toShellArgument(value)}`]);
  expect(output.toString()).toBe(value);
});
