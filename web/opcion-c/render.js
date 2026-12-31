"use strict";

// Una pasada de profundidad. La posición de cámara y la distancia focal
// también se usan en la proyección de los rótulos, y la selección por rayo.
function metalRenderer(gl) {
  const program = gl.createProgram();
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  compile(
    gl.VERTEX_SHADER,
    `#version 300 es
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec4 finish;
    uniform vec3 lens;
    out vec3 bary;
    out vec3 eye;
    flat out vec3 n;
    flat out vec4 material;
    void main(){
      bary = vec3(0.);
      bary[gl_VertexID % 3] = 1.;
      n = normal;
      material = finish;
      eye = vec3(0.,0.,lens.z) - position;
      gl_Position = vec4(position.xy*lens.xy, .98*eye.z - .2, eye.z);
    }`,
  );
  compile(
    gl.FRAGMENT_SHADER,
    `#version 300 es
    precision highp float;
    in vec3 bary;
    in vec3 eye;
    flat in vec3 n;
    flat in vec4 material;
    uniform float pixelRatio;
    out vec4 color;
    void main(){
      // Luz amplia de estudio y reflejo satinado que varía con la normal.
      vec3 v = normalize(eye);
      vec3 r = reflect(-v, n);
      float key = .5 + .5 * dot(n, normalize(vec3(-.62,.86,.38)));
      float fill = smoothstep(-.65, .85, dot(r, normalize(vec3(.8,.3,.5))));
      float grain = dot(bary.xy, vec2(1.2, -.75)) + material.x*.93;
      float satin = .5 + .5 * cos(6.*r.y + 2.*r.x + grain*2.4);
      float grey = .12 + .41*key + .13*fill + .24*satin*satin;
      vec3 steel = vec3(.94,.971,1.) * grey;
      vec3 ink = vec3(30.,58.,95.) / 255.;
      vec3 light = mix(steel, ink, material.y);
      vec3 dist = bary / max(fwidth(bary)*pixelRatio, vec3(.00001));
      float d = min(dist.x,min(dist.y,dist.z));
      vec3 edge = vec3(.085,.105,.122);
      color = vec4(mix(edge,light,smoothstep(.12,1.04,d)),1.);
    }`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const lens = gl.getUniformLocation(program, "lens"),
    ratio = gl.getUniformLocation(program, "pixelRatio");
  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  for (const [i, size, offset] of [
    [0, 3, 0],
    [1, 3, 3],
    [2, 4, 6],
  ]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, 40, offset * 4);
  }
  let data = new Float32Array(0),
    used = 0;
  return {
    face(points, seed, lit) {
      if (used + 30 > data.length) {
        const buffer = new Float32Array(Math.max(1200, data.length * 2));
        buffer.set(data);
        data = buffer;
      }
      const n = geometry.normal(points);
      for (const p of points) {
        data.set(p, used);
        data.set(n, used + 3);
        data[used + 6] = seed;
        data[used + 7] = Number(lit);
        used += 10;
      }
    },
    draw(w, h, focal, distance) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform3f(lens, (2 * focal) / w, (2 * focal) / h, distance);
      gl.uniform1f(ratio, gl.drawingBufferWidth / w);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW, 0, used);
      gl.drawArrays(gl.TRIANGLES, 0, used / 10);
      used = 0;
    },
  };
}
