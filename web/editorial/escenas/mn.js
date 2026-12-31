// 6 escenas declarativas de Modelado de Negocios (perfil "procesos").
// Regiones de recorte medidas sobre las hojas QA reales (evidencias/.../qa/grid-mn-*.png).

export const ESCENAS_MN = {
  "mn-u1-funcional-vs-procesos": {
    id: "mn-u1-funcional-vs-procesos",
    paso: 3,
    pregunta: "¿En qué traspaso regresa la solicitud a obra?",
    resaltarTiempos: ["ocho días", "menos de cuatro horas"],
    anclaCaso: {
      textoBuscar: "BuildIT",
      idDestino: "caso-buildit",
      etiquetaEnlace: "Seguir el caso BuildIT",
    },
    vistas: [
      {
        id: "silos-flujo",
        nombre: "Silos vs. flujo (distribuidora)",
        etapaInicial: 1,
        arte: {
          src: "/recursos/mn/pliegos/mn-u1-silos-traspasos.jpg",
          width: 760,
          height: 323,
          alt: "Tres oficinas ordenadas por dentro con carpetas acumuladas en las brechas entre Ventas, Almacén y Finanzas.",
          leyenda: "Caso de la distribuidora: cada área luce ordenada, pero la espera se acumula entre ellas.",
          etiquetaVolver: "Ver las tres oficinas",
          recortes: [
            {
              id: "traspaso-1",
              etiqueta: "Acercar primer traspaso",
              descripcion: "Entre Ventas y Almacén se acumulan carpetas y reenvíos sin dueño único.",
              rect: { x: 0.24, y: 0.22, w: 0.24, h: 0.56 },
            },
            {
              id: "traspaso-2",
              etiqueta: "Acercar segundo traspaso",
              descripcion: "Entre Almacén y Finanzas se repiten firmas y cotejos manuales.",
              rect: { x: 0.52, y: 0.22, w: 0.24, h: 0.56 },
            },
          ],
        },
        subModos: [
          {
            id: "silos",
            nombre: "Silos funcionales",
            etapaInicial: 1,
            franja: { izq: "Menos de 4 horas de trabajo real", der: "8 días de espera total (silos)", alerta: true },
            etapas: [
              { area: "Ventas", accion: "Registra el pedido", metrica: "10 min · pedidos cerrados", detalle: "Cumple su meta local, pero deja el expediente en bandeja sin dueño del reloj global." },
              { area: "Traspaso 1", accion: "Espera y correo", tipo: "traspaso", etiqueta: "Traspaso ↺", metrica: "Sin dueño asignado", recorteId: "traspaso-1", detalle: "Aquí se oculta la cola invisible entre Ventas y Almacén." },
              { area: "Almacén", accion: "Prepara y despacha", metrica: "Exactitud de stock", detalle: "Si falta una aclaración, retiene el pedido hasta que alguien responda." },
              { area: "Traspaso 2", accion: "Firmas y cotejo", tipo: "traspaso", etiqueta: "Traspaso ↺", metrica: "Sin dueño asignado", recorteId: "traspaso-2", detalle: "Guías y conformidad viajan por correo o papel hacia Finanzas." },
              { area: "Finanzas", accion: "Verifica crédito y cobra", metrica: "Facturas revisadas/día", detalle: "Evalúa su carga diaria mientras el cliente ya acumuló ocho días." },
            ],
          },
          {
            id: "procesos",
            nombre: "Por procesos",
            etapaInicial: 1,
            franja: { izq: "Menos de 4 horas de trabajo real", der: "1 dueño · reloj extremo a extremo", alerta: false },
            etapas: [
              { area: "Ventas", accion: "Registra el pedido", metrica: "Calidad de entrada", detalle: "Inicia el caso Order-to-Cash con datos obligatorios y reloj único." },
              { area: "Traspaso 1", accion: "Regla E/S", tipo: "traspaso", etiqueta: "Regla E/S", metrica: "Tiempo en frontera", recorteId: "traspaso-1", detalle: "Almacén recibe la orden estructurada al instante, sin retranscripción." },
              { area: "Almacén", accion: "Prepara y despacha", metrica: "Entrega a tiempo", detalle: "Comparte estado en el mismo registro del caso." },
              { area: "Traspaso 2", accion: "Parte digital", tipo: "traspaso", etiqueta: "Regla E/S", metrica: "Tasa sin retrabajo", recorteId: "traspaso-2", detalle: "Notificación automática de despacho para evitar esperas de cierre." },
              { area: "Finanzas", accion: "Verifica crédito y cobra", metrica: "Ciclo total por caso", detalle: "Cierra el ciclo y alimenta el seguimiento global." },
            ],
          },
        ],
      },
      {
        id: "buildit",
        nombre: "Caso BuildIT (excavadora)",
        etapaInicial: 2,
        arte: {
          src: "/recursos/mn/pliegos/mn-u1-funcional-vs-procesos.webp",
          width: 1344,
          height: 756,
          alt: "Una excavadora a la izquierda, una carpeta granate abierta con un hueco sin ficha en la mesa central siendo devuelta por una mano, y dos papeles en la mesa de contabilidad a la derecha.",
          leyenda: "Caso BuildIT (Procure-to-Pay): solicitud de alquiler de una excavadora.",
          etiquetaVolver: "Ver escena BuildIT completa",
          recortes: [
            {
              id: "buildit-carpeta",
              etiqueta: "Acercar pinza vacía",
              descripcion: "Ingeniería detecta que faltan especificaciones técnicas y devuelve la carpeta a Obra.",
              rect: { x: 0.40, y: 0.30, w: 0.36, h: 0.38 },
            },
            {
              id: "buildit-obra",
              etiqueta: "Acercar excavadora",
              descripcion: "La obra queda detenida esperando el alquiler aprobado.",
              rect: { x: 0.06, y: 0.14, w: 0.32, h: 0.50 },
            },
          ],
        },
        subModos: [
          {
            id: "faltan",
            nombre: "As-Is · Faltan datos",
            etapaInicial: 2,
            retorno: { tipo: "alerta", texto: "Devuelve a Obra · Faltan especificaciones técnicas" },
            etapas: [
              { area: "Obra", accion: "Solicita la excavadora", estado: "activo", recorteId: "buildit-obra", detalle: "Envía solicitud sin formulario estándar, omitiendo especificaciones." },
              { area: "Compras", accion: "Busca en el catálogo", estado: "activo", detalle: "Consulta proveedores y deriva a revisión técnica." },
              { area: "Ingeniería", accion: "Revisa los datos", estado: "retorno", recorteId: "buildit-carpeta", detalle: "Detecta la ficha faltante y devuelve la solicitud a Obra; la revisión se repetirá." },
              { area: "Compras", accion: "Orden en espera", estado: "espera", detalle: "No puede emitir la orden hasta recibir nuevamente la solicitud completa." },
              { area: "Contabilidad", accion: "Pendiente", estado: "espera", detalle: "Aún no existe recepción ni factura que cotejar." },
            ],
          },
          {
            id: "completos",
            nombre: "As-Is · Datos completos",
            etapaInicial: 3,
            retorno: { tipo: "neutro", texto: "Sin retrabajo documental · Compras emite la orden" },
            etapas: [
              { area: "Obra", accion: "Solicita la excavadora", estado: "tobe", detalle: "Envía especificaciones completas desde el inicio." },
              { area: "Compras", accion: "Busca en el catálogo", estado: "tobe", detalle: "Selecciona proveedor disponible." },
              { area: "Ingeniería", accion: "Aprueba técnica", estado: "tobe", detalle: "Valida capacidad de la excavadora." },
              { area: "Compras", accion: "Emite la orden", estado: "tobe", detalle: "Genera la orden de compra al proveedor." },
              { area: "Contabilidad", accion: "Concilia factura", estado: "activo", detalle: "Coteja la factura contra el parte de recepción." },
            ],
          },
          {
            id: "tobe",
            nombre: "To-Be · Rediseño BPM",
            etapaInicial: 0,
            retorno: { tipo: "tobe", texto: "Catálogo preaprobado · un solo reloj hasta la entrega en obra" },
            etapas: [
              { area: "Obra", accion: "Catálogo estándar", estado: "tobe", detalle: "Formulario guiado con campos obligatorios." },
              { area: "Compras", accion: "Umbral automático", estado: "tobe", detalle: "Aprobación directa en alquileres estándar." },
              { area: "Ingeniería", accion: "Solo excepciones", estado: "activo", detalle: "Interviene únicamente fuera de catálogo." },
              { area: "Compras", accion: "Orden inmediata", estado: "tobe", detalle: "Dispara envío con seguimiento único." },
              { area: "Contabilidad", accion: "Cotejo digital", estado: "tobe", detalle: "Cierra el ciclo y mide horas totales." },
            ],
          },
        ],
      },
    ],
  },

  "mn-u1-ciclo-bpm": {
    id: "mn-u1-ciclo-bpm",
    paso: 4,
    pregunta: "¿Qué obliga a reprogramar la inspección?",
    arte: null, // Pendiente por cuota image-generator (HTTP 429)
    vistas: [
      {
        id: "municipalidad",
        nombre: "Trámite municipal (4 oficinas)",
        etapaInicial: 2,
        franja: { izq: "Norma exigida: máximo 7 días hábiles", der: "Observado: 18 días hábiles", alerta: true },
        etapas: [
          { area: "Mesa de Partes", accion: "Recibe expediente", metrica: "Hoja de cálculo 1", detalle: "Ingresa la solicitud sin validar legibilidad del croquis." },
          { area: "Rentas", accion: "Valida pagos", metrica: "Hoja de cálculo 2", detalle: "Trabaja en planilla independiente sin estado compartido." },
          { area: "Defensa Civil", accion: "Reprograma inspección", estado: "retorno", metrica: "Falta croquis legible", detalle: "El inspector reprograma la visita cuando el croquis llega incompleto o ilegible." },
          { area: "Gerencia Económica", accion: "Emite licencia", metrica: "18 días totales", detalle: "Firma recién después de las reprogramaciones acumuladas." },
        ],
      },
      {
        id: "fases-bpm",
        nombre: "Fases del ciclo BPM",
        etapaInicial: 1,
        etapas: [
          { area: "1. Identificación", accion: "Priorizar licencia", detalle: "Delimitar por qué este trámite es crítico (18 vs 7 días)." },
          { area: "2. Descubrimiento", accion: "Levantar As-Is", detalle: "Documentar qué pasa realmente entre las cuatro oficinas antes de comprar un portal." },
          { area: "3. Análisis", accion: "Medir demoras", detalle: "Cuantificar reprogramaciones por croquis ilegible." },
          { area: "4. Rediseño / Impl.", accion: "To-Be + control", detalle: "Estándar de ingreso, dueño de proceso y monitoreo continuo." },
        ],
      },
    ],
  },

  "mn-u1-arquitectura-empresarial-bpm": {
    id: "mn-u1-arquitectura-empresarial-bpm",
    paso: 4,
    pregunta: "¿Qué conecta una confirmación web con el retiro físico?",
    etapaInicial: 2,
    arte: {
      src: "/recursos/mn/pliegos/mn-u1-arquitectura-empresarial-bpm.webp",
      width: 1774,
      height: 887,
      esRecreacion: true,
      alt: "Una ficha granate junto al portátil de la clienta, otra en la caja y un hueco marcado en el estante.",
      leyenda: "Retiro en farmacia: la web confirma la compra, la caja cobra y el estante muestra un hueco sin reservar.",
      etiquetaVolver: "Ver todo el recorrido",
      recortes: [
        {
          id: "farmacia-web",
          etiqueta: "01 Web",
          descripcion: "El retiro en dos horas depende de validar la disponibilidad antes de confirmar.",
          rect: { x: 0.025, y: 0.04, w: 0.60, h: 0.60 },
        },
        {
          id: "farmacia-caja",
          etiqueta: "02 Caja",
          descripcion: "En este caso, la aplicación sincroniza existencias una vez por hora: una compra presencial puede quedar oculta.",
          rect: { x: 0.205, y: 0.04, w: 0.60, h: 0.60 },
        },
        {
          id: "farmacia-estante",
          etiqueta: "03 Estante",
          descripcion: "La web y la tienda mantienen inventarios separados. Una unidad ya vendida puede seguir disponible en línea.",
          rect: { x: 0.41, y: 0.093, w: 0.59, h: 0.59 },
        },
      ],
    },
    guias: {
      puntos: [238, 533, 820],
      destinos: [166, 500, 834],
      anclas: [390, 555, 690],
      etiquetas: ["Web", "Caja", "Estante"],
      recortes: ["farmacia-web", "farmacia-caja", "farmacia-estante"],
      etapaIndices: [0, 1, 2],
      ctaAbrir: "Examinar el estante",
      ctaVolver: "Ver todo el recorrido",
      retornoIdx: 2,
    },
    vistas: [
      {
        id: "farmacia",
        nombre: "Retiro en tienda · Farmacia",
        etapaInicial: 0,
        franja: { izq: "Promesa web: retiro en 2 horas", der: "Sincronización horaria · inventarios separados", alerta: true },
        etapas: [
          { area: "Negocio / Proceso", accion: "La promesa de la web", metrica: "PCF · Reserva", recorteId: "farmacia-web", detalle: "El retiro en dos horas depende de validar la disponibilidad antes de confirmar. ¿Qué parte del proceso reserva el producto?" },
          { area: "Aplicaciones", accion: "El pedido en caja", estado: "espera", metrica: "Sync cada 1 h", recorteId: "farmacia-caja", detalle: "En este caso, la aplicación sincroniza las existencias una vez por hora. ¿Qué pasa si alguien compra en tienda entre dos actualizaciones?" },
          { area: "Datos", accion: "El hueco en el estante", estado: "retorno", metrica: "2 inventarios", recorteId: "farmacia-estante", detalle: "La web y la tienda mantienen inventarios separados. Una unidad ya vendida puede seguir disponible en línea. ¿Qué cambiaría al compartir la reserva?" },
          { area: "Tecnología", accion: "Infraestructura", metrica: "Red / servidor", detalle: "Cambiar el servidor web no corrige por sí solo un desfase de datos, reserva o sincronización entre tienda y catálogo." },
        ],
      },
    ],
  },

  "mn-u1-madurez-organizacion-bpm": {
    id: "mn-u1-madurez-organizacion-bpm",
    paso: 4,
    pregunta: "¿Cómo se decide el mismo crédito en agencias distintas?",
    arte: null, // Pendiente por cuota image-generator (HTTP 429)
    vistas: [
      {
        id: "agencias",
        nombre: "8 agencias · Gobierno BPM",
        etapaInicial: 1,
        franja: { izq: "8 agencias · 1 analista de TI", der: "Respuesta: 2 a 9 días", alerta: true },
        etapas: [
          { area: "Agencia A", accion: "Hoja de cálculo propia", metrica: "2 días", detalle: "Usa criterios locales distintos antes de enviar al sistema central." },
          { area: "Agencia B", accion: "Otra hoja de cálculo", estado: "retorno", metrica: "9 días", detalle: "Evalúa el mismo producto con pasos y controles no estandarizados." },
          { area: "Red (6 restantes)", accion: "Sin proceso común", metrica: "Variabilidad", detalle: "No existe dueño transversal ni gobierno común." },
          { area: "TI central", accion: "1 único analista", estado: "espera", metrica: "Cuello de botella", detalle: "Comprar un motor de reglas antes de estandarizar y gobernar eleva el riesgo." },
        ],
      },
    ],
  },

  "mn-u2-introduccion-modelamiento": {
    id: "mn-u2-introduccion-modelamiento",
    paso: 4,
    pregunta: "¿Por qué Almacén vuelve a pedir el repuesto?",
    arte: {
      src: "/recursos/mn/pliegos/mn-u2-introduccion-modelamiento.webp",
      width: 1344,
      height: 756,
      alt: "Una máquina detenida, una mesa central con un repuesto dentado, la oficina de compras con teléfono, el almacén y dos piezas granate separadas que aluden al mismo repuesto.",
      leyenda: "Manufacturas del Valle: dos pedidos potenciales apuntan al mismo repuesto por falta de visibilidad.",
      etiquetaVolver: "Ver taller completo",
      recortes: [
        {
          id: "repuesto",
          etiqueta: "Acercar repuesto central",
          descripcion: "Una sola pieza necesaria genera dos solicitudes sin trazabilidad compartida.",
          rect: { x: 0.36, y: 0.44, w: 0.40, h: 0.40 },
        },
        {
          id: "compras",
          etiqueta: "Acercar oficina de compras",
          descripcion: "Cotizaciones por teléfono y autorización verbal cuando supera S/ 5 000.",
          rect: { x: 0.04, y: 0.42, w: 0.28, h: 0.46 },
        },
      ],
    },
    vistas: [
      {
        id: "valle",
        nombre: "Manufacturas del Valle",
        etapaInicial: 2,
        etapas: [
          { area: "Línea / Supervisor", accion: "Pide repuesto urgente", detalle: "Envía correo o mensaje informal sin número de caso." },
          { area: "Compras", accion: "Cotiza por teléfono", recorteId: "compras", detalle: "Si el monto supera S/ 5 000 espera autorización verbal del Gerente de Planta." },
          { area: "Almacén", accion: "Vuelve a solicitar", estado: "retorno", recorteId: "repuesto", detalle: "Desconoce la compra en curso y genera un posible pedido duplicado." },
          { area: "Gerencia / TI", accion: "Modelar antes de app", estado: "tobe", detalle: "Corresponde levantar el flujo actual antes de contratar la aplicación móvil." },
        ],
      },
    ],
  },

  "mn-u2-compuertas": {
    id: "mn-u2-compuertas",
    paso: 2,
    pregunta: "¿Qué entrada de la unión queda sin marca?",
    arte: {
      src: "/recursos/mn/pliegos/mn-u2-compuertas.webp",
      width: 1344,
      height: 756,
      alt: "Un analista con una carpeta granate junto a dos bandejas estrechas hacia registro, una ocupada y otra vacía, con la mesa circular del comité al fondo.",
      leyenda: "Caso de Rosa en la cooperativa: una sola bandeja recibe informe mientras la otra queda vacía.",
      etiquetaVolver: "Ver cooperativa completa",
      recortes: [
        {
          id: "bandejas",
          etiqueta: "Acercar dos bandejas",
          descripcion: "Una bandeja trae el informe del analista; la del comité jamás recibió marca.",
          rect: { x: 0.28, y: 0.34, w: 0.40, h: 0.38 },
        },
      ],
    },
    vistas: [
      {
        id: "compuertas",
        nombre: "Simulación de marcas BPMN",
        tipo: "bpmn-compuertas",
        etapas: [{ recorteId: "bandejas" }],
      },
    ],
  },
};
