import { CliError } from "../utils/cli-error.js";
import { getCliCommand } from "../utils/get-cli-command.js";
import { readProjectSettings, type ProjectSettings } from "./project-settings.js";

export const requireProjectSettings = (): ProjectSettings => {
  const settings = readProjectSettings(process.cwd());
  if (settings) return settings;
  throw new CliError(`This project has no comment server yet. Run ${getCliCommand()} init.`);
};
