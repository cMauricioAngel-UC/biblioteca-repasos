export function descargar(resumen, nombre) {
  const url = URL.createObjectURL(new Blob([resumen], { type: "text/markdown;charset=utf-8" }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
