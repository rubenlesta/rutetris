# Rutetris

Tetris para navegador, construido con Vite, TypeScript y Canvas 2D. La partida
es jugable y el render 3D se incorporará en el hito 4.

## Funciones

- Efectos de limpieza de 1–4 líneas, con límites de rendimiento y soporte para
  `prefers-reduced-motion`.
- Ajustes en caliente: paletas minimalista, retro y neón; colores personalizados;
  idioma español/inglés; intensidad de efectos; sonido sintetizado; DAS/ARR y
  reconfiguración de teclas.
- Ajustes y récord persistentes en `localStorage`, con validación y fallback en
  memoria si el almacenamiento no está disponible.
- El panel de ajustes puede abrirse desde el menú o durante la partida; abrirlo
  pausa el juego. La opción 3D aparece deshabilitada hasta el hito 4.

## Controles predeterminados

- `←` / `→`: mover; `↓`: caída suave; `Espacio`: caída rápida.
- `Z` / `X` o `↑`: rotar; `C` o `Shift`: reserva; `P` o `Esc`: pausa.
- El movimiento horizontal usa DAS/ARR propio, independiente del auto-repeat del
  navegador. Las teclas se pueden cambiar en Ajustes.

## Desarrollo y validación

Requiere Node.js 22.13+ y npm.

```sh
npm ci
npm run dev
npm test
npm run lint
npm run build
```

La lógica en `src/core` no depende del DOM ni de Three.js. Los ajustes se guardan
en `rutetris:settings:v1` y el récord, por separado, en
`rutetris:high-score:v1`.
