// 5 escenas declarativas de CPT2 (perfil "manuscrito").
// Los pasajes son citas literales de contenido/repasos.json.
// Las regiones de recorte están medidas sobre cuadrículas QA reales (evidencias/.../qa/grid-*.png).

export const ESCENAS_CPT2 = {
  "cpt2-u1-introduccion-expositivo": {
    id: "cpt2-u1-introduccion-expositivo",
    paso: 2,
    pregunta: "¿Qué le promete el último enunciado al lector?",
    etiquetaPasaje: "Texto de ejemplo",
    activoInicial: 2,
    comparador: {
      width: 600,
      height: 400,
      inicio: 57,
      alt: "El pico del colibrí se acerca a una cantuta. El ala permite comparar la pérdida de detalle.",
      leyenda: "Ambos JPEG tienen pérdida. Mueve la línea sobre las plumas o elige una versión.",
      variantes: [
        { src: "/recursos/cpt2/pliegos/cpt2-u1-introduccion-expositivo-q92.jpg", titulo: "Más detalle", bytes: 102023 },
        { src: "/recursos/cpt2/pliegos/cpt2-u1-introduccion-expositivo-q5.jpg", titulo: "Más compresión", bytes: 7507 },
      ],
      recorteDetalle: {
        etiqueta: "Acercar plumas",
        rect: { x: 0.42, y: 0.08, w: 0.52, h: 0.56 },
      },
    },
    arte: { etiquetaVolver: "Ver colibrí completo" },
    fragmentos: [
      {
        texto: "La compresión con pérdida es una técnica de codificación que descarta información poco perceptible para los sentidos humanos con el fin de reducir el tamaño de archivos multimedia.",
        rol: "Marco",
        nota: "Define la técnica y explica para qué sirve antes de nombrar formatos.",
      },
      {
        texto: "Dentro de la ingeniería de medios digitales, este principio explica el funcionamiento de formatos cotidianos como JPEG, MP3 y WebP.",
        rol: "Enunciación",
        nota: "Acota el tema a tres formatos de uso cotidiano.",
      },
      {
        texto: "En las secciones siguientes se detalla primero la diferencia entre compresión con pérdida y sin pérdida, y luego el equilibrio entre tasa de bits y fidelidad perceptual.",
        rol: "Anticipo",
        nota: "Primero se compararán dos formas de compresión. Después se estudiará la relación entre tasa de bits y fidelidad.",
      },
    ],
  },

  "cpt2-u1-parrafos-desarrollo-1": {
    id: "cpt2-u1-parrafos-desarrollo-1",
    paso: 4,
    pregunta: "¿Qué debe recuperarse primero para reconstruir los archivos?",
    etiquetaPasaje: "Párrafo del servidor doméstico",
    activoInicial: 3,
    arte: null, // Pendiente por cuota image-generator (HTTP 429)
    fragmentos: [
      {
        texto: "La copia de seguridad incremental es una estrategia de respaldo que almacena únicamente los archivos modificados desde la última copia registrada.",
        rol: "Definición",
        nota: "Sitúa el término operativo antes de ordenar la secuencia.",
      },
      {
        texto: "Para ejecutarla de forma ordenada dentro de un servidor doméstico, primero se realiza un respaldo completo inicial que sirve como punto de referencia.",
        rol: "Primero",
        nota: "Establece la base completa sin la cual no pueden reconstruirse los cambios.",
      },
      {
        texto: "A continuación, al cierre de cada jornada laboral, la herramienta compara las marcas de tiempo y guarda solo los cambios nuevos.",
        rol: "A continuación",
        nota: "Agrega los paquetes incrementales sucesivos ordenados por fecha.",
      },
      {
        texto: "Finalmente, en caso de fallo del disco, el sistema restaura el respaldo base y aplica en orden cada paquete incremental hasta recuperar la versión más reciente.",
        rol: "Finalmente",
        nota: "Cierra el proceso uniendo el respaldo base y los paquetes en orden.",
      },
    ],
  },

  "cpt2-u1-parrafos-desarrollo-2": {
    id: "cpt2-u1-parrafos-desarrollo-2",
    paso: 4,
    pregunta: "¿Las dos oraciones comparan el mismo rasgo?",
    etiquetaPasaje: "Borrador de comparación-contraste",
    activoInicial: 1,
    arte: {
      src: "/recursos/cpt2/pliegos/cpt2-u1-parrafos-desarrollo-2.webp",
      width: 1200,
      height: 800,
      alt: "Las mismas hojas botánicas se organizan en una fila de compartimentos a la izquierda y en los bolsillos anidados de una ficha a la derecha.",
      leyenda: "Una misma referencia permite comparar dos modos de organización bajo el mismo criterio.",
      etiquetaVolver: "Ver grabado completo",
      recortes: [
        {
          id: "cajon",
          etiqueta: "Fila en compartimentos",
          descripcion: "Separación por columnas: estructura fija de tablas.",
          rect: { x: 0.04, y: 0.40, w: 0.48, h: 0.34 },
        },
        {
          id: "ficha",
          etiqueta: "Bolsillos anidados",
          descripcion: "Las mismas piezas reunidas dentro de un registro individual.",
          rect: { x: 0.48, y: 0.24, w: 0.44, h: 0.50 },
        },
      ],
    },
    fragmentos: [
      {
        texto: "Las bases de datos relacionales organizan la información en tablas con filas y columnas y utilizan SQL para realizar consultas.",
        rol: "Criterio A",
        nota: "Menciona organización (tablas) y lenguaje de consulta (SQL).",
        recorteId: "cajon",
      },
      {
        texto: "Por otro lado, las bases de datos documentales escalan horizontalmente con facilidad y se usan mucho en aplicaciones modernas con equipos grandes.",
        rol: "Criterio distinto",
        nota: "Cambia de eje hacia escalabilidad y tipo de uso: la comparación queda asimétrica.",
        recorteId: "ficha",
      },
    ],
  },

  "cpt2-u1-conclusion-sintesis": {
    id: "cpt2-u1-conclusion-sintesis",
    paso: 4,
    pregunta: "¿El cierre recupera las dos ideas que anunció el texto?",
    etiquetaPasaje: "Propuesta de conclusión",
    activoInicial: 1,
    arte: {
      src: "/recursos/cpt2/pliegos/cpt2-u1-conclusion-sintesis.webp",
      width: 1200,
      height: 800,
      alt: "Un pincel se aproxima al polvo acumulado en la rejilla del ventilador de un portátil.",
      leyenda: "El objeto del ejemplo une causa del sobrecalentamiento y mantenimiento preventivo.",
      etiquetaVolver: "Ver grabado completo",
      recortes: [
        {
          id: "polvo",
          etiqueta: "Encuentro polvo y pincel",
          descripcion: "Zona donde convergen la causa y la medida de mantenimiento.",
          rect: { x: 0.40, y: 0.52, w: 0.36, h: 0.34 },
        },
      ],
    },
    fragmentos: [
      {
        texto: "Finalmente, las laptops se calientan por el polvo y la pasta térmica vieja, y la limpieza periódica junto con superficies rígidas reduce la temperatura operativa.",
        rol: "Copia literal",
        nota: "Cubre ambos subtemas, pero copia palabras literales en vez de parafrasear.",
        recorteId: "polvo",
      },
      {
        texto: "Además, las bases refrigerantes con ventilador USB cuestan entre 15 y 40 dólares y son la mejor compra que cualquier estudiante debería hacer.",
        rol: "Dato ajeno",
        nota: "Introduce precios inéditos y una valoración que no fue desarrollada en el texto.",
      },
    ],
  },

  "cpt2-u1-ideas-estructura": {
    id: "cpt2-u1-ideas-estructura",
    paso: 4,
    pregunta: "¿Qué idea general reúne la luz y la humedad?",
    etiquetaPasaje: "Minitexto I–D–C",
    activoInicial: -1,
    arte: {
      src: "/recursos/cpt2/pliegos/cpt2-u1-ideas-estructura.webp",
      width: 1536,
      height: 1024,
      alt: "Libro antiguo con hojas amarillentas bajo la luz a la izquierda y bordes ondulados por humedad a la derecha.",
      leyenda: "Dos agentes físicos distintos convergen en una misma idea: el deterioro del papel.",
      etiquetaVolver: "Ver libro completo",
      recortes: [
        {
          id: "luz",
          etiqueta: "Luz",
          descripcion: "La radiación ultravioleta rompe las fibras de celulosa y amarillea las hojas.",
          rect: { x: 0, y: 0.04, w: 0.55, h: 0.55 },
        },
        {
          id: "humedad",
          etiqueta: "Humedad",
          descripcion: "La humedad excesiva ondula los bordes y favorece hongos en la encuadernación.",
          rect: { x: 0.46, y: 0.184, w: 0.54, h: 0.54 },
        },
      ],
    },
    fragmentos: [
      {
        texto: "En bibliotecas universitarias, la conservación de libros antiguos enfrenta riesgos derivados tanto de la luz como de la humedad. En este texto se explican los dos principales factores ambientales que aceleran su deterioro.",
        rol: "Introducción",
        nota: "Presenta el tema central y anticipa los dos factores.",
      },
      {
        texto: "La exposición prolongada a condiciones ambientales inadecuadas degrada el papel de manera irreversible. En primer lugar, la radiación ultravioleta rompe las fibras de celulosa y provoca el amarilleamiento de las páginas; por ejemplo, un volumen expuesto cerca de una ventana sin filtro pierde flexibilidad en pocos años.",
        rol: "Luz (UV)",
        nota: "Idea secundaria 1 con evidencia y ejemplo concreto.",
        recorteId: "luz",
      },
      {
        texto: "En segundo lugar, la humedad excesiva favorece la aparición de hongos y la deformación de las encuadernaciones.",
        rol: "Humedad",
        nota: "Idea secundaria 2 paralela a la anterior.",
        recorteId: "humedad",
      },
      {
        texto: "En síntesis, proteger el patrimonio impreso exige controlar la iluminación y la humedad ambiental, pues ambos agentes comprometen la integridad física del papel a lo largo del tiempo.",
        rol: "Conclusión",
        nota: "Integra ambos agentes bajo la idea global de preservación.",
      },
    ],
  },
};
