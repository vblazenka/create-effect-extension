#!/usr/bin/env node
import { existsSync, readdirSync } from "node:fs";
import { basename, relative, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

import {
  browsers,
  createProject,
  isBundlePrefix,
  isFirefoxId,
  isName,
  parseBrowsers,
  toPackageName,
  toTitle,
} from "./project.js";

const help = `Starts a browser extension with Extension.js, Effect, React and Oxc.

Usage: create-effect-extension [folder] [options]

It asks for whatever you leave out.

  --name <name>              Name people see in the browser
  --browsers <list>          ${browsers.map(({ id }) => id).join(", ")}, separated by commas
  --firefox-id <id>          Add-on ID, such as my-extension@example.com
  --safari-prefix <prefix>   Start of the bundle ID, such as com.example
  -y, --yes                  Use the defaults instead of asking
  -h, --help                 Show this text
`;

const fail = (/** @type {string} */ message) => {
  console.error(message);
  process.exit(1);
};

const readArguments = () => {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        name: { type: "string" },
        browsers: { type: "string" },
        "firefox-id": { type: "string" },
        "safari-prefix": { type: "string" },
        yes: { type: "boolean", short: "y" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    return fail(
      `${error instanceof Error ? error.message : "Could not read the options"}\n\n${help}`,
    );
  }
};

const { values, positionals } = readArguments();

if (values.help === true) {
  console.log(help);
  process.exit(0);
}

const terminal =
  process.stdin.isTTY && values.yes !== true
    ? createInterface({ input: process.stdin, output: process.stdout })
    : undefined;

// Ctrl+C or Ctrl+D at a question.
terminal?.on("close", () => process.exit(1));

/**
 * Takes the answer from the command line, or asks until it is valid.
 *
 * @template A
 * @param {object} question
 * @param {string} question.text
 * @param {string | undefined} question.given
 * @param {string} question.initial
 * @param {(answer: string) => A | undefined} question.parse
 * @param {string} question.hint What a valid answer looks like.
 * @returns {Promise<A>}
 */
const ask = async ({ text, given, initial, parse, hint }) => {
  const parsed = parse(given ?? initial);

  if (given !== undefined || terminal === undefined) return parsed ?? fail(`${text}: ${hint}`);

  const answer = parse((await terminal.question(`${text} (${initial}): `)).trim() || initial);

  if (answer !== undefined) return answer;

  console.log(`  ${hint}`);

  return ask({ text, given, initial, parse, hint });
};

const when =
  (/** @type {(answer: string) => boolean} */ isValid) => (/** @type {string} */ answer) =>
    isValid(answer) ? answer : undefined;

const isFree = (/** @type {string} */ folder) =>
  !existsSync(folder) || readdirSync(folder).length === 0;

const folder = await ask({
  text: "Folder",
  given: positionals[0],
  initial: "my-extension",
  parse: when((answer) => isFree(resolve(answer))),
  hint: "That folder already has files in it.",
});

const target = resolve(folder);
const packageName = toPackageName(basename(target));

const name = await ask({
  text: "Name",
  given: values.name,
  initial: toTitle(packageName),
  parse: when(isName),
  hint: "Use 1 to 75 characters.",
});

if (terminal !== undefined && values.browsers === undefined) {
  console.log("\nWhich browsers is it for?");

  for (const [index, { label }] of browsers.entries()) console.log(`  ${index + 1}  ${label}`);
}

const chosen = await ask({
  text: "Numbers, separated by commas",
  given: values.browsers,
  initial: "1",
  parse: parseBrowsers,
  hint: `Choose from ${browsers.map(({ id }, index) => `${index + 1} (${id})`).join(", ")}.`,
});

const firefoxId = chosen.includes("firefox")
  ? await ask({
      text: "Firefox add-on ID, which cannot change once you publish",
      given: values["firefox-id"],
      initial: `${packageName}@example.com`,
      parse: when(isFirefoxId),
      hint: "Use the form name@example.com.",
    })
  : "";

const safariPrefix = chosen.includes("safari")
  ? await ask({
      text: "Start of the Safari bundle ID, which cannot change once you publish",
      given: values["safari-prefix"],
      initial: "com.example",
      parse: when(isBundlePrefix),
      hint: "Use the form com.example, usually a domain of yours in reverse.",
    })
  : "";

createProject(target, { packageName, name, browsers: chosen, firefoxId, safariPrefix });

const installs = chosen
  .filter((browser) => browser === "chrome" || browser === "firefox")
  .map((browser) => (browser === "chrome" ? "chromium" : browser));

console.log(`
Created ${name} in ${target}

Next:
  cd ${relative(process.cwd(), target) || "."}
  git init
  pnpm install${installs.map((browser) => `\n  pnpm exec extension install ${browser}   # once per machine`).join("")}
  pnpm dev
`);

terminal?.removeAllListeners("close").close();
