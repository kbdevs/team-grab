# Tag Team React Grab

Put a Comment button on your preview deployments. Everyone who opens a preview can point at any part of the page and leave a comment. Your coding agent reads the comments, makes the changes and resolves them.

![A preview with three numbered comments, one of them open](.github/public/tag-team.png)

```bash
npx tag-team-react-grab init        # add it to a Next.js or Vite app; previews get the button, production doesn't
npx tag-team-react-grab comments    # what your agent runs to see what people said
npx tag-team-react-grab 3000        # or share the app on port 3000 right now, without deploying
```

It works with previews on Vercel, Netlify and Cloudflare. Comments are kept on your own Cloudflare account.

**[Set it up →](packages/tag-team/README.md)**

## About this fork

This is [React Grab](https://github.com/aidenybai/react-grab) with one package added. React Grab itself is documented in [its own README](packages/react-grab/README.md).

To pull in new versions of React Grab, merge `upstream/main`. Tag Team lives in `packages/tag-team` and `packages/react-grab/src/tag-team`, and touches React Grab's own files only to:

- let a plugin add buttons to the toolbar, name the main one, and know where an element was picked
- keep scroll-driven animations alive. Selecting something used to leave them stuck on their last frame until the page reloaded
- stop the tap that picks a link from also opening it on touch screens
- make the script-tag build load again. Since bippy 0.7 it expected a `react` global and threw without one
