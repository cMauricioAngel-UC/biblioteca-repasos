[KaTeX 0.19.1](https://github.com/KaTeX/KaTeX/tree/v0.19.1), paquete npm `katex@0.19.1`, con [licencia MIT](LICENSE). Se copiaron `dist/katex.min.js`, las 20 fuentes WOFF2 y `dist/katex.min.css`. Del CSS se retiraron las alternativas WOFF y TTF. Los archivos se sirven desde la biblioteca local.

La prosa usa [Source Serif 4](https://github.com/adobe-fonts/source-serif), de `@fontsource-variable/source-serif-4@5.3.2` (latin, wght, normal e itálica real, 200–900). La interfaz usa [IBM Plex Sans](https://github.com/IBM/plex), de `@fontsource-variable/ibm-plex-sans@5.3.1` (latin, wght, normal). Ambas licencias OFL están junto a las fuentes en [tipografías](../../tipografias/).

Para las cifras se conserva IBM Plex Mono Regular. El archivo WOFF2 se obtuvo con `woff2_compress web/tipografias/IBMPlexMono-Regular.ttf` a partir del TTF incluido en el proyecto, sin recortar su repertorio. Se mantiene la [licencia OFL de IBM Plex Mono](../../tipografias/OFL-IBM-Plex-Mono.txt).
