import { KEY_VARIABLE } from "../constants.js";
import { getCliCommand } from "../utils/get-cli-command.js";

// Every line works for a new key and for replacing one, and none of them shows it.
export const describeKeySetup = (): string => {
  const keyCommand = `${getCliCommand()} key`;
  return `Give your host the key to the comments, for previews only. Run the line for yours:

  Vercel            ${keyCommand} | npx vercel env add ${KEY_VARIABLE} --environment preview --force
  Netlify           npx netlify-cli env:set ${KEY_VARIABLE} "$(${keyCommand})" --context deploy-preview branch-deploy --secret --force
  Cloudflare Pages  ${keyCommand} | npx wrangler pages secret put ${KEY_VARIABLE} --env preview --project-name my-app

Anywhere else, add it to the variables of your preview builds as ${KEY_VARIABLE}. ${keyCommand} prints it.`;
};
