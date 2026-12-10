# Rutetris

Tetris 2D/3D para navegador, construido con Vite y TypeScript.

## Desarrollo

Requiere Node.js 22.13+ y npm.

```sh
npm ci
npm run dev
npm test
npm run lint
npm run build
```

La lógica de juego del hito 1 está en `src/core` y no depende del DOM ni de Three.js.
