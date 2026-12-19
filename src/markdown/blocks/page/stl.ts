import { type Figure, fill } from "../figure";
import type { BlockOptions } from "../index";
import type { Theme } from "../theme";

// The most triangles a model draws.
const maxTriangles = 500_000;

type Mesh = { name: string; positions: Float32Array; normals: Float32Array; size: number[] };

// parse reads an ASCII STL solid: its name, and each facet's three
// corners, centred on the origin and scaled to fit a unit sphere.
export function parse(source: string): Mesh {
  const name = /^\s*solid[ \t]*([^\r\n]*)/.exec(source)?.[1]?.trim() ?? "";
  const corners: number[] = [];
  for (const m of source.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) {
    corners.push(Number(m[1]), Number(m[2]), Number(m[3]));
    if (corners.length > maxTriangles * 9) throw new Error("the model has too many triangles");
  }
  const count = Math.floor(corners.length / 9);
  if (!count || !corners.every(Number.isFinite)) throw new Error("no triangles in the model");
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count * 9; i++) {
    const v = corners[i] ?? 0;
    lo[i % 3] = Math.min(lo[i % 3] ?? 0, v);
    hi[i % 3] = Math.max(hi[i % 3] ?? 0, v);
  }
  const size = hi.map((h, i) => h - (lo[i] ?? 0));
  const centre = hi.map((h, i) => (h + (lo[i] ?? 0)) / 2);
  const radius = Math.hypot(...size) / 2 || 1;
  const positions = new Float32Array(count * 9);
  const normals = new Float32Array(count * 9);
  for (let i = 0; i < count * 9; i++)
    positions[i] = ((corners[i] ?? 0) - (centre[i % 3] ?? 0)) / radius;
  for (let f = 0; f < count; f++) {
    const p = (k: number) => positions[f * 9 + k] ?? 0;
    const [ux, uy, uz] = [p(3) - p(0), p(4) - p(1), p(5) - p(2)];
    const [vx, vy, vz] = [p(6) - p(0), p(7) - p(1), p(8) - p(2)];
    let n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const len = Math.hypot(...n) || 1;
    n = n.map((c) => c / len);
    for (let c = 0; c < 3; c++) normals.set(n, f * 9 + c * 3);
  }
  return { name, positions, normals, size };
}

const vertex = `
attribute vec3 p; attribute vec3 n; uniform mat4 m; uniform float z; varying vec3 vn;
void main() { vn = mat3(m) * n; vec4 q = m * vec4(p, 1.0); gl_Position = vec4(q.xy * z, -q.z * 0.5, 1.0); }`;
const fragment = `
precision mediump float; uniform vec3 c; varying vec3 vn;
void main() {
  vec3 l = normalize(vec3(-0.4, 0.6, 0.7));
  float d = abs(dot(normalize(vn), l));
  gl_FragColor = vec4(c * (0.2 + 0.8 * d), 1.0);
}`;

const rgb = (color: string): [number, number, number] => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color.trim());
  return m
    ? ([1, 2, 3].map((i) => Number.parseInt(m[i] ?? "0", 16) / 255) as [number, number, number])
    : [0.42, 0.28, 0.84];
};

// rotation is the model's turn, yaw about the vertical then pitch.
function rotation(yaw: number, pitch: number): Float32Array {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return new Float32Array([
    cy,
    sp * sy,
    -cp * sy,
    0,
    0,
    cp,
    sp,
    0,
    sy,
    -sp * cy,
    cp * cy,
    0,
    0,
    0,
    0,
    1,
  ]);
}

// draw shows an STL model with WebGL, in the theme's accent, lit from the
// top left. A drag or the arrow keys turn it; plus and minus zoom.
export async function draw(source: string, t: Theme, o: BlockOptions): Promise<Figure> {
  const mesh = parse(source);
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", {
    antialias: true,
    alpha: true,
    premultipliedAlpha: false,
  });
  if (!gl) throw new Error("no WebGL to show the model");
  const shader = (type: number, text: string) => {
    const s = gl.createShader(type);
    if (!s) throw new Error("no shader");
    gl.shaderSource(s, text);
    gl.compileShader(s);
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error("the model's shaders didn't link");
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram is not a hook
  gl.useProgram(program);
  const bind = (name: string, data: Float32Array) => {
    const at = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 3, gl.FLOAT, false, 0, 0);
  };
  bind("p", mesh.positions);
  bind("n", mesh.normals);
  gl.uniform3fv(gl.getUniformLocation(program, "c"), rgb(t.accent));
  gl.enable(gl.DEPTH_TEST);
  const m = gl.getUniformLocation(program, "m");
  const zoomAt = gl.getUniformLocation(program, "z");
  let [yaw, pitch, zoom] = [-0.6, 0.45, 0.95];
  let frame = 0;
  const paint = () => {
    frame = 0;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(m, false, rotation(yaw, pitch));
    const aspect = w / h;
    gl.uniform1f(zoomAt, zoom);
    // keep the model round on a wide canvas
    gl.viewport(Math.round((w - h) / 2), 0, h, h);
    if (aspect < 1) gl.viewport(0, Math.round((h - w) / 2), w, w);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.positions.length / 3);
  };
  const again = () => {
    if (!frame) frame = requestAnimationFrame(paint);
  };
  canvas.style.aspectRatio = "4 / 3";
  canvas.style.maxHeight = "28rem";
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  const what = o.labels.model;
  const count = fill(o.labels.triangles, { count: mesh.positions.length / 9 });
  const dims = mesh.size.map((s) => +s.toPrecision(4)).join(" × ");
  canvas.setAttribute("aria-label", mesh.name ? `${mesh.name} (${what})` : what);
  canvas.setAttribute("aria-description", `${count}, ${dims}. ${o.labels.turn}`);
  canvas.title = o.labels.turn;
  let from: { x: number; y: number } | undefined;
  canvas.addEventListener("pointerdown", (e) => {
    from = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!from) return;
    yaw += (e.clientX - from.x) / 120;
    pitch = Math.max(-1.5, Math.min(1.5, pitch + (e.clientY - from.y) / 120));
    from = { x: e.clientX, y: e.clientY };
    again();
  });
  const end = () => {
    from = undefined;
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("keydown", (e) => {
    const step = 0.15;
    if (e.key === "ArrowLeft") yaw -= step;
    else if (e.key === "ArrowRight") yaw += step;
    else if (e.key === "ArrowUp") pitch = Math.max(-1.5, pitch - step);
    else if (e.key === "ArrowDown") pitch = Math.min(1.5, pitch + step);
    else if (e.key === "+" || e.key === "=") zoom = Math.min(4, zoom * 1.15);
    else if (e.key === "-") zoom = Math.max(0.3, zoom / 1.15);
    else return;
    e.preventDefault();
    again();
  });
  new ResizeObserver(again).observe(canvas);
  return { graphic: canvas, title: mesh.name || undefined, words: [] };
}
