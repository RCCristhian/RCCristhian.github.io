# acyz.space

- `index.html`: la página (estilos, textos y lógica).
- `acceso.js`: el portero de acyz.space, de Finanzas y de la Finanzas de Misael, que ahí tiene su propio PIN, sesión y Face ID (Google cada 90 días; PIN o Face ID al abrir). Si se cambia, subir el número de `acceso.js?v=` en `index.html` y en `control-finanzas/src/services/acceso.ts`. Publicar siempre el portal antes que Finanzas.
- `novedades.js`: qué pasó en cada página y qué ya se vio. Si se cambia, subir `novedades.js?v=` en `index.html`.
- `src/scene.js`: el círculo 3D y el logo. En acyz.space tiene dos temas, «Color» y «Rosa» (menú «···», cada equipo recuerda el suyo; medidas en `TEMAS` y colores en `[data-tema=rosa]`, dentro de `index.html`). `/misael/` usa el aspecto de fábrica. `scene.js` es su versión empaquetada, la que usa la página.

Si se cambia `src/scene.js`, volver a empaquetar y subir el número de `scene.js?v=` en `index.html` y en `misael/index.html`:

    npm i --no-save three@0.188.0 esbuild
    npx esbuild src/scene.js --bundle --minify --format=esm --outfile=scene.js
