# Decisiones de implementación

- El tablero almacena 22 filas: las dos primeras son ocultas y las 20 restantes son visibles. Las coordenadas de fila crecen hacia abajo.
- Las rotaciones usan una matriz local de 4×4 por tetrominó; la O no cambia de orientación. Los wall kicks SRS se almacenan con el eje vertical positivo hacia arriba y se convierten al aplicarlos al tablero.
- La bolsa consume una función RNG inyectable que devuelve valores en `[0, 1)`. La partida se controla mediante la clase `Game`; su propiedad `state` entrega un snapshot de solo lectura y cada comando altera el estado mediante las reglas del core.
- El nivel es `floor(líneas / 10) + 1`; el combo empieza en `-1`, y la cadena back-to-back se mantiene con piezas sin despeje y se rompe con despejes de 1–3 líneas.
- La fórmula de gravedad Guideline usa un suelo de 1 ms/fila para evitar valores negativos o no representables en niveles extremos.
- T-spin y otros despejes especiales no se puntúan en esta versión; `scoreClear` es el punto de extensión de puntuación para añadirlos posteriormente.
- Se utiliza Vitest con configuración explícita de archivos de prueba, ESLint flat config y Prettier; no se añade infraestructura de cobertura todavía.
- Las dependencias de desarrollo del hito 1 son Vite (servidor/build), TypeScript (tipado), Vitest (pruebas), ESLint y Prettier (calidad/formato), más `@types/node` para tipar la configuración de Vite; no hay dependencias de ejecución.
- Se fijan Vitest 5 y ESLint 10 (con `@eslint/js` 10 y typescript-eslint 8) para usar versiones soportadas y sin advisories conocidos; por sus requisitos de ejecución, el proyecto requiere Node.js 22.13+.
- El render 2D usa un canvas de alta densidad y un bucle fijo de 60 pasos/s con delta máximo de 250 ms para recuperarse de pestañas inactivas. DAS/ARR iniciales son 150/40 ms. El récord permanece en memoria hasta el hito de persistencia.
