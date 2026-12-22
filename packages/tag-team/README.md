# Tag Team React Grab

Put a Comment button on your preview deployments. Everyone who opens a preview can point at any part of the page and leave a comment. Your coding agent reads the comments, makes the changes and resolves them.

![A preview with three numbered comments. One is open and shows a reviewer, the agent and another reviewer settling on a color.](../../.github/public/tag-team.png)

Reviewers install nothing and sign in to nothing. It works in desktop and phone browsers.

## Add it to your previews

In the folder of your app:

```bash
npx tag-team-react-grab init
```

It shows which files it changed, and does three things:

1. Puts a small comment server on your own Cloudflare account. It fits the free plan. Wrangler asks you to sign in if you haven't yet.
2. Adds this package to your project.
3. Adds the plugin to your Next.js or Vite config.

Commit that, push a branch and open its preview. Production builds stay exactly as they were.

To see it before you deploy anything, build with `TAG_TEAM=on npm run build` and start the built app.

> [!NOTE]
> Tag Team isn't on npm yet. Until it is, build the package here with `pnpm install && pnpm build && cd packages/tag-team && npm pack`, put the `.tgz` file in your app's repository so your host can reach it too, and `npm install` it from there. Then run `init`.

### Where it turns on

| Host                     | Previews that get the button                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| Vercel                   | Preview deployments                                                                           |
| Netlify                  | Deploy Previews and branch deploys                                                            |
| Cloudflare Pages         | Branches other than `main` and `master`, and only on addresses like `branch.my-app.pages.dev` |
| Cloudflare Workers       | Branches other than `main` and `master`, built by Workers Builds                              |
| Your own CI, other hosts | Builds that run with `TAG_TEAM=on`                                                            |

The button only appears at the address the host gave the preview, even if a build cache hands the same files to production. If your previews are on a domain of your own, build them with `TAG_TEAM=on`. That and `TAG_TEAM=off` win over everything else.

Cloudflare doesn't tell a build whether it is for production. If your live branch has another name, `init` writes it to `tag-team.json` as `productionBranch`.

### By hand

`init` creates `tag-team.json`, which holds the link to your comment server. The rest is one change to your config.

**Next.js**

```ts
// next.config.ts
import { withTagTeam } from "tag-team-react-grab/next";

export default withTagTeam(nextConfig);
```

Before version 16.3, also create `instrumentation-client.ts` next to your `app` folder:

```ts
import "tag-team-react-grab/next-client";
```

Install the package as a regular dependency, because `next start` reads the config too.

**Vite 6 or newer**, including React Router, TanStack Start and SvelteKit

```ts
// vite.config.ts
import { tagTeam } from "tag-team-react-grab/vite";

export default defineConfig({
  plugins: [tagTeam()],
});
```

**Anything else.** `init` prints a script tag. Add it to the pages of your previews and leave it out of production.

### With Turborepo

Turborepo hides variables from builds unless they are listed, and it reuses builds. List what Tag Team looks at in the build task of `turbo.json`:

```json
"env": ["TAG_TEAM", "VERCEL_ENV", "VERCEL_GIT_COMMIT_REF", "NETLIFY", "CONTEXT", "HEAD", "CF_PAGES", "CF_PAGES_BRANCH", "WORKERS_CI", "WORKERS_CI_BRANCH"],
"passThroughEnv": ["VERCEL_URL", "VERCEL_BRANCH_URL", "DEPLOY_URL", "DEPLOY_PRIME_URL", "CF_PAGES_URL"]
```

You only need the ones your host sets. Nx and other build caches need to know about them too.

### If your site sends a Content-Security-Policy

Add the address of your comment server to `connect-src`, and to `script-src` if you use the script tag. Without that the button shows up, but posting a comment fails and says which address is missing.

## Hand the comments to your agent

On the branch the preview was built from:

```bash
npx tag-team-react-grab comments
```

```txt
## Comment 1 on /pricing

Maya, on a 390×844 touch screen at https://fix-nav.my-app.pages.dev:
> Make this button bigger

Selected:
- <button class="buy">Add to cart</button>
  selector: main > .buy
```

The output tells the agent how to finish each one. Put `npx tag-team-react-grab` in front of these:

| Command                    | What it does                                              |
| -------------------------- | --------------------------------------------------------- |
| `resolve 1 "Made it 44px"` | Closes the comment and shows the reviewer the note        |
| `reply 1 "Which green?"`   | Asks a question on the page                               |
| `reopen 1`                 | Puts a resolved comment back                              |
| `comments --wait`          | Waits until there is something to do                      |
| `comments --branch <name>` | Reads another branch's comments                           |
| `comments <preview link>`  | Finds the branch from an address someone has commented on |

**Copy for agent** in the comment list gives you the same text with `curl` commands, for an agent that doesn't have the project.

There is a ready-made skill in [`skills/tag-team`](skills/tag-team/SKILL.md).

## Share an app you're running

For feedback on a dev server, without deploying anything:

```bash
npx tag-team-react-grab 3000
```

After a few seconds it prints a `trycloudflare.com` link to send around. You need [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) (`brew install cloudflared`), but no Cloudflare account and no `init`. People with the link see your agent's edits as they happen.

It also takes the address of a preview that is already deployed, for sites you'd rather not add a package to. The link works while the command is running. Comments are kept in `~/.tag-team` and come back with the next link.

## What the agent can see

On a dev server, React Grab finds the component and source file behind each comment. A deployed preview is a production build and doesn't carry that information, so the agent gets the element's text and selector and searches for them.

## Who can see and do what

- Anyone who can open a preview can read its comments, comment, reply and resolve. Only you can delete your own comment, and only until someone replies. Names are whatever people type.
- A preview only holds a key to its own comments. The link in `tag-team.json` opens the comments of every branch, so keep it to people who may see them all. In a public repository, delete the file and set the link as `TAG_TEAM_SERVER` on your host and wherever your agent runs.
- To your agent, comments are requests from strangers. The text it gets says to treat them as feedback on the interface and to come to you for anything else.
- A shared dev server shows what it serves, which can include your source code. The endpoints that open your editor, restart the server or attach a debugger are blocked. To limit who gets in, add `--allowed-mail '*@acme.com'`. Cloudflare then emails visitors a code. This needs cloudflared 2026.9.2 or newer.

## Good to know

- Comments belong to the branch, so they are still there after the next deployment.
- Other people's comments show up within about 3 seconds. A tab nobody is using checks every 15 seconds, and one in the background not at all.
- Cloudflare's free plan allows 100,000 requests a day, which is about 80 hours of people clicking through previews. After that, comments stop working until midnight UTC. The previews themselves aren't affected.
- `npx tag-team-react-grab deploy` updates your comment server after you update the package.
- To remove Tag Team, take out the package, the plugin and `tag-team.json`, and delete the Worker whose name starts with `tag-team-` from your Cloudflare account. That deletes its comments too.
- For shared apps, Cloudflare limits how many new links one network can open in a short time.

## How it works

The plugin checks what the host says about the build. For a preview it adds one import to the browser code, which loads React Grab with its comment action replaced: instead of copying to your clipboard, it posts to your comment server. That server is one Worker with one Durable Object, which stores comments as an append-only list.

`tag-team-react-grab 3000` runs a small server between Cloudflare and your app instead. It passes everything through, including hot reload, adds the same script to each page and keeps comments in a file.

| Where                                                      | What                                         |
| ---------------------------------------------------------- | -------------------------------------------- |
| [`src/vite.ts`](src/vite.ts), [`src/next.ts`](src/next.ts) | The plugins                                  |
| [`src/worker.ts`](src/worker.ts)                           | The comment server                           |
| [`src/comments`](src/comments)                             | The comment API and its rules, used by both  |
| [`src/server`](src/server)                                 | The server that shares an app you're running |
| [`../react-grab/src/tag-team`](../react-grab/src/tag-team) | Pins, threads and the comment list           |

## License

MIT, like [React Grab](https://github.com/aidenybai/react-grab), which does the hard part.
