# acyz.space

- `index.html`: la página (estilos, textos y lógica).
- `humano.js`: la portada y la entrada de acyz.space (busto de luz, montañas y una sección en cada cima). No se empaqueta: se edita directo y se sube el número de `humano.js?v=` en `index.html`.
- `src/scene.js`: el aro 3D y el logo de antes; ahora solo lo usa la entrada de `/misael/`. `scene.js` es su versión empaquetada, la que usa la página.

Si se cambia `src/scene.js`, volver a empaquetar y subir el número de `scene.js?v=` en `misael/index.html`:

    npm i --no-save three@0.188.0 esbuild
    npx esbuild src/scene.js --bundle --minify --format=esm --outfile=scene.js
