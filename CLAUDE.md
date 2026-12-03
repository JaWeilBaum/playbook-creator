# Playbook Creator

Static web app (Vite, TypeScript, React, Tailwind v4, shadcn/ui) for designing IFAF 5v5 flag football plays. The build spec is in `docs/spec.md`.

## Commands

```sh
npm run dev         # local dev server
npm test            # unit tests (vitest)
npm run typecheck
npm run build       # typecheck + static build into dist/
```

## Workflow rules

### Test-driven development (always)

- Write a failing test first, run it and watch it fail, then write the smallest code that makes it pass, then refactor.
- This applies to features, bug fixes and refactors. For a bug, first write a test that reproduces it.
- Tests go in `tests/`. Pure logic belongs in `src/core/` and must have unit tests. UI behaviour gets React tests `*.test.tsx` (jsdom, Testing Library).
- Before calling work done, run `npm run typecheck`, `npm test` and `npm run build`, and check that all of them pass.

### Branches

- Never commit directly to `main`. Develop every feature, bug fix or other change on its own branch, created from an up-to-date `main`.
- Branch names: `feat/<short-name>`, `fix/<short-name>`, `chore/<short-name>`, `docs/<short-name>`.
- Changes reach `main` only through a pull request. CI must be green. Merging to `main` deploys to GitHub Pages.
- Use conventional commit messages (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`).

### Planning

- **Implementation plans:** write them in DocStash (docstash.ai) as a Markdown document, not as files in the repo, and share the review link.
- **Bigger tasks** (multiple PRs or several days of work): plan them as GitHub issues. Create one issue per piece of work that can ship on its own, group them under a milestone where it fits, and link the DocStash plan from the issue. Reference the issue in the PR (`Closes #<n>`).
- Small, self-contained fixes don't need an issue or a plan. A branch, a test and a PR are enough.

## Code layout

- `src/core/`: pure logic with no DOM access. All of it is tested.
- `src/data/`: game data (formations, routes, concepts). Keep it out of UI code.
- `src/github/`: GitHub REST API client.
- `src/state/`: session, draft and persistence; `designer.ts` is the Designer's store.
- `src/main.tsx`, `src/App.tsx`: React entry and root (session and theme providers, app shell, current screen).
- `src/screens.tsx`: which screen each route shows. The screens live in `src/screens/` (Designer panels in `src/screens/designer/`).
- `src/components/`: app components (shell, sidebar, providers). `field/` draws the field SVG, `print/` holds the print views (play cards, wristbands, call sheet; always light). Vendored shadcn/ui components live in `src/components/ui/`.
- `src/hooks/`: React hooks (`useSession`, `useTheme`, `useRoute`, `use-mobile`).
- `src/lib/`: small shared helpers (`cn` in `utils.ts`).
- `src/i18n/en.ts`: all UI text lives here, so other languages can be added later.
- `src/index.css`: the only stylesheet (Tailwind v4, theme tokens, print rules).
