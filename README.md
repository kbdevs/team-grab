# Team Grab

[![npm version](https://img.shields.io/npm/v/team-grab?style=flat&colorA=22281f&colorB=2f5d43)](https://www.npmjs.com/package/team-grab)
[![MIT license](https://img.shields.io/badge/license-MIT-2f5d43?style=flat&labelColor=22281f)](LICENSE)

Put a Comment button on your preview deployments. Anyone with the link can point at the page and say what should change. Your coding agent reads the comments, makes the changes and resolves them.

![Maya picks a small button on a preview and asks for a bigger one. The agent reads the comment in a terminal, changes the button and resolves the comment, and its pin disappears from the page.](.github/public/team-grab-demo.gif)

- **Nothing to install for reviewers.** They open the preview and click Comment, on a computer or a phone. There's no account to make.
- **Works with any coding agent** that can run a command.
- **Only on previews.** Your production build has no Team Grab code in it.
- **Your comments stay with you.** They're kept on your own Cloudflare account, and the server fits the free plan.

## Quick start

You need Node 22 or newer and a Cloudflare account. In the folder of your app:

```bash
npx team-grab init
```

This sets up your comment server and adds Team Grab to your project. Then:

1. **Give your host the key.** Your preview builds need it as `TEAM_GRAB_KEY`. There's [one command for each host](packages/team-grab/README.md#give-your-host-the-key).
2. **Commit, push a branch and open its preview.** The Comment button is at the bottom of the page.
3. **Send the link to your team.** Comments show up for everyone within a few seconds.

## Hand the comments to your agent

Tell your agent:

> Run `npx team-grab comments`, make the changes and resolve each comment.

It gets what people said and which element they picked:

```txt
## Comment 1 on /pricing

Maya, on a 390×844 touch screen at https://fix-nav.my-app.pages.dev:
> Make this button bigger

Selected:
- <button class="buy">Add to cart</button>
  selector: main > .buy
```

If something isn't clear, the agent can ask right on the page:

| Command                                  | What it does                                       |
| ---------------------------------------- | -------------------------------------------------- |
| `npx team-grab comments`                 | Lists the comments on the branch you're on         |
| `npx team-grab comments <preview link>`  | Lists the comments on the preview at that address  |
| `npx team-grab comments --wait`          | Waits until there is something to do               |
| `npx team-grab reply 1 "Which green?"`   | Asks the reviewer a question                       |
| `npx team-grab resolve 1 "Made it 44px"` | Closes the comment and shows the reviewer the note |

There's also a [skill](packages/team-grab/skills/team-grab/SKILL.md) that teaches your agent all of this.

## Works with

| Your site                                                           | How it's added                                                                   |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Next.js 15.3 or newer                                               | `init` adds the plugin                                                           |
| Vite 6 or newer, with React Router, TanStack Start, SvelteKit, etc. | `init` adds the plugin                                                           |
| Astro, Eleventy, Hugo, or anything that builds HTML files           | [One step at the end of your build](packages/team-grab/README.md#any-other-site) |
| Pages made by a server, like Rails                                  | [One script tag](packages/team-grab/README.md#any-other-site)                    |

Previews on Vercel, Netlify and Cloudflare are recognized automatically. On any other host, [tell it which branch it's building](packages/team-grab/README.md#on-any-other-host).

## No preview? Share your dev server

```bash
npx team-grab 3000
```

You get a temporary link to the app running on your computer, with commenting on. People see your agent's edits as they happen. This needs [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/), but no Cloudflare account or setup.

## Before you share a link

Anyone who can open a preview can read its comments and add their own. If your previews should stay private, put them behind your host's login. [Who can see and do what](packages/team-grab/README.md#who-can-see-and-do-what) has the details.

## Learn more

- [Full guide](packages/team-grab/README.md), with manual setup, Turborepo and Content-Security-Policy
- [How it works](packages/team-grab/README.md#how-it-works)
- [Releases](https://github.com/kbdevs/team-grab/releases)
- [Report a problem](https://github.com/kbdevs/team-grab/issues)

## Built on React Grab

Team Grab is a fork of [React Grab](https://github.com/aidenybai/react-grab) by Aiden Bai, which does the hard part: picking an element on the page and describing it to an agent. React Grab has [its own README](packages/react-grab/README.md).

<details>
<summary>What this fork changes, and how to update it</summary>

Team Grab lives in `packages/team-grab` and `packages/react-grab/src/team-grab`. It touches React Grab's own files only to:

- let a plugin add buttons to the toolbar, name the main one, and know where an element was picked
- keep scroll-driven animations alive. Selecting something used to leave them stuck on their last frame until the page reloaded
- stop the tap that picks a link from also opening it on touch screens
- make the script-tag build load again. Since bippy 0.7 it expected a `react` global and threw without one

To pull in new versions of React Grab, merge `upstream/main`.

</details>

## License

[MIT](LICENSE)
