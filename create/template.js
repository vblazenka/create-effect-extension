import { execFileSync } from "node:child_process";
import { cpSync, existsSync, renameSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const packed = join(import.meta.dirname, "template");
const repository = join(import.meta.dirname, "..");

// npm leaves these files out of a package, so they travel under another name.
const renamed = new Map([
  [".gitignore", "_gitignore"],
  ["pnpm-lock.yaml", "_pnpm-lock.yaml"],
]);

/** Files that are about this repository and not about the extension someone starts from it. */
const isTemplateFile = (/** @type {string} */ file) =>
  !/^((create|docs|\.github)\/|(CHANGELOG|CONTRIBUTING)\.md$)/.test(file);

const trackedFiles = () =>
  execFileSync("git", ["ls-files", "-z"], { cwd: repository, encoding: "utf8" })
    .split("\0")
    .filter((file) => file !== "" && isTemplateFile(file) && existsSync(join(repository, file)));

const copyTracked = (/** @type {string} */ target, /** @type {Map<string, string>} */ names) => {
  for (const file of trackedFiles()) {
    const name = names.get(basename(file)) ?? basename(file);
    cpSync(join(repository, file), join(target, dirname(file), name));
  }
};

/** Puts the template into this package, so the published command needs no download. */
export const packTemplate = () => copyTracked(packed, renamed);

/** Removes the packed template, so a clone goes back to using the repository's own files. */
export const removePackedTemplate = () => rmSync(packed, { recursive: true });

/** Copies the template from this package, or from the repository when run from a clone. */
export const copyTemplate = (/** @type {string} */ target) => {
  if (!existsSync(packed)) {
    copyTracked(target, new Map());

    return;
  }

  cpSync(packed, target, { recursive: true });

  for (const [name, packedName] of renamed) {
    renameSync(join(target, packedName), join(target, name));
  }
};
