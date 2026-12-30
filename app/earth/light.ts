import { B, BX, BY, BZ, type Earth, NX, NY, NZ } from "./matter";
import type { Box } from "./machines";

/**
 * Draws the whole world with one shader: every pixel sends a ray through the
 * cells. There are no triangles, so digging a mountain away costs no more to
 * draw than leaving it. Slower screens get fewer pixels, never less world.
 */
const MOST = 26;

const VERT = `#version 300 es
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;
out vec4 color;
uniform sampler3D uCells, uFour, uSixteen;
uniform vec2 uSize;
uniform vec3 uEye, uRight, uUp, uAhead;
uniform float uTime, uCut;
uniform vec4 uBall;
uniform int uBoxes;
uniform vec4 uC[${MOST}], uH[${MOST}], uR[${MOST}], uK[${MOST}];

const vec3 N = vec3(${NX}., ${NY}., ${NZ}.);
const vec3 SUN = normalize(vec3(.68, .40, .42));

float hash(vec3 p){
  p = fract(p * .1031); p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(vec3(i, 0.)), hash(vec3(i + vec2(1, 0), 0.)), f.x),
             mix(hash(vec3(i + vec2(0, 1), 0.)), hash(vec3(i + vec2(1, 1), 0.)), f.x), f.y);
}

vec3 sky(vec3 d){
  float up = max(d.y, 0.);
  vec3 c = mix(vec3(1., .5, .24), vec3(.34, .42, .56), smoothstep(-.03, .26, up));
  c = mix(c, vec3(.05, .15, .38), smoothstep(.12, .8, up));
  c = mix(c, c * vec3(.72, .78, 1.05), smoothstep(.4, -.9, dot(normalize(d.xz + 1e-4), normalize(SUN.xz))));
  float s = max(dot(d, SUN), 0.);
  c += vec3(1., .6, .28) * (pow(s, 8.) * .3 + pow(s, 900.) * 9.);
  // Thin clouds, drawn out by the wind.
  if (d.y > .03) {
    vec2 q = d.xz / (d.y + .12) * 1.6 + uTime * .006;
    float n = noise(q * vec2(1., 2.6)) * .6 + noise(q * vec2(2.3, 6.)) * .4;
    c = mix(c, vec3(1., .93, .86), smoothstep(.52, .9, n) * .55 * smoothstep(.03, .2, d.y));
  }
  // Below the block there is only haze.
  return mix(c, vec3(.10, .08, .15), smoothstep(.02, -.55, d.y));
}

/** Matter: rock soil grass dirt water concrete steel glass roof wood leaf */
vec3 stuff(int m, vec3 cell, vec3 n){
  float h = hash(cell);
  if (m == 1) {
    // Layers, like pages.
    float l = cell.y + noise(cell.xz * .045) * 9.;
    vec3 c = mix(vec3(.30, .29, .31), vec3(.47, .43, .39), step(.5, fract(l / 9.)));
    c = mix(c, vec3(.56, .42, .30), step(.86, fract(l / 23.)));
    return c * (.86 + .22 * h);
  }
  if (m == 2) return mix(vec3(.30, .18, .10), vec3(.40, .25, .14), step(.6, fract(cell.y * .21 + noise(cell.xz * .1)))) * (.85 + .25 * h);
  if (m == 3) {
    if (n.y < .5) return vec3(.14, .23, .05) * (.8 + .3 * h);
    // Mown in stripes, like the middle of a stadium.
    float s = step(.5, fract((cell.x * .8 + cell.z * .6) / 22.));
    return mix(vec3(.10, .27, .05), vec3(.18, .40, .07), s) * (.88 + .2 * h);
  }
  if (m == 4) return mix(vec3(.46, .30, .17), vec3(.56, .39, .23), h) * .95;
  if (m == 6) return vec3(.64, .62, .59) * (.93 + .1 * h) * (1. - .1 * step(.75, fract(cell.y / 4.)));
  if (m == 7) return vec3(.70, .22, .10) * (.9 + .15 * h);
  if (m == 8) return vec3(.16, .34, .42);
  if (m == 9) return vec3(.60, .15, .08) * (.8 + .35 * h);
  if (m == 10) return vec3(.19, .11, .06) * (.85 + .3 * h);
  return mix(vec3(.05, .20, .10), vec3(.12, .32, .10), h);
}

/** Through the cells: large strides where a whole block is empty. */
bool walk(vec3 ro, vec3 rd, float t, float far, int most, bool wet,
          out float hit, out vec3 n, out ivec3 at, out int m){
  vec3 inv = 1. / (abs(rd) + 1e-7) * sign(rd + 1e-9);
  vec3 dir = step(0., rd);
  n = -rd; m = 0; at = ivec3(0); hit = far;
  for (int i = 0; i < most; i++) {
    if (t > far) return false;
    vec3 p = ro + rd * t;
    if (any(lessThan(p, vec3(0))) || any(greaterThanEqual(p, N))) return false;
    ivec3 c = ivec3(p);
    float size;
    if (texelFetch(uSixteen, c >> 4, 0).r == 0.) size = 16.;
    else if (texelFetch(uFour, c >> 2, 0).r == 0.) size = 4.;
    else {
      m = int(texelFetch(uCells, c, 0).r * 255. + .5);
      if (m != 0 && (m != 5 || wet)) { hit = t; at = c; return true; }
      size = 1.;
    }
    vec3 lo = floor(p / size) * size;
    vec3 d = (lo + dir * size - p) * inv;
    float s = min(d.x, min(d.y, d.z));
    n = s == d.x ? vec3(-sign(rd.x), 0, 0) : s == d.y ? vec3(0, -sign(rd.y), 0) : vec3(0, 0, -sign(rd.z));
    t += s + .0012;
  }
  return false;
}

vec3 into(vec3 v, vec4 r){
  v = vec3(r.x * v.x - r.y * v.z, v.y, r.y * v.x + r.x * v.z);
  return vec3(v.x, r.z * v.y - r.w * v.z, r.w * v.y + r.z * v.z);
}
vec3 back(vec3 v, vec4 r){
  v = vec3(v.x, r.z * v.y + r.w * v.z, -r.w * v.y + r.z * v.z);
  return vec3(r.x * v.x + r.y * v.z, v.y, -r.y * v.x + r.x * v.z);
}
/** The machine: a handful of boxes inside one ball. */
int machine(vec3 ro, vec3 rd, inout float far, out vec3 n){
  vec3 o = ro - uBall.xyz;
  float b = dot(o, rd), c = dot(o, o) - uBall.w * uBall.w;
  n = vec3(0);
  if (b * b < c || (c > 0. && b > 0.)) return -1;
  int which = -1;
  for (int i = 0; i < uBoxes; i++) {
    vec3 p = into(ro - uC[i].xyz, uR[i]), d = into(rd, uR[i]);
    vec3 inv = 1. / (abs(d) + 1e-7) * sign(d + 1e-9);
    vec3 k = abs(inv) * uH[i].xyz, a = -p * inv - k, z = -p * inv + k;
    float t = max(a.x, max(a.y, a.z)), e = min(z.x, min(z.y, z.z));
    if (t > e || t < 0. || t > far) continue;
    far = t; which = i;
    n = back(-sign(d) * step(a.yzx, a.xyz) * step(a.zxy, a.xyz), uR[i]);
  }
  return which;
}

float shade(vec3 p, vec3 n){
  float d, f = 90.; vec3 q; ivec3 c; int m;
  if (machine(p, SUN, f, q) >= 0) return 0.;
  return walk(p, SUN, .02, 150., 90, false, d, q, c, m) ? 0. : 1.;
}
/** How much sky a place sees, from how full its surroundings are. */
float room(vec3 p, vec3 n){
  float a = texture(uFour, (p + n * 2.4) / N).r;
  float b = texture(uFour, (p + n * 6. + vec3(0, 2, 0)) / N).r;
  float c = texture(uSixteen, (p + n * 11. + vec3(0, 8, 0)) / N).r;
  return clamp(1.15 - a * .5 - b * .4 - c * .45, .12, 1.);
}

void main(){
  vec2 uv = (gl_FragCoord.xy * 2. - uSize) / uSize.y;
  vec3 rd = normalize(uAhead * 1.55 + uRight * uv.x + uUp * uv.y);
  vec3 ro = uEye;

  // Step up to the block, if we stand outside.
  vec3 inv = 1. / (abs(rd) + 1e-7) * sign(rd + 1e-9);
  vec3 a = (vec3(0) - ro) * inv, z = (N - ro) * inv;
  vec3 lo = min(a, z), hi = max(a, z);
  float near = max(max(lo.x, max(lo.y, lo.z)), 0.);
  float end = min(hi.x, min(hi.y, hi.z));
  vec3 col = sky(rd);
  float far = 2000.;
  vec3 bn; int box = machine(ro, rd, far, bn);
  float dist = far;
  float t, tw = -1.; vec3 n, face = vec3(0); ivec3 c; int m; bool got = false;
  bool cut = false;
  if (end > near) {
    face = near == lo.x ? vec3(-sign(rd.x), 0, 0) : near == lo.y ? vec3(0, -sign(rd.y), 0) : vec3(0, 0, -sign(rd.z));
    float from = near + .002;
    if (uCut > from) { from = uCut; face = -rd; cut = true; }
    got = walk(ro, rd, from, min(end, far), 330, true, t, n, c, m);
    if (got && t < from + .001) n = face; else cut = false;
    if (got && m == 5) {
      tw = t;
      vec3 wn = n;
      got = walk(ro, rd, t + .002, min(end, far), 90, false, t, n, c, m);
      if (!got) { t = min(end, far); }
      face = wn;
    }
  }
  if (box >= 0 && (!got || far < t)) {
    vec3 p = ro + rd * far + bn * .04;
    vec3 k = uK[box].rgb;
    float s = max(dot(bn, SUN), 0.);
    if (s > 0.) s *= shade(p, bn);
    col = k * (vec3(1.6, 1.02, .58) * s * 1.7 + mix(vec3(.28, .2, .2), vec3(.34, .46, .74), bn.y * .5 + .5) * room(p, bn));
    vec3 h = normalize(SUN - rd);
    col += vec3(1., .85, .65) * pow(max(dot(bn, h), 0.), 40.) * s * .7;
    // Cut open, it lies under the lamp of whoever looks at it.
    if (uCut > 0.) col += k * (.3 + .8 * max(dot(bn, -rd), 0.));
    col += k * uK[box].w;
    dist = far;
  } else if (got) {
    vec3 p = ro + rd * t;
    // A ray that slipped in along an edge still belongs to the floor.
    if (n.y == 0. && !cut) {
      ivec3 beside = c + ivec3(n);
      if (texelFetch(uFour, beside >> 2, 0).r > 0. && texelFetch(uCells, beside, 0).r > .003) n = vec3(0, 1, 0);
    }
    vec3 base = stuff(m, vec3(c), n);
    vec3 q = p + n * .03;
    if (cut) {
      // The cut face glows a little, like a slide under a microscope.
      col = base * (.75 + .3 * room(p + rd * 2., rd));
    } else {
      float s = max(dot(n, SUN), 0.);
      if (s > 0.) s *= shade(q, n);
      float o = room(q, n);
      // A hair of light on every edge near you, so size can be read.
      vec3 f = abs(fract(p) - .5) * (1. - abs(n));
      float edge = smoothstep(.40, .5, max(f.x, max(f.y, f.z))) * smoothstep(70., 20., t);
      base *= 1. - edge * .13;
      vec3 amb = mix(vec3(.30, .21, .20), vec3(.33, .46, .76), n.y * .5 + .5) * o;
      col = base * (vec3(1.6, 1.02, .58) * s * 1.75 + amb);
      // The machine carries lamps. Below ground they are all there is.
      vec3 l = uBall.xyz + vec3(0, 4, 0) - q; float r = dot(l, l);
      col += base * vec3(1., .74, .44) * max(dot(n, normalize(l)), 0.) * 150. / (r + 40.) * (1.1 - o) * .9;
      if (m == 8) {
        vec3 r2 = reflect(rd, n);
        float fr = .25 + .75 * pow(1. - max(dot(-rd, n), 0.), 4.);
        col = mix(col, sky(vec3(r2.x, abs(r2.y), r2.z)) * (.35 + .65 * o), fr);
        if (hash(vec3(c / 3)) > .8) col += vec3(.8, .42, .14) * .4;
      }
    }
    dist = t;
  }
  if (tw >= 0. && tw < dist + .01) {
    float deep = 1. - exp(-(dist - tw) * .22);
    vec3 p = ro + rd * tw;
    col = mix(col * vec3(.62, .86, .9), vec3(.03, .19, .24), deep);
    vec3 wn = face;
    if (face.y > .5) {
      vec2 w = p.xz * .35;
      wn = normalize(vec3(noise(w + uTime * .7) - noise(w + 9. - uTime * .5), 7.5, noise(w.yx + 5. + uTime * .6) - noise(w.yx - uTime * .55)));
      float s = shade(p + vec3(0, .05, 0), face);
      vec3 r = reflect(rd, wn);
      float fr = .06 + .94 * pow(1. - max(dot(-rd, wn), 0.), 5.);
      col = mix(col, sky(vec3(r.x, abs(r.y), r.z)), fr * .85);
      col += vec3(1., .8, .55) * pow(max(dot(r, SUN), 0.), 220.) * s * 3.;
    }
    dist = tw;
  }
  if (dist < 1900.) {
    float fog = 1. - exp(-pow(max(dist - near - 60., 0.) * .0024, 1.5));
    vec3 h = normalize(vec3(rd.x, .06, rd.z));
    col = mix(col, sky(h), fog * .8);
  }
  col *= .84;
  col = (col * (2.51 * col + .03)) / (col * (2.43 * col + .59) + .14);
  col = pow(clamp(col, 0., 1.), vec3(1. / 2.2));
  col += (hash(vec3(gl_FragCoord.xy, uTime)) - .5) / 160.;
  color = vec4(col, 1.);
}`;

export interface View {
  eye: [number, number, number];
  right: [number, number, number];
  up: [number, number, number];
  ahead: [number, number, number];
  /** Nothing nearer than this is drawn: the world is cut open there. */
  cut: number;
  time: number;
}
/** How far the picture plane stands away. The overlay uses the same lens. */
export const LENS = 1.55;

export function createLight(canvas: HTMLCanvasElement, earth: Earth) {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    depth: false,
    powerPreference: "high-performance",
  });
  if (!gl) throw new Error("This browser has no WebGL 2.");
  const made: WebGLTexture[] = [];
  const program = gl.createProgram()!;
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, VERT],
    [gl.FRAGMENT_SHADER, FRAG],
  ] as const) {
    const s = gl.createShader(kind)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(program, s);
    gl.deleteShader(s);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  const names = new Map<string, WebGLUniformLocation | null>();
  const u = (name: string) => {
    if (!names.has(name)) names.set(name, gl.getUniformLocation(program, name));
    return names.get(name)!;
  };
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const texture = (
    unit: number,
    w: number,
    h: number,
    d: number,
    soft: boolean,
  ) => {
    const t = gl.createTexture()!;
    made.push(t);
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8, w, h, d);
    const how = soft ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, how);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, how);
    for (const side of [
      gl.TEXTURE_WRAP_S,
      gl.TEXTURE_WRAP_T,
      gl.TEXTURE_WRAP_R,
    ])
      gl.texParameteri(gl.TEXTURE_3D, side, gl.CLAMP_TO_EDGE);
  };
  texture(0, NX, NY, NZ, false);
  // How full the blocks of 4 and 16 cells are. Zero means: leap over it.
  const fx = NX / 4;
  const fy = NY / 4;
  const fz = NZ / 4;
  const four = new Uint8Array(fx * fy * fz);
  const sx = NX / 16;
  const sy = NY / 16;
  const sz = NZ / 16;
  const sixteen = new Uint8Array(sx * sy * sz);
  texture(1, fx, fy, fz, true);
  texture(2, sx, sy, sz, true);

  function count(x: number, y: number, z: number) {
    let n = 0;
    for (let c = 0; c < 4; c++)
      for (let b = 0; b < 4; b++) {
        const i = x * 4 + NX * (y * 4 + b + NY * (z * 4 + c));
        for (let a = 0; a < 4; a++) if (earth.cells[i + a]) n++;
      }
    four[x + fx * (y + fy * z)] = n && Math.max(1, (n * 255) >> 6);
  }
  function sum(x: number, y: number, z: number) {
    let n = 0;
    for (let c = 0; c < 4; c++)
      for (let b = 0; b < 4; b++)
        for (let a = 0; a < 4; a++)
          n += four[x * 4 + a + fx * (y * 4 + b + fy * (z * 4 + c))];
    sixteen[x + sx * (y + sy * z)] = n && Math.max(1, n >> 6);
  }
  function send(
    unit: number,
    data: Uint8Array,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    size: number,
  ) {
    gl!.activeTexture(gl!.TEXTURE0 + unit);
    gl!.pixelStorei(gl!.UNPACK_ROW_LENGTH, w);
    gl!.pixelStorei(gl!.UNPACK_IMAGE_HEIGHT, h);
    gl!.texSubImage3D(
      gl!.TEXTURE_3D,
      0,
      x,
      y,
      z,
      size,
      size,
      size,
      gl!.RED,
      gl!.UNSIGNED_BYTE,
      data,
      x + w * (y + h * z),
    );
  }
  function whole(
    unit: number,
    data: Uint8Array,
    w: number,
    h: number,
    d: number,
  ) {
    gl!.activeTexture(gl!.TEXTURE0 + unit);
    gl!.pixelStorei(gl!.UNPACK_ROW_LENGTH, 0);
    gl!.pixelStorei(gl!.UNPACK_IMAGE_HEIGHT, 0);
    gl!.texSubImage3D(
      gl!.TEXTURE_3D,
      0,
      0,
      0,
      0,
      w,
      h,
      d,
      gl!.RED,
      gl!.UNSIGNED_BYTE,
      data,
    );
  }

  /** Sends what changed. A landslide may take a few pictures to arrive. */
  function refresh() {
    const { dirty } = earth;
    if (!dirty.size) return;
    if (dirty.size > 2500) {
      dirty.clear();
      for (let z = 0; z < fz; z++)
        for (let y = 0; y < fy; y++)
          for (let x = 0; x < fx; x++) count(x, y, z);
      for (let z = 0; z < sz; z++)
        for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) sum(x, y, z);
      whole(0, earth.cells, NX, NY, NZ);
      whole(1, four, fx, fy, fz);
      whole(2, sixteen, sx, sy, sz);
      return;
    }
    const big = new Set<number>();
    let n = 0;
    dirty.forEach((id) => {
      if (n++ >= 420) return;
      dirty.delete(id);
      const x = id % BX;
      const y = Math.floor(id / BX) % BY;
      const z = Math.floor(id / (BX * BY));
      send(0, earth.cells, NX, NY, x * B, y * B, z * B, B);
      for (let i = 0; i < 8; i++)
        count(x * 2 + (i & 1), y * 2 + ((i >> 1) & 1), z * 2 + (i >> 2));
      send(1, four, fx, fy, x * 2, y * 2, z * 2, 2);
      big.add((x >> 1) + sx * ((y >> 1) + sy * (z >> 1)));
    });
    big.forEach((id) =>
      sum(id % sx, Math.floor(id / sx) % sy, Math.floor(id / (sx * sy))),
    );
    whole(2, sixteen, sx, sy, sz);
  }

  const c = new Float32Array(MOST * 4);
  const h = new Float32Array(MOST * 4);
  const r = new Float32Array(MOST * 4);
  const k = new Float32Array(MOST * 4);

  return {
    /** Has the graphics card finished translating the shader? */
    ready() {
      const how = gl.getExtension("KHR_parallel_shader_compile");
      if (how && !gl.getProgramParameter(program, how.COMPLETION_STATUS_KHR))
        return false;
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw new Error(
          gl.getProgramInfoLog(program) ||
            (gl.getAttachedShaders(program) ?? [])
              .map((s) => gl.getShaderInfoLog(s))
              .join("\n") ||
            "The graphics card gave up. Reload to try again.",
        );
      return true;
    },
    draw(v: View, list: Box[]) {
      refresh();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1i(u("uCells"), 0);
      gl.uniform1i(u("uFour"), 1);
      gl.uniform1i(u("uSixteen"), 2);
      gl.uniform2f(u("uSize"), canvas.width, canvas.height);
      gl.uniform3fv(u("uEye"), v.eye);
      gl.uniform3fv(u("uRight"), v.right);
      gl.uniform3fv(u("uUp"), v.up);
      gl.uniform3fv(u("uAhead"), v.ahead);
      gl.uniform1f(u("uTime"), v.time);
      gl.uniform1f(u("uCut"), v.cut);
      const n = Math.min(MOST, list.length);
      const mid = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        const b = list[i];
        c.set([b[0], b[1], b[2], 0], i * 4);
        h.set([b[3], b[4], b[5], 0], i * 4);
        r.set(
          [Math.cos(b[6]), Math.sin(b[6]), Math.cos(b[7]), Math.sin(b[7])],
          i * 4,
        );
        k.set([b[8], b[9], b[10], b[11]], i * 4);
        for (let q = 0; q < 3; q++) mid[q] += b[q] / n;
      }
      let ball = 0;
      for (let i = 0; i < n; i++) {
        const b = list[i];
        ball = Math.max(
          ball,
          Math.hypot(b[0] - mid[0], b[1] - mid[1], b[2] - mid[2]) +
            Math.hypot(b[3], b[4], b[5]),
        );
      }
      gl.uniform4f(u("uBall"), mid[0], mid[1], mid[2], ball);
      gl.uniform1i(u("uBoxes"), n);
      gl.uniform4fv(u("uC[0]"), c);
      gl.uniform4fv(u("uH[0]"), h);
      gl.uniform4fv(u("uR[0]"), r);
      gl.uniform4fv(u("uK[0]"), k);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    free() {
      made.forEach((t) => gl.deleteTexture(t));
      gl.deleteProgram(program);
    },
  };
}
export type Light = ReturnType<typeof createLight>;
