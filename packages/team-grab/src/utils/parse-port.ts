import { MAX_PORT } from "../constants.js";
import { CliError } from "./cli-error.js";

export const parsePort = (value: string): number => {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > MAX_PORT) {
    throw new CliError(`“${value}” isn’t a port. Use a number up to ${MAX_PORT}.`);
  }
  return port;
};
