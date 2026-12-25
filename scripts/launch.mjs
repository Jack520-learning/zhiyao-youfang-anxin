import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  readdirSync,
  statSync
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const url = "http://127.0.0.1:8788";
const isWindows = process.platform === "win32";
const npm = isWindows ? "npm.cmd" : "npm";
const buildInputs = [
  "index.html",
  "package.json",
  "package-lock.json",
  "vite.config.ts",
  "tsconfig.json",
  "tsconfig.app.json",
  "tsconfig.node.json",
  "public",
  "src"
];

function ensureSupportedNode() {
  const [major, minor] = process.versions.node
    .split(".")
    .map(Number);
  if (major > 20 || (major === 20 && minor >= 19)) {
    return;
  }
  console.error(
    `当前 Node.js 版本为 ${process.versions.node}，需要 Node.js 20.19.0 或更高版本。`
  );
  process.exit(1);
}

function latestModifiedAt(target) {
  if (!existsSync(target)) return 0;
  const stat = statSync(target);
  if (stat.isFile()) return stat.mtimeMs;
  if (!stat.isDirectory()) return 0;
  let latest = stat.mtimeMs;
  for (const entry of readdirSync(target)) {
    latest = Math.max(
      latest,
      latestModifiedAt(join(target, entry))
    );
  }
  return latest;
}

function runBuild() {
  const result = spawnSync(npm, ["run", "build"], {
    cwd: root,
    stdio: "inherit",
    shell: isWindows
  });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

function runBuildIfNeeded() {
  const outputPath = join(root, "dist", "index.html");
  const serviceWorkerPath = join(root, "dist", "sw.js");
  const outputReady =
    existsSync(outputPath) &&
    existsSync(serviceWorkerPath);
  const outputTime = outputReady
    ? statSync(outputPath).mtimeMs
    : 0;
  const sourceTime = Math.max(
    ...buildInputs.map((entry) =>
      latestModifiedAt(join(root, entry))
    )
  );
  if (outputTime >= sourceTime) {
    console.log("前端构建已是最新，跳过重复构建。");
    return;
  }
  runBuild();
}

async function isServerReady() {
  try {
    const response = await fetch(`${url}/api/health`, {
      signal: AbortSignal.timeout(800)
    });
    return response.ok;
  } catch {
    return false;
  }
}

function openBrowser() {
  if (
    process.env.ZHIYAO_LAUNCH_NO_BROWSER === "1"
  ) {
    console.log(`网站已启动：${url}`);
    return;
  }
  const command = isWindows
    ? "cmd.exe"
    : process.platform === "darwin"
      ? "open"
      : "xdg-open";
  const args = isWindows
    ? ["/d", "/c", "start", "", url]
    : [url];
  const child = spawn(command, args, {
    cwd: root,
    stdio: "ignore",
    detached: true,
    windowsHide: isWindows
  });
  child.on("error", () => {
    console.log(`请在浏览器中打开 ${url}`);
  });
  child.unref();
}

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (await isServerReady()) {
      openBrowser();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  console.warn(`服务启动较慢，请稍后手动打开 ${url}`);
}

ensureSupportedNode();
runBuildIfNeeded();

if (await isServerReady()) {
  openBrowser();
  process.exit(0);
}

const server = spawn(npm, ["start"], {
  cwd: root,
  stdio: "inherit",
  shell: isWindows
});

void waitForServer();

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (!server.killed) server.kill(signal);
  });
}

server.on("error", (error) => {
  console.error("无法启动网站服务：", error.message);
  process.exitCode = 1;
});

server.on("exit", (code) => {
  process.exit(code ?? 0);
});
