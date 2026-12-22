# Tag Team React Grab

Share a preview link. Everyone who opens it can point at any part of the page and leave a comment. Your coding agent reads the comments with the code they point to, makes the changes and resolves them.

![A shared preview with three numbered comments. One is open and shows a reviewer, the agent and another reviewer settling on a color.](../../.github/public/tag-team.png)

Reviewers install nothing and sign in to nothing. It works in desktop and phone browsers.

## Try it

You need Node 22 or newer and [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) (`brew install cloudflared`). A Cloudflare account isn't needed.

Tag Team isn't on npm yet, so install it from this repository:

```bash
pnpm install && pnpm build && npm install -g ./packages/tag-team
```

Then, from the project you want feedback on, with your app running on port 3000:

```bash
tag-team 3000
```

After a few seconds it prints a `trycloudflare.com` link to send around. It also takes a preview that is already deployed:

```bash
tag-team https://my-branch.my-app.pages.dev
```

## Hand the comments to your agent

In the same project folder:

```bash
tag-team comments
```

```txt
## Comment 1 on /pricing

Maya, on a 390×844 touch screen:
> Make this button bigger

Selected:
- <button class="buy">Add to cart</button> in Pricing (at src/pricing.tsx)
```

The output tells the agent how to finish each one:

| Command                             | What it does                                       |
| ----------------------------------- | -------------------------------------------------- |
| `tag-team resolve 1 "Made it 44px"` | Closes the comment and shows the reviewer the note |
| `tag-team reply 1 "Which green?"`   | Asks a question on the page                        |
| `tag-team reopen 1`                 | Puts a resolved comment back                       |
| `tag-team comments --wait`          | Waits until there is something to do               |
| `tag-team comments <preview link>`  | Works from any folder or machine                   |

An agent without the command line tool can read `<preview link>/__tag-team/agent`, which explains how to answer with `curl`. **Copy for agent** in the comment list puts the same text on your clipboard.

There is a ready-made skill in [`skills/tag-team`](skills/tag-team/SKILL.md).

## What the agent can see

On a dev server, React Grab finds the component and source file behind each comment. A built site usually doesn't carry that information, so the agent gets the element's text and selector and has to search for them. Share the dev server when you can.

## Who can see and do what

- Anyone with the link can open the app, comment, reply and resolve. Only you can delete your own comment, and only until someone replies.
- To limit it to certain people, add `--allowed-mail '*@acme.com'`. Cloudflare then emails visitors a code before they get in. This needs cloudflared 2026.9.2 or newer. Agents on other machines can't get past it, but the one on your machine can.
- Names are whatever people type.
- Comments are requests from strangers as far as your agent is concerned. The text it gets says to treat them as feedback on the interface and to come to you for anything else.
- Sharing a dev server shares what it serves, which can include your source code. The endpoints that open your editor, restart the server or attach a debugger are blocked.

## Good to know

- The link works while the command is running and changes every time you start it. Comments stay in `~/.tag-team` and come back with the next link.
- New comments show up for everyone within about 3 seconds. Quick tunnels don't support live event streams, so the page checks for changes.
- Cloudflare limits how many new links one network can open in a short time.

## How it works

`tag-team` runs a small server between Cloudflare and your app. It passes everything through, including hot reload, and adds one script to each page. The script is React Grab with its comment action replaced: instead of copying to your own clipboard, it posts to that server. Comments go into an append-only file that both the server and the command line tool read.

| Where                                                      | What                               |
| ---------------------------------------------------------- | ---------------------------------- |
| [`src/server`](src/server)                                 | The proxy and the comment API      |
| [`src/comments`](src/comments)                             | The comment file and its rules     |
| [`../react-grab/src/tag-team`](../react-grab/src/tag-team) | Pins, threads and the comment list |

## License

MIT, like [React Grab](https://github.com/aidenybai/react-grab), which does the hard part.
