import { defineConfig, mergeConfig } from "vite";
import appConfig from "../../vite.config.js";

export default defineConfig(mergeConfig(appConfig, {
  // The signed-out baseline uses the production bundle without local credentials.
  envDir: false,
  envPrefix: [],
  build: { outDir: "node_modules/.cache/healthora-lighthouse/dist", emptyOutDir: true },
}));
