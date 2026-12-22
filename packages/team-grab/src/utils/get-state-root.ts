import os from "node:os";
import path from "node:path";
import { STATE_DIRECTORY_NAME } from "../constants.js";

export const getStateRoot = (): string =>
  process.env.TEAM_GRAB_HOME ?? path.join(os.homedir(), STATE_DIRECTORY_NAME);
