import { defineConfig, loadEnv, type Connect } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { seriesApi } from "./server/series.ts";
import coach from "./api/coach-brief.ts";

function attach(server: { middlewares: Connect.Server }) {
  server.middlewares.use("/api/coach-brief", coach);
}
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "GEMINI_");
  for (const name of ["GEMINI_API_KEY", "GEMINI_MODEL"])
    if (env[name]) process.env[name] ??= env[name];
  return {
    build: {
      rolldownOptions: {
        onLog(level, log, forward) {
          // React compiler opt-out has no runtime effect in precompiled code.
          if (
            log.code === "MODULE_LEVEL_DIRECTIVE" &&
            log.message.includes("use no memo") &&
            log.message.includes("react-compiler-runtime")
          )
            return;
          forward(level, log);
        },
      },
    },
    plugins: [
      react(),
      tailwind(),
      seriesApi,
      {
        name: "stage-copilot",
        configureServer: attach,
        configurePreviewServer: attach,
      },
    ],
  };
});
