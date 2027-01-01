# Por qué nació Biblioteca de repasos

## Quería pedir una clase entera de una vez

En mayo empecé a probar la IA para estudiar. Abría las páginas gratuitas de Qwen y Z.ai, adjuntaba un PDF y escribía una instrucción larga. Mi idea era que en una sola respuesta saliera una clase entera, con la teoría explicada y una página en la que pudiera practicar. Probé también con material de cursos completos. Cambiaba las instrucciones, activaba los modos de investigación y comparaba qué cambiaba en la explicación y en el diseño. A veces conseguía algo que me servía, pero la comparación podía tomarme horas.

Recuerdo haber probado Qwen 3.6, GLM 5 y GLM 5.1. También usé GLM en ZCode. Una cosa era pedir la clase de una vez y otra dejarla como quería. Volvía sobre la plantilla, pedía otra distribución, comparaba dibujos y corregía lo que había dejado de funcionar. Al preparar la semana siguiente aparecía la misma pregunta. ¿Qué parte de todo ese trabajo podía aprovechar otra vez?

## Una nota que se pudiera volver a abrir

En septiembre de 2026 ya tenía una plantilla HTML con resumen, preguntas, vocabulario y tarjetas. Organizaba las notas por semana y guardaba junto a cada una los recursos que necesitaba. Trabajar en archivos locales con ZCode me permitía corregir la plantilla y comprobar la nota en el navegador. Una vez, un enlace de la barra lateral apuntaba al contenido de una pestaña oculta. El texto estaba ahí, pero al pulsar el enlace no llegaba a verlo.

También empecé a distinguir entre resolver un ejercicio por mi cuenta y reconstruir la respuesta con ayuda de la IA. En ambos casos podía terminar con el mismo resultado escrito. Al volver a estudiar necesitaba saber en cuál de los dos había necesitado ayuda. Hoy se puede ver esa diferencia en la [prueba del intervalo de repaso](../pruebas/dias.spec.mjs).

## Lo que fui probando con Gemini Web

Usaba Gemini Web como tutor cuando quería entender una técnica y ver ejemplos. Tenía que explicarle el contexto porque no veía mis archivos locales. En octubre le pasé tres notas para investigar cómo mejorar su presentación. Después contrasté las observaciones con el código en ZCode. Algunas propuestas exigían cambiar la plantilla y otras solo afectaban a una nota.

Recuerdo especialmente una versión clara que parecía una página de imprenta. Pasó las comprobaciones funcionales, pero al leerla me resultaba agobiante. Pedí otra versión para estudiar de noche, conservando las interacciones. Así podía comparar la lectura sin tener que aprender a usar dos páginas distintas.

## Cuando las notas se volvieron una biblioteca

El 29 de noviembre de 2026 preparé un piloto local para un examen. Quería abrir un ejercicio, intentar resolverlo, pedir una pista y encontrar el mismo punto al volver. Con varias materias, guardar solo el último tema ya era insuficiente. Si cambiaba de curso, quería poder retomar cada uno por separado.

En diciembre probé una portada con carrusel y varias formas de recorrer el catálogo. Después de ensayar una navegación lateral en azul oscuro, pedí volver a la lista y las miniaturas para revisar las referencias. Al restaurarla comprobamos que seguía ahí el progreso. Antigravity sugirió mejoras para retomar el estudio y un aviso antes de revelar la solución. Con Codex probé esos cambios. Al añadir un filtro tuvimos que revisar también el recorrido con teclado.

El siguiente problema apareció al corregir una explicación. En un catálogo JSON grande era fácil mezclar el cambio de una fórmula con los de otros temas. Entre el 19 y el 21 de diciembre pasé a trabajar con teoría sin conexión, gráficas declaradas en los temas y un compilador. Al trasladar otra materia, una comprobación importante fue que se pudiera continuar la sesión que había quedado abierta.

Las pruebas gráficas siguieron por separado. Para explicar a Antigravity qué debía hacer una ilustración, preparé con Codex una pregunta guía, una interacción y una comprobación por escena. En otro ensayo comparé un colibrí generado en Gemini Web desde texto, otro con referencia y un fondo para la página. Me gustaron los colores y la luz de una de las pruebas y seguí prefiriendo el original. Esas comparaciones quedaron como estudios de diseño. Publicar un tema nuevo sigue siendo posible sin encargar una ilustración.

## Qué decidí abrir

Me interesa la educación abierta. Quería poder compartir la herramienta y que otra persona pudiera corregir una explicación o adaptarla a su clase. Separé el programa de mis materiales personales y preparé dos demostraciones originales. La edición pública empezó en [v0.1.0](https://github.com/cMauricioAngel-UC/biblioteca-repasos/releases/tag/v0.1.0).

Hoy se puede seguir una corrección de principio a fin. En [El doble](../pruebas/ejemplos/doble.md), prueba a cambiar de tres a cuatro lápices por caja. Resuelve el problema, corrige la explicación y [abre la práctica](AUTHORING.md#vista-previa-de-una-nota). La misma pregunta y su solución pueden [salir como tarjeta](AUTHORING.md#de-una-nota-a-una-tarjeta). Para revisar un tema más largo, [Unicidad](../contenido/cursos/demo-calculo/semana-01/01-unicidad-recta-vertical.md) reúne fuente, explicación y ejercicios.

Ese es el trabajo que quiero poder mantener durante años. Una IA puede proponer variantes y ayudarme a localizar qué se rompió. Queda a cargo de quien enseña comprobar la fuente, resolver el ejercicio y decidir si la explicación ayuda. Todavía falta observar cómo lo usa otra persona, con su permiso.

### Alcance de esta historia

El inicio en mayo y los nombres de modelos proceden de mis recuerdos. De las primeras conversaciones se conservaron referencias a títulos, sin una transcripción completa que permita atribuir cada resultado a un modelo. La secuencia posterior se reconstruyó con notas locales de trabajo, registros de pruebas y el historial del piloto. Esos materiales son privados. El [registro de mantenimiento público](PROCESS.md#public-maintenance-record) comienza con el repositorio abierto.

[Decisiones de ingeniería](PROCESS.md) · [Guía de autoría](AUTHORING.md)
