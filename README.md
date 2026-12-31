# Chrome Extension Boilerplate

A starting point for Chrome extensions, built with [Extension.js](https://extension.js.org), [Effect](https://effect.website), React and strict TypeScript. Oxlint and Oxfmt do the linting and formatting.

The example extension shows a banner on `example.com`. The popup turns it on and off and shows a visit count, and the options page changes the text.

## Start

```sh
pnpm install
pnpm exec extension install chromium   # once per machine
pnpm dev
```

`pnpm dev` opens a separate browser with the extension loaded and reloads it when you save. To use a Chromium browser you already have, skip the install and set `CHROMIUM_BINARY` to the path of its binary.

| Command          | What it does                                                              |
| ---------------- | ------------------------------------------------------------------------- |
| `pnpm dev`       | Runs the extension with hot reload                                        |
| `pnpm build`     | Writes a production build to `dist/chrome`                                |
| `pnpm zip`       | Builds and writes a ZIP file for the Chrome Web Store                     |
| `pnpm check`     | Builds, then checks formatting, lint, types and tests                     |
| `pnpm lint:fix`  | Fixes what Oxlint can fix                                                 |
| `pnpm format`    | Formats everything                                                        |
| `pnpm typecheck` | Checks types. In a fresh clone, run `pnpm build` first to generate types. |

## Start a new extension from this

1. Change `name` and `description` in `package.json` and `src/manifest.json`, and the title in `src/popup/popup.tsx`.
2. Replace the icons in `src/images`.
3. Set `content_scripts.matches` and `permissions` in `src/manifest.json`, and `startingUrl` in `extension.config.js`.
4. Replace the example: `src/background/visits.ts`, `src/content/banner.ts`, and the fields in `src/shared/settings.ts`.

## Layout

| Path             | What is in it                                                         |
| ---------------- | --------------------------------------------------------------------- |
| `src/background` | Service worker: the handlers for background calls                     |
| `src/content`    | Content script. Plain DOM, without React, to keep injected code small |
| `src/popup`      | Popup page                                                            |
| `src/options`    | Options page                                                          |
| `src/ui`         | Atoms and styles that the React pages share                           |
| `src/shared`     | Storage, settings and the RPC layer                                   |
| `tests`          | Vitest tests that run against an in-memory `chrome`                   |

## How to add things

**A background call.** Add an `Rpc.make` to `src/shared/rpc/contract.ts`, then its handler to `src/background/handlers.ts`. A missing handler is a type error. Content scripts can only make the calls listed in `contentScriptRpcs`.

**A stored value.** Use `makeStoredValue` with a key, a schema and an initial value, as in `src/shared/settings.ts`. When you add a field to a schema that is already in use, give it a default with `Schema.withDecodingDefaultKey`, or older stored values stop decoding.

**A Chrome event listener.** Add it at the top level of `src/background/index.ts`, before any Effect runs. Chrome only wakes the service worker for listeners added while the script loads.

## Lint rules

`.oxlintrc.json` combines two sets of rules:

- [anti-slop](https://github.com/dmmulroy/anti-slop), copied into `tools/oxlint/anti-slop` so you can edit it. Its `UPSTREAM.md` records the source commit.
- The strict Effect rules from [`@effect/tsgo`](https://github.com/Effect-TS/tsgo). They need its build of Oxlint, so use `pnpm lint` and not `pnpm exec oxlint`.

## Updating dependencies

Versions are exact on purpose. Update these together:

- `oxlint`, `@oxlint/plugins`, `oxlint-tsgolint`, `typescript` and `@effect/tsgo`. Each `@effect/tsgo` release supports specific versions of the others and lists them in its README.
- `effect`, `@effect/atom-react` and `@effect/vitest`. The RPC and atom modules are marked unstable, so a minor release can break them.
