# Playbook Creator

A server-free web app for designing IFAF 5v5 flag football plays. Load your playbook file, build or edit a play, save it to your own GitHub repository, and print play cards, wristbands and a call sheet.

**Use it:** https://jaweilbaum.github.io/playbook-creator/

- No backend: the page talks to the GitHub REST API directly with a fine-grained token you paste in Settings.
- Your plays live in **your own private repo** as `playbook.json`. This app repo contains no team data.
- Every save is one commit, so you get full history, restore, and tags (for example `game-2027-05-08`).
- Full build spec: [docs/spec.md](docs/spec.md). Progress: [milestones](../../milestones) and [issues](../../issues).

![The Designer with a Trips Left – Jet – Flood play](docs/screenshots/designer-light.png)

## What it does

A collapsible sidebar switches between the screens (`Ctrl+B` / `Cmd+B` toggles it; on a phone it opens as a sheet). The theme menu at the bottom of the sidebar picks **light**, **dark** or **system** (follows your OS). Printouts are always light.

| Screen | |
|---|---|
| **Designer** | Pick a formation, strength and modifier, then a concept, digits (`6-2-9`) or a run. Add motion and tags, type a call (`Trips Left – Jet – Flood – C Wheel`), preview the hot rule, drag route points, and get advice for the defense you expect. |
| **Playbook** | A grid of your plays: filter, duplicate, mirror, make a counter, print cards (2 per A4 or 1 per A5). |
| **Defense** | Rush and coverage table with alignments, Spy / Mug / Swap, pressure presets and the situation table. |
| **Wristband & call sheet** | Wristband numbers by category, QB and receiver bands, Blue/Red/White columns, size in mm, and a game-day call sheet. |
| **Self-scout** | Log what happened on each call; totals appear per play and on the cards. |
| **Settings** | GitHub connection, JSON export and import. |
| **History** | View earlier versions, restore one as a new commit, tag a version. |

The tool does not check whether a play is legal. That is the coach's job.

| Playbook | Designer, dark theme |
|---|---|
| ![Playbook grid with play thumbnails and filters](docs/screenshots/playbook.png) | ![The Designer in the dark theme](docs/screenshots/designer-dark.png) |

## Set up your playbook

1. Create a **private** repository for your plays (for example `my-team-playbook`).
2. On GitHub, create a **fine-grained personal access token** limited to that repository with **Contents: read and write** and an expiry date.
3. Open the app, go to **Settings**, enter owner, repository, branch and the token, then **Connect** and **Load playbook.json**. If the file does not exist yet, your first save creates it.

The token is only kept in the browser if you tick "Remember on this device". It is never written into the playbook, a URL or an export. Without a connection you can still work and use JSON export/import; unsaved work is kept as a draft in the browser.

## Development

```sh
npm install
npm run dev         # local dev server
npm test            # unit tests (vitest)
npm run typecheck
npm run build       # typecheck + static output in dist/
npm run preview     # serve the built dist/ locally
```

Stack: Vite, TypeScript, React, Tailwind CSS v4 and [shadcn/ui](https://ui.shadcn.com) components (vendored in `src/components/ui/`, built on Radix), with lucide icons and sonner toasts. Everything is bundled; the built page loads no CDN code and sets a strict Content-Security-Policy (`script-src 'self'`, network only to `api.github.com`).

- `src/core/`: pure play logic (no DOM), fully unit tested. Game data (formations, routes, concepts) lives in `src/data/`.
- `src/state/`: the session (GitHub load/save, browser draft) and the Designer's store.
- `src/screens/`: one React component per screen; `src/components/` has the app shell, the field (`field/Field.tsx`) and the print views (`print/`).
- `src/i18n/en.ts`: all UI text. `src/index.css`: Tailwind, the light/dark theme tokens and print rules.
- Tests live in `tests/` (Vitest; React components with Testing Library in jsdom).

Changes go through a feature branch and pull request. CI runs typecheck, tests and build; merging to `main` deploys to GitHub Pages.

## License

[MIT](LICENSE) © 2026 Leon Friedmann. You may use and modify this software, but you must keep the copyright notice and license text in every copy or substantial portion. Playbooks you create belong to you.
