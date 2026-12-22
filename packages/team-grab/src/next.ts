import type { TeamGrabPreview } from "../../react-grab/src/team-grab/protocol.js";
import { PACKAGE_NAME } from "./constants.js";
import { canInjectIntoNext } from "./plugins/can-inject-into-next.js";
import { resolvePreview, type TeamGrabOptions } from "./plugins/resolve-preview.js";

export type { TeamGrabOptions };

interface NextConfigFields {
  env?: Record<string, string | undefined>;
  instrumentationClientInject?: string[];
}

const CLIENT_MODULE = `${PACKAGE_NAME}/next-client`;

const addFields = <Config>(
  nextConfig: Config,
  preview: TeamGrabPreview | null,
  canInject: boolean,
): Config => {
  const { env, instrumentationClientInject = [] }: NextConfigFields = Object(nextConfig);
  const addedFields: NextConfigFields = {
    // Next writes this into the browser code while it builds. When it's empty,
    // the code that depends on it is dropped.
    env: { ...env, TEAM_GRAB_PREVIEW: preview ? JSON.stringify(preview) : "" },
  };
  if (canInject) {
    addedFields.instrumentationClientInject = [...instrumentationClientInject, CLIENT_MODULE];
  }
  return Object.assign({}, nextConfig, addedFields);
};

export const withTeamGrab = <Config>(nextConfig: Config, options: TeamGrabOptions = {}): Config => {
  const preview = resolvePreview(options, process.cwd());
  const canInject = canInjectIntoNext(process.cwd());
  if (!preview && canInject) return nextConfig;
  if (typeof nextConfig !== "function") return addFields(nextConfig, preview, canInject);
  const createConfig = async (...factoryArguments: unknown[]): Promise<unknown> =>
    addFields(await nextConfig(...factoryArguments), preview, canInject);
  // Next takes a config or anything that returns one, so to the project this is
  // still what it passed in.
  return createConfig as Config;
};
