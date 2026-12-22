import { access, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import * as webpush from "web-push";

const root = process.argv[2]
  ? resolve(process.argv[2])
  : process.cwd();
const dataDir = join(root, "data");
const vapidPath = join(dataDir, "vapid.json");

try {
  await access(vapidPath);
} catch {
  await mkdir(dataDir, { recursive: true });
  await writeFile(
    vapidPath,
    JSON.stringify(webpush.generateVAPIDKeys(), null, 2),
    "utf8"
  );
  console.log("Created temporary CI VAPID configuration.");
}
