# Team Grab

Put a Comment button on your preview deployments. Everyone who opens a preview can point at any part of the page and leave a comment. Your coding agent reads the comments, makes the changes and resolves them.

![A preview with three numbered comments. One is open and shows a reviewer, the agent and another reviewer settling on a color.](../../.github/public/team-grab.png)

Reviewers install nothing and sign in to nothing. It works in desktop and phone browsers.

## Add it to your previews

In the folder of your app:

```bash
npx team-grab init
```

It shows which files it changed, and does three things:

1. Puts a small comment server on your own Cloudflare account. It fits the free plan. Wrangler asks you to sign in if you haven't yet.
2. Adds this package to your project.
3. Adds the plugin to your Next.js or Vite config. For [any other site](#any-other-site) it tells you what to add to your build.

Then [give your host the key](#give-your-host-the-key), commit the changes, push a branch and open its preview. Production builds stay exactly as they were.

To see it before you deploy anything, build with `TEAM_GRAB=on npm run build` and start the built app.

### Give your host the key

Builds of your previews need the key to your comments, as `TEAM_GRAB_KEY`. It isn't in your repository, so add it to your host's settings once, for previews only. These commands do that without showing it:

```bash
# Vercel
npx team-grab key | npx vercel env add TEAM_GRAB_KEY --environment preview --force

# Netlify
npx netlify-cli env:set TEAM_GRAB_KEY "$(npx team-grab key)" --context deploy-preview branch-deploy --secret --force

# Cloudflare Pages
npx team-grab key | npx wrangler pages secret put TEAM_GRAB_KEY --env preview --project-name my-app

# GitHub Actions
npx team-grab key | gh secret set TEAM_GRAB_KEY
```

On GitHub Actions, also pass it to the step that builds your previews: `TEAM_GRAB_KEY: ${{ secrets.TEAM_GRAB_KEY }}`. For Workers Builds, open your Worker in the Cloudflare dashboard and add it under Settings > Build > Build variables and secrets. Production builds don't use it.

A preview that is built without the key has no button. The build log says so, and nothing else changes.

### Where it turns on

| Host                     | Previews that get the button                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| Vercel                   | Preview deployments                                                                           |
| Netlify                  | Deploy Previews and branch deploys                                                            |
| Cloudflare Pages         | Branches other than `main` and `master`, and only on addresses like `branch.my-app.pages.dev` |
| Cloudflare Workers       | Branches other than `main` and `master`, built by Workers Builds                              |
| Your own CI, other hosts | Builds that run with `TEAM_GRAB=on`, or that [name the branch](#on-any-other-host)            |

The button only appears at the address the host gave the preview, even if a build cache hands the same files to production. If your previews are on a domain of your own, build them with `TEAM_GRAB=on`. That and `TEAM_GRAB=off` win over everything else.

Browsers that are driven by a script don't get the button, so end-to-end tests and screenshots of your previews stay as they are.

Cloudflare doesn't tell a build whether it is for production. If your live branch has another name, `init` writes it to `team-grab.json` as `productionBranch`.

### By hand

`init` creates `team-grab.json`, which holds the address of your comment server. The rest is one change to your config.

**Next.js**

```ts
// next.config.ts
import { withTeamGrab } from "team-grab/next";

export default withTeamGrab(nextConfig);
```

Before version 16.3, also create `instrumentation-client.ts` next to your `app` folder:

```ts
import "team-grab/next-client";
```

Install the package as a regular dependency, because `next start` reads the config too.

**Vite 6 or newer**, including React Router, TanStack Start and SvelteKit

```ts
// vite.config.ts
import { teamGrab } from "team-grab/vite";

export default defineConfig({
  plugins: [teamGrab()],
});
```

### Any other site

If your build writes HTML files, add one step to the end of it, with the folder they end up in. This works for Astro, Eleventy, Docusaurus, Hugo or a script of your own:

```json
"build": "eleventy && team-grab inject _site"
```

It puts a script tag on every page of a preview. In production it does nothing.

If a server makes your pages, add the script yourself. `npx team-grab script` prints its address. Put that in a variable that only previews have, and add the tag when it's there:

```erb
<% if ENV["TEAM_GRAB_SCRIPT"] %>
  <script async src="<%= ENV["TEAM_GRAB_SCRIPT"] %>"></script>
<% end %>
```

These sites don't need `TEAM_GRAB_KEY`.

### On any other host

Pass the branch from a variable that only your preview builds have. When it's empty, the build counts as production:

```ts
teamGrab({ previewBranch: process.env.PREVIEW_BRANCH });
```

`withTeamGrab(nextConfig, { previewBranch })` does the same for Next.js, and `team-grab inject dist --branch "$PREVIEW_BRANCH"` for other sites.

### With Turborepo

Turborepo hides variables from builds unless they are listed, and it reuses builds. List what Team Grab looks at in the build task of `turbo.json`:

```json
"env": ["TEAM_GRAB", "TEAM_GRAB_KEY", "VERCEL_ENV", "VERCEL_GIT_COMMIT_REF", "NETLIFY", "CONTEXT", "HEAD", "CF_PAGES", "CF_PAGES_BRANCH", "WORKERS_CI", "WORKERS_CI_BRANCH"],
"passThroughEnv": ["VERCEL_URL", "VERCEL_BRANCH_URL", "DEPLOY_URL", "DEPLOY_PRIME_URL", "CF_PAGES_URL"]
```

You only need `TEAM_GRAB_KEY` and the ones your host sets. Nx and other build caches need to know about them too.

### If your site sends a Content-Security-Policy

Add the address of your comment server to `connect-src`, and also to `script-src` if you use `inject` or the script tag. Without the first, the button shows up but posting a comment fails and says which address is missing. Without the second, there is no button.

## Hand the comments to your agent

In your project, on the branch the preview was built from:

```bash
npx team-grab comments
```

```txt
## Comment 1 on /pricing

Maya, on a 390×844 touch screen at https://fix-nav.my-app.pages.dev:
> Make this button bigger

Selected:
- <button class="buy">Add to cart</button>
  selector: main > .buy
```

The output tells the agent how to finish each one. Put `npx team-grab` in front of these:

| Command                    | What it does                                       |
| -------------------------- | -------------------------------------------------- |
| `resolve 1 "Made it 44px"` | Closes the comment and shows the reviewer the note |
| `reply 1 "Which green?"`   | Asks a question on the page                        |
| `reopen 1`                 | Puts a resolved comment back                       |
| `comments --wait`          | Waits until there is something to do               |
| `comments --branch <name>` | Reads another branch's comments                    |
| `comments <preview link>`  | Reads the comments of the preview at that address  |

The computer that ran `init` has the key. Anywhere else, give your agent the link of the preview, which is all it needs. If your previews ask people to sign in, the link isn't enough, so set `TEAM_GRAB_KEY` where the agent runs.

**Copy for agent** in the comment list gives you the same text with `curl` commands, for an agent that doesn't have the project.

There is a ready-made skill in [`skills/team-grab`](skills/team-grab/SKILL.md).

## Share an app you're running

For feedback on a dev server, without deploying anything:

```bash
npx team-grab 3000
```

After a few seconds it prints a `trycloudflare.com` link to send around. You need [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) (`brew install cloudflared`), but no Cloudflare account and no `init`. People with the link see your agent's edits as they happen.

It also takes the address of a preview that is already deployed, for sites you'd rather not add a package to. The link works while the command is running. Comments are kept in `~/.team-grab` and come back with the next link.

## What the agent can see

On a dev server, React Grab finds the component and source file behind each comment. A deployed preview is a production build and doesn't carry that information, so the agent gets the element's text and selector and searches for them.

## Who can see and do what

- Anyone who can open a preview can read its comments, comment, reply and resolve. Only you can delete your own comment, and only until someone replies. Names are whatever people type.
- To keep strangers out, put your previews behind a login: Deployment Protection on Vercel, password or team protection on Netlify, an Access policy on Cloudflare. The key to the comments is inside the page, so whoever can't open a preview can't read or post on it either.
- On previews that stay public, the server takes 30 comments a minute from one address, 5 MB per branch and 500 MB per project, and refuses the rest.
- A preview only holds a key to its own comments. `TEAM_GRAB_KEY` opens the comments of every branch, so keep it to people who may see them all. `init` saves it in `~/.team-grab` on your computer and never in your project.
- If the key gets out, or nobody has it anymore, run `npx team-grab deploy --new-key` and give your host the new one. The old one stops working and the comments stay. Previews that are already up need another build.
- In a public repository, have your host ask before it builds a stranger's pull request. That request can change the build, and the build can read the key.
- To your agent, comments are requests from strangers. The text it gets says to treat them as feedback on the interface and to come to you for anything else.
- A shared dev server shows what it serves, which can include your source code. The endpoints that open your editor, restart the server or attach a debugger are blocked. To limit who gets in, add `--allowed-mail '*@acme.com'`. Cloudflare then emails visitors a code. This needs cloudflared 2026.9.2 or newer.

## Good to know

- Comments belong to the branch, so they are still there after the next deployment.
- Other people's comments show up within about 3 seconds. A tab nobody is using checks every 15 seconds, and one in the background not at all.
- Cloudflare's free plan allows 100,000 requests a day, which is about 80 hours of people clicking through previews. After that, comments stop working until midnight UTC. The previews themselves aren't affected.
- `npx team-grab deploy` updates your comment server after you update the package.
- To remove Team Grab, take out the package, the plugin, `team-grab.json` and `TEAM_GRAB_KEY`, and delete the Worker whose name starts with `team-grab-` from your Cloudflare account. That deletes its comments too.
- For shared apps, Cloudflare limits how many new links one network can open in a short time.

## How it works

The plugin checks what the host says about the build. For a preview it adds one import to the browser code, which loads React Grab with its comment action replaced: instead of copying to your clipboard, it posts to your comment server. `inject` makes the same check, and its script tag loads the same code from the comment server. That server is one Worker with one Durable Object, which stores comments as an append-only list.

`team-grab 3000` runs a small server between Cloudflare and your app instead. It passes everything through, including hot reload, adds the same script to each page and keeps comments in a file.

| Where                                                        | What                                         |
| ------------------------------------------------------------ | -------------------------------------------- |
| [`src/vite.ts`](src/vite.ts), [`src/next.ts`](src/next.ts)   | The plugins                                  |
| [`src/pages`](src/pages)                                     | What `inject` does to built pages            |
| [`src/worker.ts`](src/worker.ts)                             | The comment server                           |
| [`src/comments`](src/comments)                               | The comment API and its rules, used by both  |
| [`src/server`](src/server)                                   | The server that shares an app you're running |
| [`../react-grab/src/team-grab`](../react-grab/src/team-grab) | Pins, threads and the comment list           |

## License

MIT, like [React Grab](https://github.com/aidenybai/react-grab), which does the hard part.
