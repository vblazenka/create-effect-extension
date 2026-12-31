import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { copyTemplate } from "./template.js";

/**
 * @typedef {"chrome" | "edge" | "firefox" | "safari"} Browser
 * @typedef {object} Answers
 * @property {string} packageName
 * @property {string} name The name people see in the browser.
 * @property {ReadonlyArray<Browser>} browsers At least one. `pnpm dev` opens the first.
 * @property {string} firefoxId
 * @property {string} safariPrefix Start of the Safari bundle ID, such as `com.example`.
 */

/** @type {ReadonlyArray<{ readonly id: Browser, readonly label: string }>} */
export const browsers = [
  { id: "chrome", label: "Chrome" },
  { id: "edge", label: "Edge" },
  { id: "firefox", label: "Firefox" },
  { id: "safari", label: "Safari (needs macOS and Xcode)" },
];

/** Reads names or list numbers, such as `chrome, firefox` or `1 3`. `undefined` if one is unknown. */
export const parseBrowsers = (/** @type {string} */ text) => {
  const words = text
    .toLowerCase()
    .split(/[\s,]+/)
    .filter((word) => word !== "");

  const chosen = browsers.filter(
    ({ id }, index) => words.includes(id) || words.includes(String(index + 1)),
  );

  const known = words.every((word) =>
    browsers.some(({ id }, index) => word === id || word === String(index + 1)),
  );

  return known && chosen.length > 0 ? chosen.map(({ id }) => id) : undefined;
};

/** An npm package name made from a folder name. */
export const toPackageName = (/** @type {string} */ folder) =>
  folder
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "") || "my-extension";

/** `my-extension` becomes `My Extension`. */
export const toTitle = (/** @type {string} */ packageName) =>
  packageName
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

// Chrome Web Store limit.
export const isName = (/** @type {string} */ name) => name.length > 0 && name.length <= 75;

export const isFirefoxId = (/** @type {string} */ id) =>
  id.length <= 80 && /^(\{[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\}|[\w.-]*@[\w.-]+)$/i.test(id);

export const isBundlePrefix = (/** @type {string} */ prefix) =>
  /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/i.test(prefix);

/** The Safari build fails unless the bundle ID ends in the name, written like this. */
const toBundleId = (/** @type {string} */ prefix, /** @type {string} */ name) =>
  `${prefix}.${name.replaceAll(/[^a-z0-9]+/gi, "-")}`;

const edit = (/** @type {string} */ path, /** @type {(text: string) => string} */ change) =>
  writeFileSync(path, change(readFileSync(path, "utf8")));

/** Replaces text that has to be there, so a change to the template cannot go unnoticed. */
const replace = (
  /** @type {string} */ text,
  /** @type {string | RegExp} */ from,
  /** @type {string} */ to,
) => {
  if (text.search(from) === -1) throw new Error(`The template no longer contains ${from}`);

  return text.replace(from, () => to);
};

const editJson = (
  /** @type {string} */ path,
  /** @type {(json: Record<string, any>) => void} */ change,
) =>
  edit(path, (text) => {
    const json = JSON.parse(text);
    change(json);

    // Oxfmt keeps a list with one short item on one line.
    return `${JSON.stringify(json, null, 2).replaceAll(/\[\n\s+(".*")\n\s+\]/g, "[$1]")}\n`;
  });

/** Removes the parts of a document that are about the boilerplate itself. */
const withoutBoilerplate = (/** @type {string} */ text) =>
  `${text.replaceAll(/<!-- boilerplate -->.*?<!-- \/boilerplate -->\n*/gs, "").trimEnd()}\n`;

/** Chrome itself no longer loads extensions from the command line, so Chromium stands in for it. */
const devBrowser = (/** @type {Browser | undefined} */ browser) =>
  browser === "chrome" ? "chromium" : browser;

const scriptsFor = (/** @type {ReadonlyArray<Browser>} */ chosen) => {
  const [first, ...others] = chosen;
  // Safari needs macOS and Xcode, so its build stays apart from the ones that run anywhere.
  const portable = chosen.filter((browser) => browser !== "safari");
  const main = portable.length > 0 ? portable.join(",") : "safari";

  return {
    dev: `extension dev --browser=${devBrowser(first)}`,
    ...Object.fromEntries(
      others.map((browser) => [`dev:${browser}`, `extension dev --browser=${devBrowser(browser)}`]),
    ),
    build: `extension build --browser=${main}`,
    ...(main !== "safari" &&
      chosen.includes("safari") && { "build:safari": "extension build --browser=safari" }),
    ...(main !== "safari" && {
      zip: `extension build --browser=${main} --zip`,
      preview: `extension preview --browser=${devBrowser(portable[0])} --output-path dist/${portable[0]}`,
    }),
  };
};

/** Writes a new extension project to `target`, which has to be empty or missing. */
export const createProject = (/** @type {string} */ target, /** @type {Answers} */ answers) => {
  const { packageName, name, firefoxId, safariPrefix } = answers;
  const has = (/** @type {Browser} */ browser) => answers.browsers.includes(browser);
  copyTemplate(target);

  editJson(join(target, "package.json"), (json) => {
    const scripts = Object.entries(json["scripts"]).filter(
      ([script]) => !/^(dev|build|zip|preview)(:|$)/.test(script),
    );

    json["name"] = packageName;
    json["description"] = `${name}, a browser extension.`;
    json["scripts"] = { ...scriptsFor(answers.browsers), ...Object.fromEntries(scripts) };
    delete json["license"];
    delete json["repository"];
  });

  editJson(join(target, "src/manifest.json"), (json) => {
    json["name"] = name;
    json["description"] = `${name}, a browser extension.`;

    if (has("firefox")) json["firefox:browser_specific_settings"].gecko.id = firefoxId;
    else delete json["firefox:browser_specific_settings"];

    if (!has("chrome") && !has("edge")) delete json["chromium:minimum_chrome_version"];
  });

  if (has("safari")) {
    edit(join(target, "extension.config.js"), (text) =>
      replace(text, /bundleId: ".*"/, `bundleId: "${toBundleId(safariPrefix, name)}"`),
    );
  }

  // The title in the README is part of the boilerplate's own header.
  edit(join(target, "README.md"), (text) => `# ${name}\n\n${withoutBoilerplate(text)}`);

  edit(join(target, "AGENTS.md"), (text) =>
    replace(withoutBoilerplate(text), /^# .*/, `# ${name}`),
  );

  // The template's license covers the template. What to use for the extension is up to its author.
  renameSync(join(target, "LICENSE"), join(target, "LICENSE-boilerplate"));
};
