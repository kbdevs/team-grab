# Tag Team React Grab

Share a preview link. Everyone who opens it can point at any part of the page and leave a comment. Your coding agent reads the comments with the code they point to, makes the changes and resolves them.

![A shared preview with three numbered comments, one of them open](.github/public/tag-team.png)

```bash
tag-team 3000        # share the app on port 3000 as a trycloudflare.com link
tag-team comments    # what your agent runs to see what people said
```

**[Set it up →](packages/tag-team/README.md)**

## About this fork

This is [React Grab](https://github.com/aidenybai/react-grab) with one package added. React Grab itself is documented in [its own README](packages/react-grab/README.md).

To pull in new versions of React Grab, merge `upstream/main`. Tag Team lives in `packages/tag-team` and `packages/react-grab/src/tag-team`, and touches React Grab's own files only to:

- let a plugin add buttons to the toolbar, name the main one, and know where an element was picked
- keep scroll-driven animations alive. Selecting something used to leave them stuck on their last frame until the page reloaded
- stop the tap that picks a link from also opening it on touch screens
- make the script-tag build load again. Since bippy 0.7 it expected a `react` global and threw without one
