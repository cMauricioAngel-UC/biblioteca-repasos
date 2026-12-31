export async function insertarFigura(page) {
  const ficha = page.locator(".ficha[data-pliego-perfil]").first();
  await ficha.evaluate(el => el.insertAdjacentHTML("beforeend", `
    <figure id="ensayo" class="pliego-svg-marco">
      <svg viewBox="0 0 400 110">
        <defs><pattern id="rayado" width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M0 0L8 8" stroke="black"/></pattern></defs>
        <rect width="400" height="110" fill="white"/>
        <rect width="80" height="60" fill="teal"/>
        <rect x="90" width="80" height="60" fill="url(#rayado)"/>
        <text x="5" y="90">Muestra</text>
      </svg><figcaption>Leyenda de prueba</figcaption>
    </figure>`));
}
