# acyz.space

- `index.html`: la página (estilos, textos y lógica).
- `src/scene.js`: el aro 3D y el logo. `scene.js` es su versión empaquetada, la que usa la página.

Si se cambia `src/scene.js`, volver a empaquetar y subir el número de `scene.js?v=` en `index.html`:

    npm i --no-save three@0.188.0 esbuild
    npx esbuild src/scene.js --bundle --minify --format=esm --outfile=scene.js
