# Por qué nació Biblioteca de repasos

## El problema que recuerda el autor

La primera biblioteca era una herramienta personal. Al preparar un repaso, el autor quería volver al enunciado, probar una solución y consultar una pista sin reconstruir la sesión entre archivos. Con el tiempo apareció otro problema. Corregir una explicación dentro de un catálogo JSON grande obligaba a revisar a la vez estructura, fórmulas y ejercicios. Un cambio pequeño era difícil de aislar.

El interés por la educación abierta motivó separar el motor de los materiales personales. Publicar un programa útil para otros exigía ejemplos que pudieran estudiarse, modificarse y compartirse con permiso. La edición pública empezó con dos demostraciones originales.

## Lo que se puede comprobar

La historia del trabajo personal precede al historial de este repositorio. El primer corte público es [v0.1.0](https://github.com/cMauricioAngel-UC/biblioteca-repasos/releases/tag/v0.1.0). Para seguir un cambio concreto, abre [Unicidad](../contenido/cursos/demo-calculo/semana-01/01-unicidad-recta-vertical.md). La explicación, la fuente y la práctica conviven en el mismo tema. El [compilador](../herramientas/compilar-curso.py) prepara la versión que lee la aplicación. La [prueba de compilación](../pruebas/test_compilador.py) contrasta ese resultado con el catálogo.

## Lo que queda por aprender

El objetivo es que un docente pueda revisar un tema con independencia del curso completo. Una IA puede proponer una variante o detectar una referencia rota. Quien mantiene el curso tiene que contrastar la fuente, resolver el ejercicio y decidir si el cambio aporta algo. Que una fórmula compile acredita que puede mostrarse. Para saber si la explicación ayuda a aprender habrá que observar cómo se utiliza y pedir permiso antes de recoger comentarios.

[Decisiones de ingeniería](PROCESS.md) · [Guía de autoría](AUTHORING.md)
