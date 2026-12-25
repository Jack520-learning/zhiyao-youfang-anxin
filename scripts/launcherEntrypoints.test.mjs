import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  describe,
  expect,
  it
} from "vitest";

function readRootFile(name) {
  return readFileSync(
    resolve(process.cwd(), name),
    "utf8"
  );
}

describe("one-click launchers", () => {
  const scripts = {
    windows:
      "一键启动智药有方-安心药伴.cmd",
    macos:
      "一键启动智药有方-安心药伴.command",
    unix: "一键启动智药有方-安心药伴.sh"
  };

  it("routes all three operating systems through the same launcher", () => {
    const windows = readRootFile(scripts.windows);
    const macos = readRootFile(scripts.macos);
    const unix = readRootFile(scripts.unix);

    expect(windows).toMatch(
      /call npm run launch/i
    );
    expect(macos).toContain("npm run launch");
    expect(unix).toContain("npm run launch");
    expect(windows).toContain("where node");
    expect(windows).toContain("where npm");
    expect(macos).toContain("command -v node");
    expect(macos).toContain("command -v npm");
    expect(unix).toContain("command -v node");
    expect(unix).toContain("command -v npm");
  });

  it("supports opening the same production URL on every platform", () => {
    const launcher = readRootFile(
      "scripts/launch.mjs"
    );
    expect(launcher).toContain(
      'const url = "http://127.0.0.1:8788"'
    );
    expect(launcher).toContain('"cmd.exe"');
    expect(launcher).toContain('"open"');
    expect(launcher).toContain('"xdg-open"');
    expect(launcher).toContain(
      '["/d", "/c", "start", "", url]'
    );
  });
});
