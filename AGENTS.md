# Browser Extension Boilerplate

Read `README.md` before adding a background call, a stored value or a browser event listener. "How to add things" gives the steps and what breaks when one is missed.

## Docs to read first

This project uses Effect 4 and Extension.js 4. Both changed a lot between major versions, so work from the docs and not from memory.

- Effect: `node_modules/effect/AGENTS.md` matches the installed version and links to examples.
- Extension.js: start at https://extension.js.org/llms.txt and follow its index.

## Checks

A change is done when `pnpm check` passes. Fix lint findings in the code they point at, and ask before turning a rule off or editing `tools/oxlint/anti-slop`.

<!-- boilerplate -->

`create` starts a new extension from this repository. It edits copies of `package.json`, `src/manifest.json`, `extension.config.js`, `README.md` and `AGENTS.md`, so check `create/project.js` when you change one of those.

When people who start an extension would notice a change, add a line to `CHANGELOG.md` under `Unreleased`. To make a release, follow `CONTRIBUTING.md`.

<!-- /boilerplate -->

## Trying it in a browser

The tests use a fake `chrome`. After changing the manifest, messaging, storage or the content script, also run the extension:

1. Start `EXTENSION_HEADLESS=1 pnpm exec extension dev --allow-control --allow-eval` in the background. If it reports that no browser is installed, set `CHROMIUM_BINARY` to an installed Chromium browser's binary.
2. Wait until it is ready: `pnpm exec extension dev --wait --output json`.
3. Read errors with `pnpm exec extension logs --level=warn`, and stored values with `pnpm exec extension storage get --area local` or `--area sync`.
4. Inspect the web page with `pnpm exec extension eval "<expression>" --context page --url example.com`.
5. For the popup, options page and content script, connect to the DevTools port. It is `cdpPort` in `dist/extension-js/chromium/ready.json`. The extension's CSP blocks `eval` in those contexts.
6. Stop the background process.

These steps use Chromium. When the manifest has `firefox:` keys, repeat steps 1 to 4 with `--browser=firefox` and `FIREFOX_BINARY`.

## Commits

A commit message describes the change and ends there, without attribution lines such as `Co-Authored-By`.
