# Chrome Extension Boilerplate

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A starting point for Chrome extensions, built with [Extension.js](https://extension.js.org), [Effect](https://effect.website), React and strict TypeScript.

<img src="docs/popup.png" width="312" alt="The example popup, with a switch for the banner, a visit count with a Reset button, and an Options button">

The example extension shows a banner on `example.com`. The popup turns it on and off and shows a visit count, and the options page changes the text.

## Features

- **Reload on save** for every part of the extension, with no bundler to configure.
- **Typed calls to the background.** The popup, options page and content scripts share one contract, and errors keep their types across it. Content scripts can only make the calls you list.
- **Checked storage.** Every stored value has a schema, and a settings change reaches open pages right away.
- **Strict linting.** Oxlint runs with type information, the anti-slop rules and Effect's own rules. Oxfmt does the formatting.
- **Fast tests** that run against an in-memory `chrome`, without a browser.

## Requirements

- [Node.js](https://nodejs.org) 22.12 or newer
- [pnpm](https://pnpm.io/installation)

## Quick start

```sh
git clone https://github.com/vblazenka/extensions-boilerplate-effect.git my-extension
cd my-extension
pnpm install
pnpm exec extension install chromium   # once per machine
pnpm dev
```

`pnpm dev` opens a separate browser with the extension loaded and reloads it when you save. To use a Chromium browser you already have, skip the `extension install` line and set `CHROMIUM_BINARY` to the path of its binary.

Extension.js collects anonymous usage data. To turn that off, run `pnpm exec extension telemetry disable`.

## Commands

| Command          | What it does                                          |
| ---------------- | ----------------------------------------------------- |
| `pnpm dev`       | Runs the extension and reloads on save                |
| `pnpm build`     | Writes a production build to `dist/chrome`            |
| `pnpm zip`       | Builds and writes a ZIP file for the Chrome Web Store |
| `pnpm preview`   | Opens the production build in a browser               |
| `pnpm check`     | Builds, then checks formatting, lint, types and tests |
| `pnpm test`      | Runs the tests                                        |
| `pnpm lint:fix`  | Fixes what Oxlint can fix                             |
| `pnpm format`    | Formats everything                                    |
| `pnpm typecheck` | Checks types                                          |

## Make it your own

1. Start a new history: delete the `.git` folder and run `git init`.
2. Change the names: `name`, `description` and `repository` in `package.json`, `name`, `description` and `default_title` in `src/manifest.json`, the heading in `src/popup/popup.tsx`, and the title in `AGENTS.md`.
3. Replace the icons in `src/images`.
4. Set `content_scripts.matches` and `permissions` in `src/manifest.json`, and `startingUrl` in `extension.config.js`.
5. Replace the example: `src/background/visits.ts`, `src/content/banner.ts`, the fields in `src/shared/settings.ts`, and their tests.
6. Replace this README. Keep the MIT notice in `LICENSE` with the code you reuse.

## Layout

| Path             | What is in it                                                                  |
| ---------------- | ------------------------------------------------------------------------------ |
| `src/background` | Service worker: the handlers for background calls                              |
| `src/content`    | Content script. Plain DOM, without React. Effect already makes it about 190 KB |
| `src/popup`      | Popup page                                                                     |
| `src/options`    | Options page                                                                   |
| `src/ui`         | Atoms, components and styles that the React pages share                        |
| `src/shared`     | Storage, settings and the RPC layer                                            |
| `tests`          | Vitest tests that run against an in-memory `chrome`                            |

## How to add things

**A background call.** Add an `Rpc.make` to `src/shared/rpc/contract.ts`, then its handler to `src/background/handlers.ts`. A missing handler is a type error.

Content scripts can only make the calls listed in `contentScriptRpcs`. They run inside web pages, so add a call there only if you would let a hostile page make it.

**A stored value.** Use `makeStoredValue` with an area, a key, a schema and an initial value, as in `src/shared/settings.ts`.

- Put it in `local` unless a content script has to read it. Content scripts can read and change everything in `sync`, so keep secrets out of it.
- Write it only in the background, behind a call. Two pages that write the same value can undo each other's changes.
- When you add a field to a schema that is already in use, give it a default with `Schema.withDecodingDefaultKey`, or older stored values stop decoding.

**A Chrome event listener.** Add it at the top level of `src/background/index.ts`, before any Effect runs. Chrome only wakes the service worker for listeners added while the script loads.

## Lint rules

`.oxlintrc.json` combines two sets of rules:

- [anti-slop](https://github.com/dmmulroy/anti-slop), copied into `tools/oxlint/anti-slop` so you can edit it. Its `UPSTREAM.md` records the source commit.
- The strict Effect rules from [`@effect/tsgo`](https://github.com/Effect-TS/tsgo). They need its build of Oxlint, so use `pnpm lint` and not `pnpm exec oxlint`.

## Updating dependencies

Versions are exact on purpose. Update these together:

- `oxlint`, `@oxlint/plugins`, `oxlint-tsgolint`, `typescript` and `@effect/tsgo`. Each `@effect/tsgo` release supports specific versions of the others and lists them in its README.
- `effect`, `@effect/atom-react` and `@effect/vitest`. The RPC and atom modules are marked unstable, so a minor release can break them.

## Contributing

Bug reports and pull requests are welcome. For a larger change, please [open an issue](https://github.com/vblazenka/extensions-boilerplate-effect/issues) first so we can agree on the approach. Run `pnpm check` before you open a pull request.

## License

[MIT](LICENSE) © Vedran Blazenka

The rules in `tools/oxlint/anti-slop` come from [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop), also under the [MIT license](tools/oxlint/anti-slop/LICENSE).
