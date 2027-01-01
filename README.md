# acyz.space

- `index.html`: la página (estilos, textos y lógica).
- `acceso.js`: el portero de acyz.space, de Finanzas y de la Finanzas de Misael, que ahí tiene su propio PIN, sesión y Face ID (Google cada 90 días; PIN o Face ID al abrir). Si se cambia, subir el número de `acceso.js?v=` en `index.html` y en `control-finanzas/src/services/acceso.ts`. Publicar siempre el portal antes que Finanzas.
- `humano.js`: la portada y la entrada de acyz.space (busto de luz, montañas y una sección en cada cima). No se empaqueta: se edita directo y se sube el número de `humano.js?v=` en `index.html`.
- `src/scene.js`: el aro 3D y el logo de antes; lo usan la portada «aro» (botón «Ver aro», queda guardado en cada equipo) y la entrada de `/misael/`. `scene.js` es su versión empaquetada, la que usa la página.

Si se cambia `src/scene.js`, volver a empaquetar y subir el número de `scene.js?v=` en `index.html` y en `misael/index.html`:

    npm i --no-save three@0.188.0 esbuild
    npx esbuild src/scene.js --bundle --minify --format=esm --outfile=scene.js
