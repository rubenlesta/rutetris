# Rutetris

Tetris para navegador, construido con Vite, TypeScript, Canvas 2D y Three.js.
La lógica de juego es compartida por los dos renderers.

## Funciones

- Efectos de limpieza de 1–4 líneas, con límites de rendimiento y soporte para
  `prefers-reduced-motion`.
- Ajustes en caliente: paletas minimalista, retro y neón; colores personalizados;
  idioma español/inglés; intensidad de efectos; sonido sintetizado; DAS/ARR y
  reconfiguración de teclas.
- Ajustes y récord persistentes en `localStorage`, con validación y fallback en
  memoria si el almacenamiento no está disponible.
- Render 2D/3D intercambiable durante la partida. El modo 3D integra el tablero,
  hold y cola en una escena WebGL con cámaras frontal, cenital e inclinada.
- El panel de ajustes puede abrirse desde el menú o durante la partida; abrirlo
  pausa el juego. El modo 3D se carga de forma diferida y vuelve a 2D si WebGL
  no está disponible o pierde el contexto.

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

## Despliegue en GitHub Pages

El workflow de GitHub Actions calcula `VITE_BASE` a partir del nombre del repo.
En [vite.config.ts](./vite.config.ts), `REPO_NAME = "tetris"` es solo el
marcador de posición utilizado en builds locales; cámbialo por el nombre real
si compilas fuera del workflow. Para un repo `<usuario>.github.io`, la base es
`/`; para un repo de proyecto es `/<repo>/`.

Pasos manuales para publicar por primera vez:

1. Crea en GitHub el repo con el nombre elegido.
2. Si corresponde a builds locales, cambia `REPO_NAME` en `vite.config.ts`.
3. Configura el remoto y haz el primer push:

   ```sh
   git remote add origin https://github.com/<usuario>/<repo>.git
   git push -u origin main
   ```

4. En **Settings → Pages**, elige **GitHub Actions** como Source.
5. Comprueba que el workflow termina correctamente en **Actions**. La URL será
   `https://<usuario>.github.io/<repo>/`; para `<usuario>.github.io`, será
   `https://<usuario>.github.io/`.

### Solución de problemas

- **Pantalla en blanco:** comprueba que la base usada en el build coincide con
  el repo y termina en `/`; el workflow la determina automáticamente.
- **404 al activar 3D:** revisa que el build se hizo con `VITE_BASE` y que la
  URL del chunk bajo `/<repo>/assets/` responde correctamente.
- **Pages no está activo:** selecciona **GitHub Actions** en
  **Settings → Pages → Source**.
- **El workflow no se dispara:** confirma que el push va a `main`, que el
  workflow está en `.github/workflows/deploy.yml` y que Actions está habilitado;
  también puedes iniciarlo con **workflow_dispatch**.
