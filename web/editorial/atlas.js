import { laboratorios } from "./laboratorios/enlaces.js";
import { ancla } from "./banco-atlas.js";
import { texto, notaMargen, iconoEditorial } from "./comun.js";

// Cada pareja conserva también una distinción verbal al imprimir sin color.
const laminas = {
  "ms-s4-agujeros-av": {
    archivo: "agujero",
    alt: "La curva tiene un punto abierto en (−4, −5,8) y dos ramas que divergen a cada lado de x = 1.",
    claves: ["Agujero en $x=-4$", "Asíntota en $x=1$"],
    pregunta: "¿Qué queda tras cancelar?",
    regla:
      "La expresión simplificada da la altura del agujero. Si queda un cero en el denominador reducido, hay un polo.",
  },
  "alga-plano": {
    archivo: "plano",
    alt: "Desde A salen dos vectores del plano u y v. La normal n es perpendicular a ambos.",
    claves: ["Plano $n\\cdot(X-A)=0$", "Normal $n=u\\times v$"],
    pregunta: "¿Qué pasa si los puntos están alineados?",
    regla:
      "El producto vectorial se anula. Hace falta una segunda dirección independiente para fijar el plano.",
  },
  "mn-u1-funcional-vs-procesos": {
    archivo: "proceso",
    alt: "Ventas registra el pedido, Almacén lo despacha y Finanzas cobra. El proceso incluye las dos esperas entre áreas.",
    claves: ["Área responsable", "Recorrido del pedido"],
    pregunta: "¿Dónde se pierde tiempo si cada área cumple?",
    regla: "Cronometra también los traspasos. Una solicitud puede esperar horas entre dos tareas de minutos.",
  },
};

function ampliar(imagen) {
  const boton = texto("button", "Ampliar figura", "atlas-ampliar");
  boton.type = "button";
  boton.setAttribute("aria-haspopup", "dialog");
  boton.onclick = () => {
    const visor = document.createElement("dialog");
    visor.className = "visor-atlas";
    visor.setAttribute("aria-label", "Figura ampliada");
    const cerrar = texto("button", "Cerrar figura");
    cerrar.autofocus = true;
    cerrar.onclick = () => visor.close();
    const detalle = document.createElement("div");
    detalle.tabIndex = 0;
    detalle.setAttribute("role", "region");
    detalle.setAttribute("aria-label", "Detalle desplazable");
    detalle.append(imagen.cloneNode(true));
    const zoom = texto("button", "Acercar");
    zoom.onclick = () => {
      const cerca = detalle.classList.toggle("acercada");
      zoom.textContent = cerca ? "Ajustar" : "Acercar";
      if (cerca) detalle.focus({ preventScroll: true });
    };
    visor.append(cerrar, zoom, detalle);
    document.body.append(visor);
    visor.onclose = () => {
      visor.remove();
      boton.focus({ preventScroll: true });
    };
    visor.showModal();
  };
  return boton;
}

function ilustracion(ficha) {
  const dibujo = ficha.dibujo || document.createElement("img");
  if (ficha.archivo) {
    dibujo.src = `/recursos/atlas/${ficha.archivo}.svg`;
    dibujo.alt = ficha.alt;
  }
  const fig = document.createElement("figure");
  fig.className = "atlas-figura";
  const pie = document.createElement("figcaption");
  for (const clave of ficha.claves) pie.append(texto("span", clave));
  fig.append(dibujo, pie, ampliar(dibujo));
  return fig;
}

// El texto identifica la obra sin abrir servicios externos.
const contexto = {
  "ms-s5-exponenciales": ["La ley de enfriamiento de Newton", "La temperatura ambiente fija la referencia. Si se duplica el exceso inicial, también se duplica el exceso previsto en cada instante del mismo modelo."],
  "ms-s6-circulo": ["De la noria a la onda", "A velocidad angular constante, dos cabinas opuestas están a igual distancia vertical del centro, con signos contrarios."],
  "ms-s7-inversas-trig": ["Medir una inclinación", "Una altura sola no distingue ascenso de descenso. Para elegir el cuadrante comprueba también el signo de la abscisa."],
  "ms-s9-matrices": ["Gauss y la eliminación", "La eliminación escalonada permite leer las incógnitas hacia atrás. El método de Gauss-Jordan también anula las entradas por encima de cada pivote."],
  "ms-s10-inversa": ["Calibración de sensores", "Una fila repetida puede detectar inconsistencias entre lecturas, aunque no permita reconstruir dos caudales independientes."],
  "ms-s11-sistemas": ["Cramer y los determinantes", "Al sustituir una columna se aísla una incógnita. Si el determinante original es cero, vuelve a comparar los rangos."],
  "ms-s13-limites": ["Perspectiva y distancia", "En un modelo de cámara ideal, duplicar la distancia reduce a la mitad el tamaño aparente. Los rieles convergen en la imagen y siguen paralelos en la vía."],
  "ms-s14-racionalizacion": ["Una lectura de precisión", "Al restar dos raíces cercanas, el redondeo puede borrar su diferencia. La conjugada permite simplificar antes de usar decimales."],
  "alga-rectas": ["Cruces a desnivel", "Una fotografía aérea puede mostrar un cruce aunque las vías estén a distinta altura. La distancia sobre la normal común resuelve la ambigüedad."],
  "ms-s1-correspondencia": [
    "Euler y las funciones",
    "En su Introducción al análisis de los infinitos (1748), Leonhard Euler estudió funciones mediante expresiones analíticas. Aquí la prueba de unicidad también funciona con tablas y gráficas.",
  ],
  "ms-s2-transformaciones": [
    "Descartes y el desplazamiento de ejes",
    "Al trasladar coordenadas en el plano cartesiano ($x - h$ y $y - k$), la forma de la curva se conserva y cambia su referencia. Reconocer ese desplazamiento evita rehacer toda la tabla de valores.",
  ],
  "ms-s3-polinomiales": [
    "Viète y las raíces polinomiales",
    "François Viète formalizó el enlace entre coeficientes y raíces en el siglo XVI. Factorizar el polinomio deja a la vista los cruces, la multiplicidad y el comportamiento en los extremos.",
  ],
  "ms-s4-agujeros-av": [
    "Discontinuidades en el análisis clásico",
    "A partir del rigor de Cauchy y Weierstrass sobre los límites, un factor cancelable se distingue de un polo porque el límite finito sí existe aunque el punto original no pertenezca al dominio.",
  ],
  "alga-s1-posicion": [
    "Descartes y el plano",
    "En La Géométrie (1637), René Descartes relacionó problemas geométricos con ecuaciones. Restar dos pares de coordenadas pone esa relación a trabajar.",
  ],
  "alga-s2-proyeccion": [
    "Grassmann, Gibbs y los vectores",
    "Hermann Grassmann y Josiah Willard Gibbs consolidaron el producto escalar y la proyección ortogonal en el siglo XIX para separar una magnitud en dirección paralela y perpendicular.",
  ],
  "alga-s3-espacio-r3": [
    "Coordenadas en el espacio",
    "Añadir la cota z convierte dos coordenadas en una terna (x, y, z) orientada por la mano derecha. La norma encadena dos aplicaciones del teorema de Pitágoras.",
  ],
  "alga-s4-cosenos-directores": [
    "Ángulos directores y versor",
    "En el espacio, girar alrededor de un eje deja invariante un solo ángulo. Hacen falta los tres cosenos directores ligados por la suma de cuadrados igual a 1.",
  ],
  "alga-s4-vectorial-mixto": [
    "De Gibbs al volumen orientado",
    "El producto cruz define una normal única en ℝ³; el determinante 3 × 3 del producto mixto mide el volumen del paralelepípedo y detecta coplanaridad.",
  ],
  "gia-u1-contenidos-multimedia": [
    "Carga cognitiva y doble canal",
    "Alinear texto breve, diagrama y narración evita saturar un mismo canal. Retirar adornos sin función mejora la comprensión sin añadir tiempo de estudio.",
  ],
  "gia-u1-curacion-reelaboracion": [
    "Del archivo al recurso curado",
    "La curación académica añade estructura y criterio propio sobre fuentes verificadas. Cada afirmación conserva el vínculo hacia su documento original.",
  ],
  "alga-plano": [
    "De la figura a la ecuación",
    "La Géométrie de René Descartes (1637) relaciona construcciones y álgebra. En este ejemplo, el producto escalar traduce la perpendicularidad a una ecuación.",
  ],
  "alga-elipse": [
    "Apolonio y las secciones cónicas",
    "Apolonio de Perga clasificó elipse, parábola e hipérbola como cortes de un cono doble en el siglo III a. C. En coordenadas generales, el discriminante $\\Delta = B^2 - 4AC$ recoge esa misma clasificación.",
  ],
  "alga-polares": [
    "Jacob Bernoulli y las curvas polares",
    "A finales del siglo XVII, Jacob Bernoulli empleó el radio y el ángulo para describir espirales y pétalos simétricos cuyas ecuaciones cartesianas resultaban engorrosas.",
  ],
  "cpt2-u1-introduccion-expositivo": [
    "Cassany y el lector",
    "Daniel Cassany dedica parte de La cocina de la escritura a organizar las ideas. Prueba a leer solo tu anticipo y reconstruir con él el orden de los párrafos.",
  ],
  "cpt2-u1-parrafos-desarrollo-2": [
    "Cohesión y progresión temática",
    "En la redacción expositiva, cada párrafo de desarrollo enlaza la idea temática con datos o ejemplos verificables antes de avanzar al siguiente subtema.",
  ],
  "mn-u1-funcional-vs-procesos": [
    "De los silos al enfoque extremo a extremo",
    "La gestión por procesos documentada por Dumas y colaboradores propone observar el recorrido completo de la solicitud para detectar esperas entre áreas que no aparecen en los indicadores por departamento.",
  ],
  "mn-u1-ciclo-bpm": [
    "El ciclo de Dumas y colaboradores",
    "En Fundamentals of Business Process Management, Dumas, La Rosa, Mendling y Reijers enlazan el rediseño con la ejecución y el seguimiento. La medición posterior permite decidir si conviene volver a intervenir.",
  ],
  "mn-u2-introduccion-modelamiento": [
    "Notación BPMN 2.0",
    "El estándar abierto BPMN 2.0 de la OMG separa carriles de responsabilidad, secuencia de actividades y compuertas de decisión para que negocio y sistemas lean el mismo diagrama.",
  ],
};

// Las ilustraciones con rótulos largos usan el ancho de la página, no el del margen.
const complementos = {
  "ms-s1-dominio": {
    0: ["ms-dominio-maquina-filtros", "Las tres restricciones dejan de 2 a 7, excepto 5."],
    2: ["ms-dominio-errores-comparacion", "La raíz debe existir y el denominador completo debe ser distinto de cero."],
  },
  "ms-s2-algebra-composicion": { 0: ["ms-composicion-cadena", "Primero se evalúa la función interna. Su resultado debe ser una entrada válida para la externa."] },
  "alga-s2-proyeccion": {
    0: ["alga-proyeccion-riel-fisico", "La componente paralela impulsa la caja y la normal carga el riel."],
    3: ["alga-proyeccion-asimetria-errores", "Al intercambiar el vector y la guía, las proyecciones son (3, 1) y (1, 2)."],
  },
  "alga-elipse": { 0: ["alga-conicas-cortes-cono", "La inclinación del plano distingue circunferencia, elipse, parábola e hipérbola."] },
};
export function ilustrarPaso(topic, i, section) {
  const recurso = complementos[topic.id]?.[i];
  if (!recurso) return;
  const [archivo, alt] = recurso;
  const marco = document.createElement("div");
  marco.className = "pista-ancha complemento";
  marco.append(ilustracion({ archivo, alt, claves: [alt] }));
  section.append(marco);
}

const aplicaciones = {
  "ms-s6-circulo": ["ms/noria", "Cabinas sobre una rueda junto al Támesis.", "Señala las dos cabinas que tendrían la misma altura a ambos lados del eje vertical.", "Acabashi · CC BY-SA 4.0"],
  "ms-s13-limites": ["ms/anden", "Vías junto al andén de Gedersdorf.", "La separación aparente entre los rieles se acerca a cero al mirar hacia el horizonte.", "GT1976 · CC BY-SA 4.0"],
  "alga-s2-proyeccion": ["ms/anden", "Vía recta en la estación de Gedersdorf.", "Imagina un desplazamiento oblicuo desde el andén. Su proyección sobre el riel mide el avance en esa dirección.", "GT1976 · CC BY-SA 4.0"],
  "ms-s4-agujeros-av": ["ms/anden", "Los dos rieles convergen en perspectiva.", "El tamaño aparente se aproxima a cero como el inverso de la distancia. La vía no se cierra en ningún punto finito.", "GT1976 · CC BY-SA 4.0"],
  "mn-u1-funcional-vs-procesos": ["mn/montaje", "Línea de montaje de un Airbus A380.", "Sigue el traslado entre estaciones. ¿Qué tiempo de espera queda fuera del registro de cada puesto?", "Electroimpact · CC BY-SA 4.0"],
  "mn-u2-introduccion-modelamiento": ["mn/correo", "Una carta se asigna a una saca postal.", "¿Qué condición de salida corresponde a una dirección ilegible?", "USMC Archives · CC BY 2.0"],
  "alga-rectas": ["alga/alga-u2-paso-desnivel-haer", "Vista aérea de un paso a desnivel.", "Una intersección en la fotografía puede corresponder a rectas alabeadas.", "Jack Boucher · HAER · Dominio público"],
  "gia-u1-curacion-reelaboracion": ["gia/archivo", "Fichero de tarjetas de catalogación histórica.", "¿Qué datos mínimos exige una ficha para rastrear la obra original y reutilizarla sin error?", "Michael Holley / Swtpc6800 · Dominio público"],
  "gia-u1-creditos": ["gia/archivo", "Fichero histórico de derechos de autor.", "Antes de publicar una imagen ajena, verifica ficha original, autoría y condiciones de licencia.", "Michael Holley / Swtpc6800 · Dominio público"],
};

const preguntas = {
  "alga-s2-proyeccion": ["¿Qué cambia si se invierte la guía?", "La componente escalar cambia de signo. La proyección vectorial permanece igual."],
  "alga-vectores": ["¿Cómo compruebas un producto cruz?", "Su producto escalar con cada factor debe ser cero. Verifica además la orientación con la regla de la mano derecha."],
  "alga-rectas": ["¿Basta con que el producto mixto sea cero?", "Comprueba primero que los directores no sean paralelos. Solo entonces el producto mixto nulo garantiza un cruce único."],
  "alga-plano": ["¿Qué cambia si duplicas la ecuación del plano?", "La distancia se conserva porque tanto el valor absoluto del numerador como la norma se duplican."],
  "alga-elipse": ["¿Qué longitud desempeña el papel de hipotenusa?", "En la elipse es el semieje mayor. En la hipérbola es la distancia del centro al foco."],
  "alga-polares": ["¿Qué se puede perder al dividir por el radio?", "El polo. Comprueba por separado si las dos curvas llegan a él, incluso con ángulos distintos."],
};

const trazosMargen = {
  evocacion: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4.5 2.6C12 12.4 12 13 12 14.5M12 17v1.5",
  aplicacion: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6",
  contexto: "M5 2.5h9l5 5v14H5ZM14 2.5v5h5M8 12h8M8 16h6",
};

function detalleMargen(tipo, titulo, contenido) {
  const detalle = document.createElement("details");
  detalle.dataset.tipo = tipo;
  const resumen = document.createElement("summary");
  resumen.append(iconoEditorial("atlas-icono", trazosMargen[tipo]), texto("span", titulo));
  detalle.append(resumen, contenido);
  return detalle;
}

export function margen(topic, step, indice, labs) {
  const ficha = indice === 0 && (laminas[topic.id] || ancla(topic));
  if (!ficha) return step.marginNote ? notaMargen(step.marginNote) : document.createDocumentFragment();
  const carril = document.createElement("aside");
  carril.className = "atlas-margen";
  carril.setAttribute("aria-label", "Repaso para el examen");
  const prueba = detalleMargen("evocacion", ficha.pregunta, texto("div", ficha.regla));
  carril.append(ilustracion(ficha), prueba);
  const evocacion = preguntas[topic.id];
  if (evocacion) {
    const segunda = detalleMargen("evocacion", evocacion[0], texto("div", evocacion[1]));
    carril.append(segunda);
  }
  const caso = aplicaciones[topic.id];
  if (caso) {
    const [archivo, alt, pie, autor] = caso;
    const dibujo = document.createElement("img");
    dibujo.loading = "lazy";
    dibujo.alt = alt;
    dibujo.src = "/recursos/" + archivo + ".webp";
    const extra = detalleMargen("aplicacion", "Ver aplicación real", ilustracion({ dibujo, claves: [pie, autor] }));
    carril.append(extra);
  }
  const nota = contexto[topic.id];
  if (nota) {
    const fichaAutor = detalleMargen("contexto", nota[0], texto("div", nota[1]));
    carril.append(fichaAutor);
  }
  if (step.marginNote) carril.append(notaMargen(step.marginNote));
  carril.append(laboratorios(topic.id, labs));
  return carril;
}
