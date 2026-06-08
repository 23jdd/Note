import { defineConfig } from "vite";
import wails from "@wailsio/runtime/plugins/vite";

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    host: "127.0.0.1",
    port:  9246,
    strictPort: true,
  },
  plugins: [wails("./bindings")],
});
