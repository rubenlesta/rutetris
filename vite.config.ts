import { defineConfig } from "vite";

const REPO_NAME = "tetris";

export default defineConfig({
  base: process.env.VITE_BASE || `/${REPO_NAME}/`,
  build: {
    chunkSizeWarningLimit: 600,
  },
});
