# Rutetris

Tetris para navegador, construido con Vite y TypeScript. El modo 2D ya es jugable;
el render 3D y los ajustes persistentes se incorporarán en hitos posteriores.

## Controles

- `←` / `→`: mover; `↓`: caída suave; `Espacio`: caída rápida.
- `Z` / `X` o `↑`: rotar; `C` o `Shift`: reserva; `P` o `Esc`: pausa.
- El movimiento horizontal usa DAS/ARR propio, independiente del auto-repeat del navegador.

## Desarrollo

Requiere Node.js 22.13+ y npm.

```sh
npm ci
npm run dev
npm test
npm run lint
npm run build
```

La lógica de juego en `src/core` no depende del DOM ni de Three.js. El récord del modo 2D se mantiene en memoria hasta completar la persistencia en el hito 3.
