"use strict";

function createSolid(canvas, courses, select, markRow, reduce) {
  const { sub, scale, dot, normal, mix, center, axis, product, rotate, toward, interpolate, cast } =
    geometry;
  const labels = document.getElementById("pins");
  const gesture = document.getElementById("gesture");
  const stage = canvas.closest(".stage");
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" });
  const eye = [0, 0, 5];
  const home = geometry.sphere(courses.length);
  let renderer,
    width = 0,
    height = 0,
    focal = 1,
    faces = [],
    active = -1,
    pose = axis([0, 0, 1], -0.19);
  let contact = null,
    velocity = [0, 0],
    target = null,
    frame = 0,
    previous = 0;
  const projected = ([x, y, z]) => [
    width / 2 + (x * focal) / (eye[2] - z),
    height / 2 - (y * focal) / (eye[2] - z),
  ];
  const turned = (f, q) => f.map((p) => rotate(q, p));

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    velocity = [0, 0];
    target = null;
  }
  function setup() {
    if (gl) {
      try {
        renderer = metalRenderer(gl);
      } catch (error) {
        console.error("Error al inicializar WebGL2", error);
      }
    }
    stage.classList.toggle("list-only", !renderer);
  }
  setup();
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    stop();
    contact = null;
    renderer = null;
    stage.classList.add("list-only");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    setup();
    resize();
  });

  // Las etiquetas no intervienen en la selección. Se dibujan por orden de
  // visibilidad y dejan sitio a la faceta activa si el ángulo es rasante.
  const pins = [];
  function labelFaces() {
    const visible = [];
    const lit = active >= 0 ? active : 0;
    for (let i = 0; i < courses.length; i++) {
      const face = faces[i],
        point = center(face);
      const facing = dot(normal(face), sub(eye, point));
      if (facing <= 0) continue;
      // Los centros vistos de perfil siguen siendo clicables, pero un
      // número que invade dos caras falsearía la lectura de los límites.
      if (i !== lit && facing < (width < 420 ? 1.95 : 1.16)) continue;
      const text = courses[i].code;
      const [x, y] = projected(point);
      visible.push({ x, y, i, text, priority: i === lit ? 100 : facing });
    }
    visible.sort((a, b) => b.priority - a.priority);
    const placed = [];
    const size = width < 420 ? 13 : 16;
    for (const { x, y, i, text } of visible) {
      const w = (Math.min(text.length, 10) * 0.61 + (width < 420 ? 0.92 : 1.2)) * size;
      if (x < w / 2 || x > width - w / 2 || y < size || y > height - size) continue;
      if (placed.some((p) => Math.abs(x - p.x) < (w + p.w) / 2 + 1 && Math.abs(y - p.y) < size * 1.99))
        continue;
      const index = placed.length;
      if (!pins[index]) {
        const pin = document.createElement("span");
        pins.push(pin);
        labels.append(pin);
      }
      const pin = pins[index];
      pin.hidden = false;
      if (pin.textContent !== text) pin.textContent = text;
      pin.dataset.index = i;
      pin.classList.toggle("selected", i === lit);
      pin.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
      placed.push({ x, y, w });
    }
    for (let i = placed.length; i < pins.length; i++) pins[i].hidden = true;
  }

  function draw() {
    if (!renderer || !width || !height || canvas.parentElement.hidden) return;
    const lit = active < 0 ? 0 : active;
    faces = home.map(face => turned(face, pose));
    for (const [i, face] of faces.entries()) renderer.face(face, i, lit === i);
    renderer.draw(width, height, focal, eye[2]);
    labelFaces();
    gesture.hidden = !courses.length;
  }
  function resize() {
    if (canvas.parentElement.hidden) return;
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    const ratio = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    focal = 0.46 * Math.min(width, height) * Math.sqrt(eye[2] ** 2 - 1);
    draw();
  }
  function hit(e) {
    if (!renderer || !width || !height) return -1;
    const rect = canvas.getBoundingClientRect();
    const ray = [e.clientX - rect.left - width / 2, height / 2 - e.clientY + rect.top, -focal];
    const i = cast(eye, ray, faces);
    return i < courses.length ? i : -1;
  }
  function spin(x, y) {
    const delta = axis([y, x, 0], Math.hypot(x, y));
    pose = product(delta, pose);
  }
  function tick(now) {
    const dt = Math.max(0, Math.min(60, now - previous));
    previous = now;
    frame = 0;
    if (target) {
      pose = interpolate(pose, target, 1 - Math.exp(-dt / 72));
      if (Math.abs(dot(pose, target)) > 0.999998) {
        pose = target;
        target = null;
      }
    } else {
      spin(...scale(velocity, dt));
      velocity = scale(velocity, Math.exp(-dt / 165));
    }
    draw();
    if (target || Math.hypot(...velocity) > 0.00008) frame = requestAnimationFrame(tick);
  }
  function start() {
    previous = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function highlight(i, orient = true) {
    if (contact || !renderer) return;
    const changed = i !== active;
    active = i;
    if (orient && i >= 0 && i < courses.length) {
      const next = toward(home[i], pose);
      if (!changed && (target || Math.abs(dot(pose, next)) > 0.999998)) return;
      stop();
      if (reduce.matches) pose = next;
      else {
        target = next;
        start();
      }
    }
    if (changed || reduce.matches) draw();
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || !renderer) return;
    stop();
    contact = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      time: e.timeStamp,
      hit: hit(e),
      drag: false,
    };
    canvas.setPointerCapture(e.pointerId);
  };
  function drag(e) {
    const p = contact;
    if (!p.drag && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 5) return;
    if (!p.drag) {
      p.drag = true;
      canvas.style.cursor = "grabbing";
      active = -1;
      markRow(-1);
    }
    const speed = Math.PI / Math.max(140, Math.min(width, height) * 0.72);
    const delta = scale([e.clientX - p.lastX, e.clientY - p.lastY], speed);
    if (delta[0] || delta[1]) {
      spin(...delta);
      const dt = Math.max(8, e.timeStamp - p.time);
      velocity = mix(velocity, scale(delta, 1 / dt), 0.58).map((v) => Math.max(-0.009, Math.min(0.009, v)));
      p.lastX = e.clientX;
      p.lastY = e.clientY;
      p.time = e.timeStamp;
      draw();
    }
  }
  canvas.onpointermove = (e) => {
    if (contact) {
      if (e.pointerId === contact.id) drag(e);
      return;
    }
    if (e.pointerType === "touch" || e.buttons) return;
    const i = hit(e);
    canvas.style.cursor = i < 0 ? "grab" : "pointer";
    markRow(i);
    highlight(i, false);
  };
  canvas.onpointerup = (e) => {
    if (e.pointerId !== contact?.id) return;
    drag(e);
    const p = contact;
    contact = null;
    canvas.style.cursor = "grab";
    if (!p.drag) {
      if (p.hit >= 0) select(p.hit);
    } else if (!reduce.matches && e.timeStamp - p.time < 90) start();
  };
  canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
    if (e.pointerId !== contact?.id) return;
    contact = null;
    stop();
    canvas.style.cursor = "grab";
  };
  canvas.onpointerleave = () => {
    if (contact) return;
    markRow(-1);
    highlight(-1, false);
  };
  reduce.addEventListener("change", () => {
    if (target) pose = target;
    stop();
    draw();
  });
  new ResizeObserver(resize).observe(canvas);
  return { stop, highlight, isDragging: () => !!contact };
}
