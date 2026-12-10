import { defineConfig } from "vite";

const REPO_NAME = "tetris"; // Replace with the repository name for local Pages builds.
const defaultBase = REPO_NAME.endsWith(".github.io") ? "/" : `/${REPO_NAME}/`;

export default defineConfig({
  base: process.env.VITE_BASE ?? defaultBase,
  build: {
    chunkSizeWarningLimit: 600,
  },
});
