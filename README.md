# Playbook Creator

A server-free web app for designing IFAF 5v5 flag football plays. Load your playbook file, build or edit a play, save it to your own GitHub repository, and print play cards, wristbands and a call sheet.

- No backend: the page talks to the GitHub REST API directly with a fine-grained token you paste in Settings.
- Your plays live in **your own private repo** as `playbook.json`. This app repo contains no team data.
- Full build spec: [docs/spec.md](docs/spec.md). Progress: see the [milestones](../../milestones) and [issues](../../issues).

## Development

```sh
npm install
npm run dev         # local dev server
npm test            # unit tests (vitest)
npm run typecheck
npm run build       # static output in dist/
```

Changes go through a feature branch and pull request. CI runs typecheck, tests and build; merging to `main` deploys to GitHub Pages.

## License

[MIT](LICENSE) © 2026 Leon Friedmann. You may use and modify this software, but you must keep the copyright notice and license text in every copy or substantial portion. Playbooks you create belong to you.
