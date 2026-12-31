"use strict";
const courseNames = {
  MD2: "Matemática Discreta 2",
  ALGA: "Álgebra Lineal y Geometría Analítica",
  MS: "Matemática Superior",
};
function courseName(course) {
  return course.name || courseNames[course.course] || course.title;
}
