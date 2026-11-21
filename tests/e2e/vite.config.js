import { fileURLToPath } from "node:url";
import { mergeConfig } from "vite";
import appConfig from "../../vite.config.js";
import { backendOrigin } from "./support/endpoints.js";

export default mergeConfig(appConfig, {
  envDir: false,
  define: { "import.meta.env.VITE_API_BASE_URL": "globalThis.location.origin" },
  resolve: {
    alias: [{
      find: /^(?:\.{1,2}\/)+(?:services\/)?firebase(?:\.js)?$/,
      replacement: fileURLToPath(new URL("./support/firebaseAdapter.js", import.meta.url)),
    }],
  },
  server: { proxy: { "/api/v1": backendOrigin, "/__e2e/ai": backendOrigin } },
});
