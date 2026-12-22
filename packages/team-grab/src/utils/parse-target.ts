import { CliError } from "./cli-error.js";
import { isLocalTarget } from "./is-local-target.js";

const PORT_PATTERN = /^\d{1,5}$/;
const PROTOCOL_PATTERN = /^[a-z][a-z\d+.-]*:\/\//i;

// Accepts what people paste: 3000, localhost:3000, or a preview link with or
// without its https://.
export const parseTarget = (value: string): URL => {
  const address = PORT_PATTERN.test(value) ? `localhost:${value}` : value;
  const candidate = PROTOCOL_PATTERN.test(address) ? address : `http://${address}`;
  if (!URL.canParse(candidate)) {
    throw new CliError(`“${value}” isn’t a port or a link. Try team-grab 3000.`);
  }
  const target = new URL(candidate);
  if (target.protocol !== "http:" && target.protocol !== "https:") {
    throw new CliError(`Team Grab can only share http and https addresses, not ${target.protocol}`);
  }
  if (!PROTOCOL_PATTERN.test(address) && !isLocalTarget(target)) target.protocol = "https:";
  return target;
};
