import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

/** Демо без сервера (src/demo): vite --mode demo, vite build --mode demo или VITE_DEMO=1 */
function demoEntry(): Plugin {
  return {
    name: "portfolio-demo-entry",
    transformIndexHtml: {
      order: "pre",
      handler: (html) => html.replace('src="/src/main.tsx"', 'src="/src/demo/entry.ts"'),
    },
  };
}

export default defineConfig(({ mode }) => {
  const demo = mode === "demo" || loadEnv(mode, process.cwd(), "VITE_").VITE_DEMO === "1";
  return {
    plugins: [react(), tailwindcss(), ...(demo ? [demoEntry()] : [])],
    resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
    server: { port: 8443, strictPort: true },
    preview: { port: 8443 },
  };
});
