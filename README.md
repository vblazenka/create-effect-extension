<!-- boilerplate -->

<div align="center">

<img src="docs/logo.svg" width="112" alt="">

<h1>Effect Extension</h1>

<p><strong>A browser extension boilerplate that is built for coding agents and type-safe end to end.</strong><br>It tells your agent how to work and checks what it writes.</p>

[![Website](https://img.shields.io/badge/website-Effect_Extension-2563eb)](https://vblazenka.github.io/create-effect-extension/)
[![CI](https://img.shields.io/github/actions/workflow/status/vblazenka/create-effect-extension/ci.yml?branch=main&label=CI&logo=github)](https://github.com/vblazenka/create-effect-extension/actions/workflows/ci.yml)
[![npm](https://img.shields.io/badge/npm-create--effect--extension-2563eb?logo=npm)](https://www.npmjs.com/package/create-effect-extension)
[![License: MIT](https://img.shields.io/badge/license-MIT-2563eb)](LICENSE)

</div>

```sh
pnpm create effect-extension
```

It uses [Extension.js](https://extension.js.org), [Effect](https://effect.website), React and strict TypeScript. One project builds for Chrome, Edge, Firefox and Safari.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/example-dark.png">
  <img src="docs/example-light.png" alt="The example extension on example.com: a blue banner in the corner of the page, and the popup with a switch for the banner, a visit count and an Options button">
</picture>

The example extension shows a banner on `example.com`. The popup turns it on and off and shows a visit count, and the options page changes the text.

## Features

- **Instructions for agents.** `AGENTS.md` says which docs to read, how to try a change in a real browser and when a change is done.
- **One command to pass.** `pnpm check` builds the extension, then checks formatting, lint, types and tests.
- **Typed calls to the background.** The popup, options page and content scripts share one contract, and errors keep their types across it. Content scripts can only make the calls you list.
- **Checked storage.** Every stored value has a schema, and a settings change reaches open pages right away.
- **Strict linting.** Oxlint runs with type information, the anti-slop rules and Effect's own rules. Oxfmt does the formatting.
- **Fast tests** that run against an in-memory `chrome`, without a browser.
- **Reload on save** for every part of the extension, with no bundler to configure.

## Start an extension

`pnpm create effect-extension` asks for a folder, a name and which browsers you want, then writes a new project that is set up for those. At the end it prints the commands that install and run the extension. The rest of this page applies inside that folder.

To skip the questions, answer them on the command line:

```sh
pnpm create effect-extension my-extension --browsers chrome,firefox --yes
```

The first argument is the folder. These options are all optional:

| Option            | What it sets                                                            | Default                |
| ----------------- | ----------------------------------------------------------------------- | ---------------------- |
| `--name`          | The name people see in the browser                                      | From the folder        |
| `--browsers`      | `chrome`, `edge`, `firefox` and `safari`, separated by commas           | `chrome`               |
| `--firefox-id`    | The Firefox add-on ID                                                   | `<folder>@example.com` |
| `--safari-prefix` | The start of the Safari bundle ID, usually a domain of yours in reverse | `com.example`          |
| `--yes`           | Uses the defaults for what you leave out, instead of asking             |                        |

<!-- /boilerplate -->

## Requirements

- [Node.js](https://nodejs.org) 22.12 or newer
- [pnpm](https://pnpm.io/installation)

## Quick start

```sh
pnpm install
pnpm exec extension install chromium   # once per machine, or firefox
pnpm dev
```

`pnpm dev` opens a separate browser with the extension loaded and reloads it when you save. To use a browser you already have, skip the `extension install` line and set `CHROMIUM_BINARY` or `FIREFOX_BINARY` to the path of its binary.

Any program on your computer can control that browser while it runs, so sign in only with test accounts.

Extension.js collects anonymous usage data. To turn that off, run `pnpm exec extension telemetry disable`.

## Commands

| Command          | What it does                                          |
| ---------------- | ----------------------------------------------------- |
| `pnpm dev`       | Runs the extension and reloads on save                |
| `pnpm build`     | Writes a production build per browser to `dist`       |
| `pnpm zip`       | Builds and writes a ZIP file per store                |
| `pnpm preview`   | Opens the production build in a browser               |
| `pnpm check`     | Builds, then checks formatting, lint, types and tests |
| `pnpm test`      | Runs the tests                                        |
| `pnpm lint:fix`  | Fixes what Oxlint can fix                             |
| `pnpm format`    | Formats everything                                    |
| `pnpm typecheck` | Checks types                                          |

With more than one browser, `package.json` also has a `dev` script for each of the others, such as `pnpm dev:firefox`.

## Browsers

| Browser      | Needs                        | Good to know                                                                    |
| ------------ | ---------------------------- | ------------------------------------------------------------------------------- |
| Chrome, Edge | Version 140                  | The background is a service worker that stops when idle                         |
| Firefox      | Version 142 and an add-on ID | Content scripts can read `storage.local`, because Firefox has no way to stop it |
| Safari       | macOS, Xcode and a bundle ID | `pnpm build:safari` makes an app that holds the extension                       |

<!-- boilerplate -->

The example was run in Chrome 159 and Firefox 162. The Edge and Safari builds succeed, but nobody has run them in those browsers yet.

<!-- /boilerplate -->

The add-on ID is in `src/manifest.json` and the bundle ID in `extension.config.js`. Neither can change once you publish. The Safari build fails unless the bundle ID ends in the extension's name, with hyphens for spaces.

The code calls `chrome.*`, which all of them support. When a manifest key has to differ, [prefix it with the browser](https://extension.js.org/docs/features/browser-specific-fields), such as `firefox:permissions`.

## Replace the example

1. Replace the icons in `src/images`, and the `description` in `src/manifest.json`.
2. Set `content_scripts.matches` and `permissions` in `src/manifest.json`, and `startingUrl` in `extension.config.js`. Match as few sites as you can: every matched site gets the access described below.
3. Replace `src/background/visits.ts`, `src/content/banner.ts`, the fields in `src/shared/settings.ts`, and their tests.

## Layout

| Path             | What is in it                                                                  |
| ---------------- | ------------------------------------------------------------------------------ |
| `src/background` | Background script: the handlers for calls from the other parts                 |
| `src/content`    | Content script. Plain DOM, without React. Effect already makes it about 190 KB |
| `src/popup`      | Popup page                                                                     |
| `src/options`    | Options page                                                                   |
| `src/ui`         | Atoms, components and styles that the React pages share                        |
| `src/shared`     | Storage, settings and the RPC layer                                            |
| `tests`          | Vitest tests that run against an in-memory `chrome`                            |

## How to add things

**A background call.** Add an `Rpc.make` to `src/shared/rpc/contract.ts`, then its handler to `src/background/handlers.ts`. A missing handler is a type error.

Content scripts can only make the calls listed in `contentScriptRpcs`. They run inside web pages, so add a call there only if you would let a hostile page make it, as often as it likes. The page can also see what you add to it, so show private data in the popup or options page instead.

**A stored value.** Use `makeStoredValue` with an area, a key, a schema and an initial value, as in `src/shared/settings.ts`.

- Put it in `local` unless a content script has to read it. Content scripts can read and change everything in `sync`, so keep secrets out of it.
- Keep secrets out of `local` too if you build for Firefox, or make sure your content script runs only on sites you trust.
- Write it only in the background, behind a call. Two pages that write the same value can undo each other's changes.
- When you add a field to a schema that is already in use, give it a default with `Schema.withDecodingDefaultKey`, or older stored values stop decoding.

**A browser event listener.** Add it at the top level of `src/background/index.ts`, before any Effect runs. Browsers only wake the background for listeners added while the script loads.

## Lint rules

`.oxlintrc.json` combines two sets of rules:

- [anti-slop](https://github.com/dmmulroy/anti-slop), copied into `tools/oxlint/anti-slop` so you can edit it. Its `UPSTREAM.md` records the source commit.
- The strict Effect rules from [`@effect/tsgo`](https://github.com/Effect-TS/tsgo). They need its build of Oxlint, so use `pnpm lint` and not `pnpm exec oxlint`.

## Updating dependencies

Versions are exact on purpose. Update these together:

- `oxlint`, `@oxlint/plugins`, `oxlint-tsgolint`, `typescript` and `@effect/tsgo`. Each `@effect/tsgo` release supports specific versions of the others and lists them in its README.
- `effect`, `@effect/atom-react` and `@effect/vitest`. The RPC and atom modules are marked unstable, so a minor release can break them.

<!-- boilerplate -->

## Contributing

Bug reports and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to work on this repository and how to release it, and [CHANGELOG.md](CHANGELOG.md) lists what changed.

## License

[MIT](LICENSE) © Vedran Blazenka

The rules in `tools/oxlint/anti-slop` come from [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop), also under the [MIT license](tools/oxlint/anti-slop/LICENSE).

<!-- /boilerplate -->
