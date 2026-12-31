"use strict";

// Coordenadas de mundo. La cámara mira en -Z. Los cuaterniones son [x,y,z,w].
const geometry = (() => {
  const add = (a, b) => a.map((x, i) => x + b[i]);
  const sub = (a, b) => a.map((x, i) => x - b[i]);
  const scale = (a, s) => a.map((x) => x * s);
  const dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0);
  const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
  const unit = (a) => scale(a, 1 / (Math.hypot(...a) || 1));
  const mix = (a, b, t) => add(scale(a, 1 - t), scale(b, t));
  const center = ([a, b, c]) => scale(add(add(a, b), c), 1 / 3);
  const normal = ([a, b, c]) => unit(cross(sub(b, a), sub(c, a)));
  const identity = [0, 0, 0, 1];
  const front = [0, 0, 1];
  const axis = (a, angle) => [...scale(unit(a), Math.sin(angle / 2)), Math.cos(angle / 2)];
  function product(q, p) {
    const a = q.slice(0, 3),
      b = p.slice(0, 3);
    return unit([...add(cross(a, b), add(scale(a, p[3]), scale(b, q[3]))), q[3] * p[3] - dot(a, b)]);
  }
  function rotate(q, p) {
    const t = scale(cross(q, p), 2);
    return add(p, add(scale(t, q[3]), cross(q, t)));
  }
  function toward(face, q) {
    const n = rotate(q, normal(face));
    const delta = n[2] < -0.9999999 ? axis([0, 1, 0], Math.PI) : unit([...cross(n, front), 1 + n[2]]);
    return product(delta, q);
  }
  const interpolate = (a, b, t) => unit(mix(a, dot(a, b) < 0 ? scale(b, -1) : b, t));

  // Dos anillos de cinco vértices y dos polos. Todos los triángulos miran hacia fuera.
  function icosahedron() {
    const pole = [0, 1, 0],
      south = [0, -1, 0];
    const ring = Array.from({ length: 10 }, (_, i) => {
      const a = ((i - 1) * Math.PI) / 5;
      return unit([2 * Math.sin(a), i % 2 ? -1 : 1, 2 * Math.cos(a)]);
    });
    const faces = [];
    for (let i = 0; i < 10; i++) {
      const a = ring[i],
        b = ring[(i + 1) % 10],
        c = ring[(i + 2) % 10];
      faces.push([a, b, c], [a, c, i % 2 ? south : pole]);
    }
    return faces.map((f) => (dot(normal(f), f[0]) > 0 ? f : f.reverse()));
  }

  // En un casco triangular cerrado F = 2V - 4. Repartir V puntos con el
  // ángulo áureo evita caras muy dispares sin saltar de 20 a 80 divisiones.
  function geodesic(count) {
    const vertices = Math.ceil((count + 4) / 2);
    const points = Array.from({ length: vertices }, (_, i) => {
      const y = 1 - (2 * i + 1) / vertices,
        radius = Math.sqrt(1 - y * y);
      const a = i * Math.PI * (3 - Math.sqrt(5));
      return [Math.sin(a) * radius, y, Math.cos(a) * radius];
    });
    // Cada nuevo punto ve una parte del casco. Se sustituye esa zona por
    // los triángulos que lo unen a las aristas de su contorno.
    let faces = points.slice(0, 4).map((opposite, i) => {
      const f = points.slice(0, 4).filter((_, k) => k !== i);
      return dot(normal(f), sub(opposite, f[0])) < 0 ? f : f.reverse();
    });
    for (const point of points.slice(4)) {
      const border = [];
      faces = faces.filter((face) => {
        if (dot(normal(face), sub(point, face[0])) <= 1e-8) return true;
        for (let i = 0; i < 3; i++) {
          const a = face[i],
            b = face[(i + 1) % 3];
          const j = border.findIndex(([u, v]) => u === b && v === a);
          if (j < 0) border.push([a, b]);
          else border.splice(j, 1);
        }
        return false;
      });
      for (const [a, b] of border) faces.push([a, b, point]);
    }
    return faces;
  }
  function sphere(count) {
    let faces = count <= 20 ? icosahedron() : geodesic(count);
    // Dejar las primeras asignaciones al frente y reservar los huecos de
    // cursos largos entre las caras activas, también en el hemisferio trasero.
    faces.sort((a, b) => center(b)[2] - center(a)[2]);
    if (count >= 10 && count < faces.length) {
      const assigned = new Set(
        Array.from({ length: count }, (_, i) => faces[Math.floor((i * faces.length) / count)]),
      );
      faces = [...assigned, ...faces.filter((f) => !assigned.has(f))];
    }
    return faces;
  }

  const corners = [
    [0, 0.76, 0],
    [-0.88, -0.76, 0],
    [0.88, -0.76, 0],
  ];
  function fan(count) {
    if (!count) return [];
    if (count === 1) return [corners];
    const [a, b, c] = corners;
    if (count === 2) {
      const m = mix(b, c, 0.5);
      return [
        [a, b, m],
        [a, m, c],
      ];
    }
    const hub = add(center(corners), [0, 0, 0.15]);
    const rim = [];
    for (let i = 0; i < 3; i++) {
      const steps = Math.floor((count + 2 - i) / 3);
      for (let j = 0; j < steps; j++) rim.push(mix(corners[i], corners[(i + 1) % 3], j / steps));
    }
    return rim.map((p, i) => [hub, p, rim[(i + 1) % count]]).reverse();
  }

  // Intersección de Möller–Trumbore. Se incluyen las caras sin asignar para
  // que nunca se pueda seleccionar un tema a través de una superficie opaca.
  function cast(origin, ray, faces) {
    let nearest = Infinity,
      hit = -1;
    for (const [i, [a, b, c]] of faces.entries()) {
      const e = sub(b, a),
        f = sub(c, a),
        p = cross(ray, f),
        det = dot(e, p);
      if (det <= 1e-9) continue;
      const s = sub(origin, a),
        u = dot(s, p) / det;
      if (u < 0 || u > 1) continue;
      const q = cross(s, e),
        v = dot(ray, q) / det;
      if (v < 0 || u + v > 1) continue;
      const distance = dot(f, q) / det;
      if (distance > 0 && distance < nearest) {
        nearest = distance;
        hit = i;
      }
    }
    return hit;
  }
  return {
    add,
    sub,
    scale,
    dot,
    unit,
    mix,
    center,
    normal,
    identity,
    axis,
    product,
    rotate,
    toward,
    interpolate,
    sphere,
    fan,
    corners,
    cast,
  };
})();
