# Team Grab

Put a Comment button on your preview deployments. Everyone who opens a preview can point at any part of the page and leave a comment. Your coding agent reads the comments, makes the changes and resolves them.

![A preview with three numbered comments, one of them open](.github/public/team-grab.png)

Add it to your app. Previews get the button, production doesn't:

```bash
npx --yes https://github.com/kbdevs/team-grab/releases/latest/download/team-grab.tgz init
```

Then have your agent read what people said on a branch:

```bash
npx team-grab comments
```

It works with Next.js, Vite and any site that builds to HTML files, and turns itself on for previews on Vercel, Netlify and Cloudflare. Comments are kept on your own Cloudflare account.

You can also share an app that is only running on your computer, without deploying it.

**[Set it up →](packages/team-grab/README.md)**

## About this fork

This is [React Grab](https://github.com/aidenybai/react-grab) with one package added. React Grab itself is documented in [its own README](packages/react-grab/README.md).

To pull in new versions of React Grab, merge `upstream/main`. Team Grab lives in `packages/team-grab` and `packages/react-grab/src/team-grab`, and touches React Grab's own files only to:

- let a plugin add buttons to the toolbar, name the main one, and know where an element was picked
- keep scroll-driven animations alive. Selecting something used to leave them stuck on their last frame until the page reloaded
- stop the tap that picks a link from also opening it on touch screens
- make the script-tag build load again. Since bippy 0.7 it expected a `react` global and threw without one
