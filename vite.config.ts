import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const buildId = Date.now().toString(36);

function stampServiceWorker() {
  return {
    name: "stamp-service-worker",
    apply: "build" as const,
    closeBundle() {
      const serviceWorkerPath = fileURLToPath(
        new URL("./dist/sw.js", import.meta.url)
      );
      const source = readFileSync(serviceWorkerPath, "utf8");
      if (!source.includes("__BUILD_ID__")) {
        throw new Error("Service worker build placeholder is missing.");
      }
      writeFileSync(
        serviceWorkerPath,
        source.replaceAll("__BUILD_ID__", buildId)
      );
    }
  };
}

export default defineConfig({
  plugins: [react(), stampServiceWorker()],
  define: {
    "import.meta.env.APP_BUILD_ID": JSON.stringify(buildId)
  },
  server: {
    host: true,
    port: 5174,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8788",
        changeOrigin: true
      }
    }
  },
  build: {
    sourcemap: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react-vendor",
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/
            },
            {
              name: "ocr-vendor",
              test: /node_modules[\\/](tesseract\.js|@tesseract\.js-data)[\\/]/
            },
            {
              name: "knowledge-data",
              test: /src[\\/](catalog|data|evaluation)[\\/]/,
              maxSize: 360 * 1024
            }
          ]
        }
      }
    }
  }
});
