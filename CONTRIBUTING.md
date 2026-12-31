# Contributing

For a larger change, please [open an issue](https://github.com/vblazenka/extensions-boilerplate-effect/issues) first so we can agree on the approach.

## Making a change

1. Run `pnpm install`, then make the change. `README.md` explains how the project is laid out.
2. If people who start an extension would notice the change, add a line to `CHANGELOG.md` under `Unreleased`.
3. Run `pnpm check`. CI runs it too, and starts a new extension on Linux, macOS and Windows.

The `create` folder holds the command that starts an extension. It copies the files in this repository, without `create`, `docs`, `.github`, this file, the changelog, and the parts between `boilerplate` comments in the Markdown files.

## Making a release

The version is in `create/package.json`. The one in the main `package.json` is where a new extension starts, so leave it alone.

1. Set the new version in `create/package.json`, such as `1.0.0-beta.2`.
2. In `CHANGELOG.md`, put a heading such as `## 1.0.0-beta.2 (2027-01-31)` under `## Unreleased`, above the changes.
3. Commit both to `main` and wait for CI to pass.
4. Push the tag: `git tag v1.0.0-beta.2 && git push origin v1.0.0-beta.2`.

The release workflow stops if the tag, the version and the changelog do not agree. Otherwise it runs the checks and makes a GitHub release with the notes from the changelog and the packed command.

## Publishing to npm

Releases do not go to npm yet. npm needs the first version to be published by hand, so turning it on takes three steps:

1. Run `npm publish --tag latest` in `create`.
2. In the package's settings on npmjs.com, add a trusted publisher for this repository and the workflow `release.yml`, and allow it to run `npm publish`.
3. Run `gh variable set PUBLISH_TO_NPM --body true`.

From then on, each release also goes to npm. It needs no token.
