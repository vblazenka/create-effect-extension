import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, assert, beforeEach, describe, it } from "vitest";

const command = join(import.meta.dirname, "index.js");

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "create-extension-"));
});

afterEach(() => {
  rmSync(folder, { recursive: true });
});

const create = (...options: ReadonlyArray<string>) => {
  execFileSync(process.execPath, [command, "my-tool", "--yes", ...options], { cwd: folder });

  return (file: string) => readFileSync(join(folder, "my-tool", file), "utf8");
};

describe("create-effect-extension", () => {
  it("sets up a project for the chosen browsers", () => {
    const read = create(
      "--name",
      "My Tool",
      "--browsers",
      "firefox,chrome",
      "--firefox-id",
      "a@b.c",
    );

    const project = JSON.parse(read("package.json"));
    assert.strictEqual(project.name, "my-tool");
    assert.notProperty(project, "repository");
    assert.strictEqual(project.scripts.dev, "extension dev --browser=chromium");
    assert.strictEqual(project.scripts["dev:firefox"], "extension dev --browser=firefox");
    assert.notProperty(project.scripts, "dev:edge");
    assert.strictEqual(project.scripts.build, "extension build --browser=chrome,firefox");
    assert.property(project.scripts, "check");
    const manifest = JSON.parse(read("src/manifest.json"));
    assert.strictEqual(manifest.name, "My Tool");
    assert.strictEqual(manifest["firefox:browser_specific_settings"].gecko.id, "a@b.c");
  });

  it("leaves out what a browser that was not chosen needs", () => {
    const read = create("--browsers", "firefox");
    const firefox = JSON.parse(read("src/manifest.json"));
    assert.notProperty(firefox, "chromium:minimum_chrome_version");
    assert.strictEqual(
      JSON.parse(read("package.json")).scripts.dev,
      "extension dev --browser=firefox",
    );
    rmSync(join(folder, "my-tool"), { recursive: true });
    create("--browsers", "chrome");
    assert.notProperty(JSON.parse(read("src/manifest.json")), "firefox:browser_specific_settings");
  });

  it("keeps the Safari build apart, because it needs Xcode", () => {
    const read = create(
      "--name",
      "My Tool",
      "--browsers",
      "chrome,safari",
      "--safari-prefix",
      "org.test",
    );

    const { scripts } = JSON.parse(read("package.json"));
    assert.strictEqual(scripts.build, "extension build --browser=chrome");
    assert.strictEqual(scripts["build:safari"], "extension build --browser=safari");
    assert.include(read("extension.config.js"), 'bundleId: "org.test.My-Tool"');
  });

  it("leaves out the parts about the boilerplate", () => {
    const read = create();
    assert.match(read("README.md"), /^# My Tool\n/);

    for (const file of ["README.md", "AGENTS.md"])
      assert.notMatch(read(file), /boilerplate|effect extension/i);

    assert.include(read("LICENSE-boilerplate"), "MIT License");
    assert.include(read(".gitignore"), "node_modules");

    for (const path of ["create", "docs", ".github", "CHANGELOG.md", "CONTRIBUTING.md"]) {
      assert.isFalse(existsSync(join(folder, "my-tool", path)), path);
    }
  });

  it.each(["chrome", "edge", "firefox", "safari", "chrome,edge,firefox,safari"])(
    "writes files that pass the format check for %s",
    (browsers) => {
      create("--browsers", browsers);

      const oxfmt = join(import.meta.dirname, "../node_modules/.bin/oxfmt");

      const { status, stdout } = spawnSync(oxfmt, ["--check"], {
        cwd: join(folder, "my-tool"),
        encoding: "utf8",
      });

      assert.strictEqual(status, 0, stdout);
    },
  );

  it("works from the published package", () => {
    execFileSync("npm", ["pack", "--silent", "--pack-destination", folder], {
      cwd: import.meta.dirname,
    });
    const archive = readdirSync(folder).find((file) => file.endsWith(".tgz")) ?? "";
    execFileSync("tar", ["-xzf", archive], { cwd: folder });
    execFileSync(process.execPath, [join("package", "index.js"), "packed", "--yes"], {
      cwd: folder,
    });
    create("--name", "Packed");

    const files = (project: string) =>
      readdirSync(join(folder, project), { recursive: true, encoding: "utf8" }).toSorted();

    assert.deepStrictEqual(files("packed"), files("my-tool"));
    assert.isFalse(existsSync(join(import.meta.dirname, "template")));
  }, 20_000);

  it.each([
    ["an unknown browser", ["--browsers", "netscape"]],
    ["a bad add-on ID", ["--browsers", "firefox", "--firefox-id", "nope"]],
    ["a bad bundle ID", ["--browsers", "safari", "--safari-prefix", "nope"]],
    ["an unknown option", ["--colour"]],
  ])("refuses %s and writes nothing", (_, options) => {
    const { status } = spawnSync(process.execPath, [command, "my-tool", "--yes", ...options], {
      cwd: folder,
    });

    assert.strictEqual(status, 1);
    assert.isFalse(existsSync(join(folder, "my-tool")));
  });

  it("refuses a folder that already has files", () => {
    writeFileSync(join(folder, "notes.txt"), "keep me");
    const { status } = spawnSync(process.execPath, [command, ".", "--yes"], { cwd: folder });
    assert.strictEqual(status, 1);
    assert.strictEqual(readFileSync(join(folder, "notes.txt"), "utf8"), "keep me");
  });
});
