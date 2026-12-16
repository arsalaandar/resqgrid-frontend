import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { mockApiPlugin } from "./mock/mock-api";

/*
 * In development the browser talks to this dev server, and /api is answered
 * either by the built-in demo backend (default) or forwarded to a real
 * ResQGrid backend when VITE_PROXY_TARGET is set. Either way the browser only
 * ever talks to one origin, so the backend needs no CORS configuration.
 *
 * __DEMO_MODE__ is true only for the dev server running on the built-in demo
 * backend. Production builds always get false, so demo accounts never ship.
 */
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.VITE_PROXY_TARGET;
  return {
    plugins: [react(), ...(target ? [] : [mockApiPlugin()])],
    define: {
      __DEMO_MODE__: JSON.stringify(command === "serve" && !target),
    },
    server: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true,
      ...(target
        ? {
            proxy: {
              "/api": { target, changeOrigin: true, secure: true },
            },
          }
        : {}),
    },
    preview: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true,
      ...(target
        ? {
            proxy: {
              "/api": { target, changeOrigin: true, secure: true },
            },
          }
        : {}),
    },
  };
});