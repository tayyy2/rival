# Strikebound

3D 1v1 weapon duel: Vite, React, TypeScript, three.js 0.188. Read [HANDOFF.md](HANDOFF.md) first: it holds the current state, the open tasks in order, and how to use the test tools.

- The user writes Thai and is not a developer. Reply in short, plain Thai.
- Type check: `npm run lint`. Dev server: `npm run dev` (port 3000). Every save under `src/` or `public/` reloads the page the user is playing on, so batch the edits.
- Do not change the controls: they are the user's choice (see HANDOFF.md).
- Keep the camera calm. The user got motion sick: no added shake, roll, fast turns or full-screen flashes.
- Show new fighters in the menu only when their real model is ready; the user does not want white placeholders.
- Hits count only when the weapon or limb really touches the body.
- Commit and push only when the user asks.
