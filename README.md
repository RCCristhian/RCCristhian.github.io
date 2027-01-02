# acyz.space

- `index.html`: la página (estilos, textos y lógica).
- `acceso.js`: el portero de acyz.space, de Finanzas y de la Finanzas de Misael, que ahí tiene su propio PIN, sesión y Face ID (Google cada 90 días; PIN o Face ID al abrir). Si se cambia, subir el número de `acceso.js?v=` en `index.html` y en `control-finanzas/src/services/acceso.ts`. Publicar siempre el portal antes que Finanzas.
- `novedades.js`: qué pasó en cada página y qué ya se vio. Si se cambia, subir `novedades.js?v=` en `index.html`.
- `sql/fundo-historial.sql`: historial de cambios de Fundo (quién agregó, editó o eliminó), de donde salen sus avisos. Se ejecuta una vez en el Supabase de Fundo.
- `colores.js`: el color de la página. Toda la paleta sale de un solo acento; el predeterminado es el rosa y se guardan hasta 5 más desde el menú «···» (la lista va en la cuenta, cada equipo recuerda cuál usa). Si se cambia, subir `colores.js?v=` en `index.html`.
- `manifest.json` e `icono-*.png`: para añadir la página a la pantalla de inicio y verla sin barras.
- `src/scene.js`: el círculo 3D y el logo. En acyz.space toma los tonos del color elegido (medidas en `look()`, dentro de `index.html`). La carga es el propio círculo (`sweep`): un punto lo recorre y levanta cada tajada. `/misael/` usa el aspecto de fábrica, con el logo en la carga. `scene.js` es su versión empaquetada, la que usa la página.

Si se cambia `src/scene.js`, volver a empaquetar y subir el número de `scene.js?v=` en `index.html` y en `misael/index.html`:

    npm i --no-save three@0.188.0 esbuild
    npx esbuild src/scene.js --bundle --minify --format=esm --outfile=scene.js
