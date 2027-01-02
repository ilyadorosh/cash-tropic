import {
  at,
  B,
  BX,
  BY,
  type Earth,
  HOT,
  keyOf,
  LAMP,
  NX,
  NY,
  NZ,
  P,
  PANES,
  PX,
  STONE,
  WINDOW,
} from "./matter";
import type { Box } from "./machines";

/**
 * Draws the whole world with one shader: every pixel sends a ray through the
 * cells. There are no triangles, so digging a mountain away costs no more to
 * draw than leaving it. Slower screens get fewer pixels, never less world.
 */
/** Machines, cars and people in one picture, and all their parts together. */
export const CROWD = 34;
const PARTS = 300;
const CLOUDS = 7;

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
/** What stands between you and the eye is glass. How far away you are, how wide
 * you see around yourself, where your feet are, and 1 with the eye in a wall. */
uniform vec4 uSee, uAim;
uniform vec3 uLamp;
uniform highp sampler2D uThings;
uniform int uCrowd;
uniform vec4 uDust[${CLOUDS}];
uniform float uThick[${CLOUDS}];
/** Dust is brown, steam is white. */
uniform float uSteam[${CLOUDS}];
/** 0 in the evening sun, 1 in the middle of the night. */
uniform float uNight;
/** How much of the lamps is on. */
uniform float uLit;
/** How much light the lamps around here give. */
uniform sampler3D uGlow;
/** Where the land goes on beyond its edge, or 0. */
uniform float uPlain;
/** From where to where the land is unpacked. */
uniform vec3 uLow, uHigh;
/** Where the round of the ring begins that you are in, however far away. */
uniform ivec3 uRound;
/** Where this land lies in the whole world, so that no pattern ever jumps. */
uniform vec3 uHome;
uniform vec4 uRing;
uniform float uBow;
uniform vec4 uRail;
uniform float uBend;
/** The headlights: where they point, and how bright. */
uniform vec4 uBeam;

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

/** The night: a moon, stars, and a last bit of blue where the sun went down. */
vec3 dark(vec3 d){
  float up = max(d.y, 0.);
  vec3 c = mix(vec3(.050, .062, .115), vec3(.008, .014, .042), smoothstep(-.02, .55, up));
  c += vec3(.16, .09, .07) * smoothstep(.30, .0, up) * smoothstep(-.2, 1., dot(normalize(d.xz + 1e-4), normalize(SUN.xz))) * .8;
  float s = max(dot(d, SUN), 0.);
  c += vec3(.55, .66, .9) * (smoothstep(.99955, .99975, s) * 2.6 + pow(s, 240.) * .22 + pow(s, 14.) * .04);
  if (d.y > .02) {
    vec3 q = d * 190.;
    vec3 i = floor(q);
    float h = hash(i);
    float on = smoothstep(.42, .1, length(fract(q) - .5));
    c += vec3(.8, .88, 1.) * on * step(.986, h) * fract(h * 991.) * (.7 + .3 * sin(uTime * 2. + h * 900.)) * smoothstep(.02, .25, d.y);
  }
  return c * smoothstep(-.9, .05, d.y);
}
vec3 dusk(vec3 d){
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

vec3 sky(vec3 d){
  if (uNight <= 0.) return dusk(d);
  if (uNight >= 1.) return dark(d);
  return mix(dusk(d), dark(d), uNight);
}

/** The land lies in a ring, and so does this texture. */
ivec3 ringed(ivec3 c){
  const ivec3 M = ivec3(N);
  c -= uRound;
  c.x += c.x < 0 ? M.x : c.x >= M.x ? -M.x : 0;
  c.z += c.z < 0 ? M.z : c.z >= M.z ? -M.z : 0;
  return c;
}
/** Something soft around a place: how full it is there, or how bright. */
float soft(sampler3D s, vec3 p, float half1){
  return texture(s, clamp(p, uLow + half1, uHigh - half1) / N).r;
}
int cell(ivec3 c){
  if (any(lessThan(c, ivec3(uLow))) || any(greaterThanEqual(c, ivec3(uHigh)))) return 0;
  return int(texelFetch(uCells, ringed(c), 0).r * 255. + .5);
}
/**
 * How far a point on the ground is from the line that runs through its cell.
 * Lines and rails join up with whatever is next to them, around corners too.
 */
vec2 along(int m, vec3 at, vec2 f){
  ivec3 c = ivec3(at);
  const ivec2 W[4] = ivec2[4](ivec2(1, 0), ivec2(0, 1), ivec2(-1, 0), ivec2(0, -1));
  bool on[4]; int n = 0;
  for (int i = 0; i < 4; i++) {
    on[i] = cell(c + ivec3(W[i].x, 0, W[i].y)) == m || cell(c + ivec3(W[i].x, 1, W[i].y)) == m || cell(c + ivec3(W[i].x, -1, W[i].y)) == m;
    if (on[i]) n++;
  }
  // The end of a dash goes on the way its middle does, or it would be a hook.
  if (m == 30 && n == 1) for (int i = 0; i < 4; i++) for (int j = 1; j < 4; j += 2) {
    ivec2 w = W[i] + W[(i + j) % 4];
    if (n == 1 && on[i] && cell(c + ivec3(w.x, 0, w.y)) == m) { on[(i + j + 2) % 4] = true; n = 2; }
  }
  vec2 q = f - .5, best = vec2(9.);
  for (int i = 0; i < 4; i++) for (int j = i + 1; j < 4; j++) {
    if (n > 1 && !(on[i] && on[j])) continue;
    if (n < 2 && !(j == i + 2 && (n == 0 ? i == 0 : on[i] || on[j]))) continue;
    vec2 a = vec2(W[i]) * .5, d = normalize(vec2(W[j]) * .5 - a);
    vec2 r = vec2(dot(q - a, vec2(-d.y, d.x)), dot(q - a, d));
    if (abs(r.x) < abs(best.x)) best = r;
  }
  return best;
}
/** Patches of fields, as far as you can see. */
vec3 fields(vec2 p, float t){
  vec2 q = p / vec2(74., 46.);
  q.x += floor(q.y) * .37;
  vec2 i = floor(q), f = fract(q);
  float h = hash(vec3(i, 4.));
  vec3 c = h < .34 ? vec3(.13, .30, .06) : h < .58 ? vec3(.58, .42, .13) : h < .76 ? vec3(.24, .34, .08) : h < .9 ? vec3(.27, .17, .10) : vec3(.07, .17, .06);
  float line = h > .5 ? p.x : p.y;
  c *= 1. - .16 * step(.5, fract(line / 3.)) * smoothstep(420., 60., t);
  c *= .9 + .2 * noise(p * .11);
  vec2 e = min(f, 1. - f) * vec2(74., 46.);
  return mix(vec3(.08, .15, .05), c, smoothstep(.6, 1.6, min(e.x, e.y)));
}

/**
 * How far outside of the great ring road a point is, and how far along. In its
 * long curves the lines are drawn by this, not cell by cell.
 */
vec3 ring(vec2 p, vec4 r, float bow){
  vec2 q = p - r.xy, a = abs(q) - r.zw + bow;
  float d = length(max(a, 0.)) + min(max(a.x, a.y), 0.) - bow;
  bool bend = a.x > 0. && a.y > 0.;
  return vec3(d, bend ? atan(a.y, a.x) * bow : a.x > a.y ? q.y : q.x, bend);
}

bool railed(ivec3 c){
  return cell(c + ivec3(1, 0, 0)) == 31 || cell(c - ivec3(1, 0, 0)) == 31 || cell(c + ivec3(0, 0, 1)) == 31 || cell(c - ivec3(0, 0, 1)) == 31;
}
/** Two rails on their sleepers, on top of the gravel c. */
vec3 track(vec3 c, vec2 d, float close, float t){
  c = mix(c, vec3(.15, .095, .065), step(abs(d.x), .46) * step(.52, fract(d.y * 2.8)) * close);
  return mix(c, vec3(.62, .60, .60), smoothstep(.075, .04, abs(abs(d.x) - .31)) * smoothstep(300., 60., t));
}

/** Lines between stones: 0 on the line, 1 on the stone. */
float bricks(vec2 u, vec2 size, float line){
  u /= size; u.x += step(1., mod(u.y, 2.)) * .5;
  vec2 f = fract(u) * size;
  return step(line, f.x) * step(line, f.y);
}

/**
 * What a cell is made of. Far away it is one colour, near you it has bricks,
 * beams and windows, all drawn right here: no pictures are ever loaded.
 */
vec3 stuff(int m, vec3 here, vec3 n, vec3 spot, float t){
  vec3 cell = here + uHome, p = spot + uHome;
  float h = hash(cell);
  vec2 u = abs(n.y) > .5 ? p.xz : abs(n.x) > .5 ? p.zy : p.xy;
  vec2 f = fract(u);
  float close = smoothstep(75., 22., t);
  // Grain, in steps of a hand.
  float g = close * (hash(floor(p * 10. + n * .3)) - .5);
  if (m == 1) {
    // Layers, like pages.
    float l = cell.y + noise(cell.xz * .045) * 9.;
    vec3 c = mix(vec3(.30, .29, .31), vec3(.47, .43, .39), step(.5, fract(l / 9.)));
    c = mix(c, vec3(.56, .42, .30), step(.86, fract(l / 23.)));
    return c * (.86 + .22 * h + .2 * g);
  }
  if (m == 2) return mix(vec3(.30, .18, .10), vec3(.40, .25, .14), step(.6, fract(cell.y * .21 + noise(cell.xz * .1)))) * (.85 + .25 * h + .35 * g);
  if (m == 3) {
    if (n.y < .5) {
      vec3 e = vec3(.14, .23, .05) * (.8 + .3 * h);
      return mix(e, vec3(.33, .20, .11), close * step(f.y, .72 + .2 * hash(vec3(floor(u.x * 8.), cell.yz)))) * (1. + .35 * g);
    }
    // Where rails go round a corner, they lie on some of the grass next to it.
    if (uBend > 0.) {
      vec3 w = ring(spot.xz, uRail, uBend);
      if (w.z > 0. && abs(w.x) < .56 && railed(ivec3(here)))
        return track(vec3(.27, .235, .21) * (.82 + .3 * hash(floor(p * 7.)) * close), w.xy, close, t);
    }
    // Mown in stripes, like the middle of a stadium.
    float s = step(.5, fract((cell.x * .8 + cell.z * .6) / 22.));
    return mix(vec3(.10, .27, .05), vec3(.18, .40, .07), s) * (.88 + .2 * h + .55 * g);
  }
  if (m == 4) return mix(vec3(.46, .30, .17), vec3(.56, .39, .23), h) * (.95 + .35 * g);
  if (m == 6) return vec3(.64, .62, .59) * (.93 + .1 * h + .07 * g) * (1. - .1 * step(.75, fract(cell.y / 4.)));
  if (m == 7) return vec3(.70, .22, .10) * (.9 + .15 * h) * (1. - close * .35 * step(.8, length(fract(u * 3.) - .5) * -2. + 1.3));
  if (m == 8) return vec3(.16, .34, .42);
  if (m == 9 || m == 25) {
    // Tiles in rows, each a little different.
    vec2 w = u * vec2(4., 3.); w.x += step(1., mod(w.y, 2.)) * .5;
    float tile = hash(vec3(floor(w), cell.z)) * .35 * close + (1. - fract(w.y)) * .25 * close;
    vec3 c = m == 9 ? vec3(.60, .16, .08) : vec3(.20, .45, .37);
    return c * (.88 + .25 * h - tile + .3 * close);
  }
  if (m == 10) return vec3(.19, .11, .06) * (.85 + .3 * h + .5 * g);
  if (m == 11) return mix(vec3(.05, .20, .10), vec3(.12, .32, .10), h) * (1. + .9 * g);
  if (m == 12) {
    vec3 c = vec3(.36, .33, .30) * (.92 + .14 * h);
    if (close <= 0.) return c;
    vec2 w = u * 7.; w.x += step(1., mod(w.y, 2.)) * .5;
    float r = length(fract(w) - .5);
    return c * mix(1., (.78 + .3 * smoothstep(.56, .36, r)) * (.86 + .28 * hash(vec3(floor(w), 3.))), close);
  }
  if (m == 13) {
    float b = hash(floor(p * 3.) + 7.);
    return mix(vec3(.50, .44, .39), b > .6 ? vec3(.52, .24, .16) : vec3(.62, .58, .52), .3 + .5 * close * step(.3, b)) * (.8 + .3 * h);
  }
  if (m == 14) {
    // Red sandstone.
    vec3 c = mix(vec3(.55, .37, .29), vec3(.63, .46, .36), h);
    float k = hash(vec3(floor(u / vec2(.62, .34)), 1.));
    return c * mix(1., (.88 + .2 * k) * mix(.72, 1., bricks(u, vec2(.62, .34), .03)), close);
  }
  if (m == 26) return mix(vec3(.34, .32, .30), vec3(1., .72, .36), uLit);
  if (m == 27) return vec3(.09, .22, .52) * (.9 + .16 * h) * mix(1., .72 + .28 * bricks(u, vec2(1., .5), .05), close);
  if (m >= 28 && m <= 30) {
    vec3 c = vec3(.115, .115, .125) * (.9 + .12 * h + .35 * g);
    if (n.y < .5) return c;
    if (uBow > 0.) {
      vec3 w = ring(spot.xz, uRing, uBow); float d = abs(w.x);
      if (d < 7. && (m != 29 || abs(d - 3.) < 1.6)) {
        float line = min(abs(d - 5.8), min(abs(d - 1.8), abs(d - 3.8) + step(2., mod(w.y, 7.))));
        // Far away they are wider and paler, or they would flicker.
        float wide = .09 + t * .0011;
        return mix(c, vec3(.80, .79, .75), smoothstep(wide + .03, wide - .02, line) * min(1., .15 / wide) * smoothstep(420., 90., t));
      }
    }
    if (m == 28) return c;
    float d = abs(along(m, here, f).x);
    bool gap = m == 29 && mod(cell.x + cell.z, 6.) > 2.;
    return gap ? c : mix(c, vec3(.80, .79, .75), smoothstep(.11, .07, d) * smoothstep(420., 90., t));
  }
  if (m == 31) {
    vec3 c = vec3(.27, .235, .21) * (.72 + .3 * hash(floor(p * 7.)) * close + .2 * h);
    if (n.y < .5) return c;
    vec2 d;
    vec3 w = ring(spot.xz, uRail, uBend);
    if (uBend > 0. && w.z > 0. && abs(w.x) < 1.6) d = w.xy;
    else d = along(m, here, f);
    return track(c, d, close, t);
  }
  if (m == 32) {
    float k = hash(vec3(floor(p.xz * 9.), 1.));
    return vec3(.62, .44, .13) * (.80 + .16 * h + .34 * (k - .4) * close) * (n.y > .5 ? 1. - .22 * step(.86, fract(p.x / 6.)) : .75 + .3 * f.y);
  }
  if (m == 33) return vec3(.29, .18, .105) * (.72 + .5 * smoothstep(0., .5, abs(fract(p.z * 1.5) - .5)) * (.4 + .6 * close) + .15 * h + .3 * g);
  if (m == 34 || m == 35) {
    vec2 z = vec2(.5, .25);
    float k = hash(vec3(floor(u / z), 2.));
    vec3 c = mix(vec3(.36, .105, .065), vec3(.47, .17, .10), h * .5 + k * .5 * close) * mix(.92, .72 + .28 * bricks(u, z, .035), close);
    if (m == 34 || abs(n.y) > .5) return c;
    // Tall windows with many small panes, as in every old factory.
    float mid = smoothstep(210., 80., t);
    float pane = step(abs(f.x - .5), .36);
    vec2 w = abs(fract(vec2(f.x * 4.2 - .1, f.y * 3.)) - .5);
    bool lit = uNight > .5 ? hash(floor(cell / vec3(3., 6., 3.)) + 3.) > .3 : hash(floor(cell / vec3(3., 6., 3.)) + 3.) > .72;
    vec3 glass = lit ? mix(vec3(.2, .22, .24), vec3(1.5, .92, .42), uLit) : vec3(.10, .15, .19);
    return mix(c, mix(vec3(.07, .08, .09), glass, step(max(w.x, w.y), .43)), pane * mid);
  }
  if (m == 36) return vec3(.60, .64, .68) * (.93 + .06 * h) * mix(1., .80 + .30 * abs(fract((abs(n.y) > .5 ? u.x : u.x) * 4.) * 2. - 1.), close);
  if (m == 37) return mix(vec3(1., .30, .04), vec3(1.5, .72, .16), noise(p.xz * 2.4 + uTime * .5 + p.y));
  if (m == 38) {
    // Long boards, and every one of them from another tree.
    float b = floor(p.z / 9.), along = p.x + 47. * hash(vec3(b, 5., 1.));
    float k = hash(vec3(b, floor(along / 58.), 2.));
    vec3 c = mix(vec3(.44, .27, .14), vec3(.58, .38, .21), k) * (.93 + .1 * noise(vec2(along * .16, p.z * 1.7 + k * 40.)) + .10 * g);
    float seam = min(abs(fract(p.z / 9. + .5) - .5) * 9., abs(fract(along / 58. + .5) - .5) * 58.);
    return c * mix(.55, 1., smoothstep(.06, .16, seam + t * .002));
  }
  if (m == 39) return vec3(.88, .87, .84) * (.97 + .03 * h);
  if (m == 40) return vec3(.045, .048, .058) * (.9 + .2 * h);
  if (m == 41) return vec3(.62, .06, .045) * (.95 + .08 * h);
  if (m == 42) return mix(vec3(.075, .042, .024), vec3(.15, .088, .048), noise(u * 1.7 + cell.z)) * (.8 + .3 * h + .5 * g);
  if (m >= 43) {
    // What grows: carrot, beet, skin, what is inside, stem, petal, tomato, purple, seed.
    vec3 c = m == 43 ? vec3(.62, .15, .010) : m == 44 ? vec3(.105, .004, .022) : m == 45 ? vec3(.25, .145, .065) : m == 46 ? vec3(.52, .46, .33) : m == 47 ? vec3(.15, .31, .035) : m == 48 ? vec3(.78, .38, .012) : m == 49 ? vec3(.48, .022, .010) : m == 50 ? vec3(.150, .016, .082) : vec3(.045, .026, .016);
    return c * (.90 + .16 * h + .30 * g);
  }
  bool window = m >= 20;
  int kind = window ? m - 20 : m - 15;
  vec3 wall = kind == 0 ? vec3(.80, .73, .58) : kind == 1 ? vec3(.80, .55, .25) : kind == 2 ? vec3(.72, .40, .33) : kind == 3 ? vec3(.50, .58, .42) : vec3(.84, .80, .70);
  wall *= .95 + .06 * h + .05 * g;
  float mid = smoothstep(170., 60., t);
  if (kind == 4 && abs(n.y) < .5) {
    // Oak, tarred black, and every second field has a brace.
    float beam = max(step(f.x, .15), step(f.y, .16));
    float slant = hash(cell + 5.) > .5 ? f.x - f.y : f.x + f.y - 1.;
    if (!window && hash(cell + 2.) > .4) beam = max(beam, step(abs(slant), .10));
    wall = mix(wall, vec3(.17, .09, .06), mix(.28, beam, mid));
  }
  if (abs(n.y) > .5) return kind == 4 ? vec3(.36, .23, .13) * (.8 + .3 * step(.06, fract(u.x * 4.)) + .2 * g) : wall;
  if (!window) return wall;
  vec2 w = abs(f - vec2(.5, .52));
  float pane = step(w.x, .23) * step(w.y, .34);
  float bars = max(step(w.x, .025), step(abs(f.y - .62), .025));
  float shut = step(.25, w.x) * step(w.x, .43) * step(w.y, .36);
  bool lit = hash(cell + 11.) > .62;
  vec3 c = mix(wall, kind == 2 ? vec3(.80, .74, .62) : vec3(.20, .30, .22), shut * step(.06, fract(f.y * 7.)));
  c = mix(c, vec3(.88, .84, .76), step(w.x, .27) * step(w.y, .38));
  if (uNight > .5) lit = hash(cell + 11.) > .45;
  c = mix(c, lit ? mix(vec3(.07, .10, .14), vec3(1.5, .82, .32), uLit) : vec3(.07, .10, .14), pane * (1. - bars));
  return mix(wall * .68, c, mid);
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
    if (any(lessThan(p, uLow)) || any(greaterThanEqual(p, uHigh))) return false;
    ivec3 c = ringed(ivec3(floor(p)));
    float size;
    if (texelFetch(uSixteen, c >> 4, 0).r == 0.) size = 16.;
    else if (texelFetch(uFour, c >> 2, 0).r == 0.) size = 4.;
    else {
      m = int(texelFetch(uCells, c, 0).r * 255. + .5);
      if (m != 0 && (m != 5 || wet)) { hit = t; at = ivec3(floor(p)); return true; }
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
vec4 thing(int row, int i){ return texelFetch(uThings, ivec2(i, row), 0); }
/** Machines and people: each is a handful of boxes inside one ball. */
int machine(vec3 ro, vec3 rd, inout float far, out vec3 n){
  n = vec3(0);
  int which = -1;
  for (int g = 0; g < uCrowd; g++) {
    vec4 ball = thing(g, 0);
    vec3 o = ro - ball.xyz;
    float b = dot(o, rd), c = dot(o, o) - ball.w * ball.w;
    if (b * b < c || (c > 0. && b > 0.) || -b - ball.w > far) continue;
    ivec2 part = ivec2(thing(g, 1).xy);
    for (int i = part.x; i < part.y; i++) {
      vec4 spot = thing(i, 0);
      if (spot.w > 0.) {
        vec3 q = ro - spot.xyz;
        float h = dot(q, rd), s = h * h - dot(q, q) + spot.w * spot.w;
        if (s < 0.) continue;
        s = -h - sqrt(s);
        if (s < 0. || s > far) continue;
        far = s; which = i; n = (q + rd * s) / spot.w;
        continue;
      }
      vec4 r = thing(i, 2);
      vec3 p = into(ro - spot.xyz, r), d = into(rd, r);
      if (spot.w < 0.) {
        // A wheel is round, and flat on both sides.
        float a = dot(d.yz, d.yz) + 1e-7, b = dot(p.yz, d.yz), w = b * b - a * (dot(p.yz, p.yz) - spot.w * spot.w);
        if (w < 0.) continue;
        w = sqrt(w);
        float x = 1. / (abs(d.x) + 1e-7) * sign(d.x + 1e-9), k = abs(x) * thing(i, 1).x;
        float in0 = -p.x * x - k, in1 = (-b - w) / a, t = max(in0, in1);
        if (t > min(-p.x * x + k, (-b + w) / a) || t < 0. || t > far) continue;
        far = t; which = i;
        n = back(in1 > in0 ? vec3(0, (p + d * t).yz / -spot.w) : vec3(-sign(d.x), 0, 0), r);
        continue;
      }
      vec3 inv = 1. / (abs(d) + 1e-7) * sign(d + 1e-9);
      vec3 k = abs(inv) * thing(i, 1).xyz, a = -p * inv - k, z = -p * inv + k;
      float t = max(a.x, max(a.y, a.z)), e = min(z.x, min(z.y, z.z));
      if (t > e || t < 0. || t > far) continue;
      far = t; which = i;
      n = back(-sign(d) * step(a.yzx, a.xyz) * step(a.zxy, a.xyz), r);
    }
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
  float a = soft(uFour, p + n * 2.4, 2.);
  float b = soft(uFour, p + n * 6. + vec3(0, 2, 0), 2.);
  float c = soft(uSixteen, p + n * 11. + vec3(0, 8, 0), 8.);
  return clamp(1.15 - a * .5 - b * .4 - c * .45, .12, 1.);
}

/** The sun, or later the moon. */
vec3 sunlight(){ return mix(vec3(1.6, 1.02, .58) * 1.75, vec3(.20, .27, .46), uNight); }
vec3 skylight(float up){
  vec3 day = mix(vec3(.30, .21, .20), vec3(.33, .46, .76), up);
  return mix(day, mix(vec3(.018, .019, .034), vec3(.038, .053, .11), up), uNight);
}
/** All the lamps around, and your own headlights. o: how much sky there is. */
vec3 lamps(vec3 p, vec3 n, float o){
  float g = soft(uGlow, p + n * 1.5, 2.);
  // Right next to it the eye gets used to it.
  g *= g; g = g * 4.6 / (1. + 1.9 * g);
  vec3 c = vec3(1., .62, .27) * g * uLit * max(uNight, clamp(1.15 - o, 0., .5));
  if (uBeam.w > 0.) {
    vec3 l = p - uLamp; float r = length(l); l /= r + .001;
    float cone = smoothstep(.80, .97, dot(l, uBeam.xyz));
    c += vec3(1., .88, .66) * cone * uBeam.w * max(dot(n, -l) + .25, 0.) * 900. / (r * r + 260.) * smoothstep(110., 30., r);
  }
  return c;
}

/** The sun, the sky, the lamps around, and the one on your machine. */
vec3 lighted(vec3 base, vec3 q, vec3 n){
  float s = max(dot(n, SUN), 0.);
  if (s > 0.) s *= shade(q, n);
  float o = room(q, n);
  vec3 l = uLamp - q; float r = dot(l, l);
  return base * (sunlight() * s + skylight(n.y * .5 + .5) * o + lamps(q, n, o))
    + base * vec3(1., .74, .44) * max(dot(n, normalize(l)), 0.) * 150. / (r + 40.) * (1.1 - o) * mix(.9, .3, uNight);
}

void main(){
  vec2 uv = (gl_FragCoord.xy * 2. - uSize) / uSize.y;
  vec3 rd = normalize(uAhead * 1.55 + uRight * uv.x + uUp * uv.y);
  vec3 ro = uEye;

  // Step up to the block, if we stand outside.
  vec3 inv = 1. / (abs(rd) + 1e-7) * sign(rd + 1e-9);
  vec3 a = (uLow - ro) * inv, z = (uHigh - ro) * inv;
  vec3 lo = min(a, z), hi = max(a, z);
  float near = max(max(lo.x, max(lo.y, lo.z)), 0.);
  float end = min(hi.x, min(hi.y, hi.z));
  vec3 col = sky(rd);
  float far = 2000.;
  vec3 bn; int box = machine(ro, rd, far, bn);
  float dist = far;
  float t, tw = -1.; vec3 n, face = vec3(0); ivec3 c; int m; bool got = false;
  bool cut = false;
  float veil = 0.; vec3 glass = vec3(0);
  if (end > near) {
    face = near == lo.x ? vec3(-sign(rd.x), 0, 0) : near == lo.y ? vec3(0, -sign(rd.y), 0) : vec3(0, 0, -sign(rd.z));
    float from = near + .002;
    if (uCut > from) { from = uCut; face = -rd; cut = true; }
    got = walk(ro, rd, from, min(end, far), 330, true, t, n, c, m);
    if (got && t < from + .001) n = face; else cut = false;
    if (uSee.x > 0. && got && m != 5) {
      float along = dot(rd, uAim.xyz);
      // Up to the plane you stand in, but never through the floor before you.
      float to = along > .05 ? uSee.x / along : 0.;
      bool floored = rd.y < 0. && ro.y > uSee.z && (uSee.z - ro.y) / rd.y < to;
      if (floored) to = (uSee.z - ro.y) / rd.y;
      if (t < to - .01) {
        float aside = length(rd / along - uAim.xyz) * uAim.w;
        float open = max(uSee.w, 1. - smoothstep(uSee.y * .5, uSee.y, aside));
        if (open > 0.) {
          // Just inside a wall there is nothing to see of it.
          bool within = t < from + .02;
          if (!within) {
            glass = lighted(stuff(m, vec3(c), n, ro + rd * t, t), ro + rd * t + n * .03, n);
          }
          veil = within ? 1. - open : 1. - open * .84;
          got = walk(ro, rd, to, min(end, far), 330, true, t, n, c, m);
          cut = got && t < to + .001;
          if (cut) n = floored ? vec3(0, 1, 0) : -rd;
        }
      }
    }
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
    vec4 paint = thing(box, 3); vec3 k = paint.rgb;
    float ball = thing(box, 0).w, skin = ball > 0. ? thing(box, 1).y : 0.;
    if (ball < 0.) {
      // Grooves around a wheel, and holes in its rim, so you can see it turn.
      vec4 r = thing(box, 2);
      vec3 q = into(ro + rd * far - thing(box, 0).xyz, r);
      float a = atan(q.z, q.y), u = length(q.yz) / -ball, small = smoothstep(90., 30., far * .2 / -ball);
      if (abs(into(bn, r).x) < .5) k *= 1. - .4 * small * step(.52, fract(a * -thing(box, 1).z / 6.2832 + .25 * sign(q.x)));
      else if (u < .62) {
        k = dot(k, vec3(1)) < .5 ? vec3(.36, .37, .4) : k * .22;
        if (u > .2 && u < .5 && cos(a * 5.) > .25) k *= 1. - .7 * small;
      } else k *= .86;
    }
    if (ball > 0.) {
      // A line on one side of it, so you can see it roll.
      vec3 q = into(bn, thing(box, 2));
      if (skin >= 0.) k *= 1. - .8 * step(.86, q.y) * step(abs(q.x), .1);
      if (skin > 0.) k *= 1. - .2 * smoothstep(.34, .2, length(fract(q * 3.3 + .5) - .5)) * smoothstep(70., 25., far);
    }
    float s = max(dot(bn, SUN), 0.);
    if (s > 0.) s *= shade(p, bn);
    float o = room(p, bn);
    col = k * (sunlight() * s + skylight(bn.y * .5 + .5) * o + lamps(p, bn, o) + uNight * .03);
    vec3 h = normalize(SUN - rd);
    col += vec3(1., .85, .65) * pow(max(dot(bn, h), 0.), 40.) * s * mix(.7, .12, uNight);
    if (skin < 0.) {
      vec3 r = reflect(rd, bn);
      col += (k * .8 + .12) * sky(vec3(r.x, abs(r.y), r.z)) * o * (.35 + .65 * pow(1. - max(dot(bn, -rd), 0.), 3.));
    }
    // Cut open, it lies under the lamp of whoever looks at it.
    if (uCut > 0. || uSee.w > 0.) col += k * (.3 + .8 * max(dot(bn, -rd), 0.));
    col += k * paint.w;
    dist = far;
  } else if (got) {
    vec3 p = ro + rd * t;
    // A ray that slipped in along an edge still belongs to the floor.
    if (n.y == 0. && !cut) {
      ivec3 beside = ringed(c + ivec3(n));
      if (texelFetch(uFour, beside >> 2, 0).r > 0. && texelFetch(uCells, beside, 0).r > .003) n = vec3(0, 1, 0);
    }
    vec3 base = stuff(m, vec3(c), n, p, t);
    vec3 q = p + n * .03;
    if (cut) {
      // The cut face glows a little, like a slide under a microscope.
      col = base * (.75 + .3 * room(p + rd * 2., rd));
    } else {
      // A hair of light on every edge near you, so size can be read.
      vec3 f = abs(fract(p) - .5) * (1. - abs(n));
      float edge = smoothstep(.40, .5, max(f.x, max(f.y, f.z))) * smoothstep(70., 20., t);
      if (m < 12) base *= 1. - edge * .13;
      col = lighted(base, q, n);
      if (m == 26) col += base * 1.4 * uLit;
      if (m == 37) col += base * 1.7;
      if (m == 35 && base.r > .9) col += base * mix(.4, .9, uNight);
      // Lamps are on already behind some of the windows.
      if (m >= 20 && m < 25 && base.r > .9) col += base * mix(.5, .8, uNight);
      if (m == 8) {
        vec3 r2 = reflect(rd, n);
        float fr = .25 + .75 * pow(1. - max(dot(-rd, n), 0.), 4.);
        col = mix(col, sky(vec3(r2.x, abs(r2.y), r2.z)) * (.35 + .65 * room(q, n)), fr);
        if (hash(floor((vec3(c) + uHome) / 3.)) > .8 - .3 * uNight) col += vec3(.8, .42, .14) * .4 * uLit;
      }
    }
    dist = t;
  } else if (uPlain > 0. && rd.y < -.001 && ro.y > uPlain) {
    // Nothing in the way: the country goes on, field after field.
    float k = (uPlain - ro.y) / rd.y;
    vec3 p = ro + rd * k;
    if (any(lessThan(p.xz, uLow.xz)) || any(greaterThan(p.xz, uHigh.xz))) {
      col = fields(p.xz + uHome.xz, k) * (sunlight() * SUN.y + skylight(1.));
      dist = k;
      float haze = 1. - exp(-pow(max(k - 120., 0.) * .00125, 1.2));
      col = mix(col, sky(normalize(vec3(rd.x, .045, rd.z))), haze);
      dist = 1950.;
    }
  }
  if (tw >= 0. && tw < dist + .01) {
    float deep = 1. - exp(-(dist - tw) * .22);
    vec3 p = ro + rd * tw;
    col = mix(col * vec3(.62, .86, .9), mix(vec3(.03, .19, .24), vec3(.004, .017, .032), uNight), deep);
    vec3 wn = face;
    if (face.y > .5) {
      vec2 w = p.xz * .35;
      wn = normalize(vec3(noise(w + uTime * .7) - noise(w + 9. - uTime * .5), 7.5, noise(w.yx + 5. + uTime * .6) - noise(w.yx - uTime * .55)));
      float s = shade(p + vec3(0, .05, 0), face);
      vec3 r = reflect(rd, wn);
      float fr = .06 + .94 * pow(1. - max(dot(-rd, wn), 0.), 5.);
      col = mix(col, sky(vec3(r.x, abs(r.y), r.z)), fr * .85);
      col += vec3(1., .8, .55) * pow(max(dot(r, SUN), 0.), 220.) * s * mix(3., .5, uNight);
      // The lamps on the bank swim in the water.
      float g = soft(uGlow, p + vec3(r.x * 9., 5., r.z * 9.), 2.);
      col += vec3(1., .6, .25) * g * g * 1.4 * uLit * uNight;
    }
    dist = tw;
  }
  if (dist < 1900.) {
    float fog = 1. - exp(-pow(max(dist - near - 60., 0.) * .0024, 1.5));
    vec3 h = normalize(vec3(rd.x, .06, rd.z));
    col = mix(col, sky(h), fog * mix(.8, .55, uNight));
  }
  if (veil > 0.) col = mix(col, glass, veil);
  // Dust, where something came down.
  for (int i = 0; i < ${CLOUDS}; i++) {
    if (uThick[i] <= 0.) continue;
    vec3 o = ro - uDust[i].xyz;
    float b = dot(o, rd), c = dot(o, o) - uDust[i].w * uDust[i].w, q = b * b - c;
    if (q <= 0.) continue;
    q = sqrt(q);
    float in0 = max(-b - q, 0.), in1 = min(-b + q, dist);
    if (in1 <= in0) continue;
    vec3 p = ro + rd * (in0 + in1) * .5;
    float puff = .55 + .9 * noise(p.xz * .35 + p.y * .2 + float(i) * 7.);
    float a = 1. - exp(-uThick[i] * puff * (in1 - in0) / uDust[i].w * pow(q / uDust[i].w, 2.5));
    vec3 puffs = mix(vec3(.80, .62, .46), mix(vec3(.86, .74, .68), vec3(1.05, .97, .9), max(dot(normalize(p - uDust[i].xyz), SUN), 0.)), uSteam[i]);
    col = mix(col, puffs * mix(1., .07, uNight), a * mix(1., .8, uSteam[i]));
  }
  col *= .84;
  col = (col * (2.51 * col + .03)) / (col * (2.43 * col + .59) + .14);
  col = pow(clamp(col, 0., 1.), vec3(1. / 2.2));
  col += (hash(vec3(gl_FragCoord.xy, uTime)) - .5) / 160.;
  color = vec4(col, 1.);
}`;

export type Bend = [x: number, z: number, hx: number, hz: number, r: number];
export interface View {
  eye: [number, number, number];
  right: [number, number, number];
  up: [number, number, number];
  ahead: [number, number, number];
  /** Nothing nearer than this is drawn: the world is cut open there. */
  cut: number;
  /** The way to you, and what is on it turns to glass: see the shader. */
  see: [number, number, number, number];
  aim: [number, number, number, number];
  time: number;
  /** Where you are: you carry the light that shines below ground. */
  lamp: [number, number, number];
  dust: Array<{
    x: number;
    y: number;
    z: number;
    r: number;
    thick: number;
    steam?: number;
  }>;
  /** 0 in the evening, 1 at night, and how many lamps are on. */
  night: number;
  lit: number;
  /** Where your headlights point, and how bright they are. */
  beam: [number, number, number, number];
  /** How high the country beyond the edge lies, or 0 if there is none. */
  plain: number;
  /** How far this land is from the corner of the world. */
  home?: [x: number, z: number];
  /** A ring road: middle, half its size, and how round its corners are. */
  ring?: Bend;
  /** The same for the railway. */
  rail?: Bend;
}
/** How far the picture plane stands away. The overlay uses the same lens. */
export const LENS = 1.55;

/** A picture from here to there, in the evening, with nothing else going on. */
export function view(eye: View["eye"], at: View["eye"], time = 0): View {
  const [x, y, z] = eye.map((v, i) => at[i] - v);
  const far = Math.hypot(x, y, z) || 1;
  const flat = Math.hypot(x, z) || 1;
  const ahead: View["eye"] = [x / far, y / far, z / far];
  const right: View["eye"] = [-z / flat, 0, x / flat];
  const up: View["eye"] = [
    -right[2] * ahead[1],
    right[2] * ahead[0] - right[0] * ahead[2],
    right[0] * ahead[1],
  ];
  return {
    ...{ eye, right, up, ahead, time, cut: 0, lamp: at, dust: [] },
    ...{ see: [0, 0, 0, 0], aim: [0, 0, 0, 0], beam: [0, 0, 0, 0] },
    ...{ night: 0, lit: 0, plain: 0 },
  };
}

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
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.REPEAT);
  };
  texture(0, NX, NY, NZ, false);
  // One row for every thing and every part of it, four numbers in each field.
  const ROWS = CROWD + PARTS;
  const things = new Float32Array(ROWS * 16);
  const sheet = gl.createTexture()!;
  made.push(sheet);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, sheet);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 4, ROWS);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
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
  // How bright it is around the lamps: every block of 4 adds to its neighbours.
  texture(4, fx, fy, fz, true);
  const shines = new Uint8Array(fx * fy * fz);
  const sum4 = new Float32Array(fx * fy * fz);
  const glow = new Uint8Array(fx * fy * fz);
  /** Lights that are not made of cells, wherever they are in the land. */
  const more = new Map<number, number>();
  const block = (x: number, y: number, z: number) =>
    keyOf(Math.floor(x / 4), Math.floor(y / 4), Math.floor(z / 4));
  const FAR = 5;
  const FALL: Array<[number, number, number, number]> = [];
  for (let c = -FAR; c <= FAR; c++)
    for (let b = -FAR; b <= FAR; b++)
      for (let a = -FAR; a <= FAR; a++) {
        const d = Math.hypot(a, b, c);
        if (d < FAR + 0.5)
          FALL.push([a, b, c, (1 - d / (FAR + 0.5)) ** 2 / (1 + d * d * 0.35)]);
      }
  /** What one cell gives. A window is much less than a lamp. */
  const SHINE = new Uint8Array(256);
  SHINE[LAMP] = 40;
  SHINE[HOT] = 14;
  SHINE[PANES] = 2;
  for (let m = STONE + 1 + WINDOW; m <= STONE + WINDOW * 2; m++) SHINE[m] = 1;

  /** As far as the land is unpacked, in blocks of four, seen from a block. */
  const reach = (x: number, from: number, to: number, n: number) => {
    const here = (((x - from / 4) % n) + n) % n;
    return [-here, (to - from) / 4 - here];
  };
  function shine(x: number, y: number, z: number, now: number) {
    const i = x + fx * (y + fy * z);
    const more = now - shines[i];
    if (!more) return;
    shines[i] = now;
    const [a0, a1] = reach(x, earth.x0, earth.x1, fx);
    const [c0, c1] = reach(z, earth.z0, earth.z1, fz);
    // The land may end here. In a ring there is light on the other side, too.
    const ends = !earth.beyond;
    for (const [a, b, c, k] of FALL) {
      const q = y + b;
      if (q < 0 || q >= fy) continue;
      if (ends && (a < a0 || a >= a1 || c < c0 || c >= c1)) continue;
      const p = (x + a + fx) % fx;
      const r = (z + c + fz) % fz;
      if (r < glowFrom) glowFrom = r;
      if (r > glowTo) glowTo = r;
      const j = p + fx * (q + fy * r);
      sum4[j] += more * k;
      glow[j] = 255 * (1 - Math.exp(-Math.max(0, sum4[j]) / 62));
    }
  }

  /** Four cells at once. Most of them are air. */
  const quads = new Uint32Array(earth.cells.buffer);
  function count(x: number, y: number, z: number) {
    let n = 0;
    let hot = 0;
    for (let c = 0; c < 4; c++)
      for (let b = 0; b < 4; b++) {
        let q = quads[x + (NX >> 2) * (y * 4 + b + NY * (z * 4 + c))];
        for (; q; q >>>= 8) {
          if (!(q & 255)) continue;
          n++;
          hot += SHINE[q & 255];
        }
      }
    if (more.size) {
      const [a, , c] = earth.spot(x * 4 + NX * NY * z * 4);
      hot += more.get(block(a, y * 4, c)) ?? 0;
    }
    shine(x, y, z, Math.min(255, hot));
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
  /** The first and the last row of lamplight that changed. */
  let [glowFrom, glowTo] = [fz, -1];
  function send(
    unit: number,
    data: Uint8Array,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    size: number,
    tall = size,
    wide = size,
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
      wide,
      tall,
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

  /** The lamplight, as far as any of it changed. */
  function sendGlow() {
    if (glowTo >= glowFrom)
      send(4, glow, fx, fy, 0, 0, glowFrom, glowTo - glowFrom + 1, fy, fx);
    [glowFrom, glowTo] = [fz, -1];
  }
  /** A whole piece of land came in, from the ground to the sky. */
  function welcome(id: number) {
    const x = id % PX;
    const z = Math.floor(id / PX);
    send(0, earth.cells, NX, NY, x * P, 0, z * P, P, NY);
    for (let c = 0; c < P / 4; c++)
      for (let b = 0; b < fy; b++)
        for (let a = 0; a < P / 4; a++)
          count((x * P) / 4 + a, b, (z * P) / 4 + c);
    send(1, four, fx, fy, (x * P) / 4, 0, (z * P) / 4, P / 4, fy);
    for (let b = 0; b < sy; b++) sum(x, b, z);
    send(2, sixteen, sx, sy, x, 0, z, 1, sy);
  }

  /** Sends what changed. A landslide may take a few pictures to arrive. */
  function refresh() {
    const { dirty, came } = earth;
    if (dirty.size > 2500 || came.size > 300) {
      dirty.clear();
      came.clear();
      shines.fill(0);
      sum4.fill(0);
      glow.fill(0);
      for (let z = 0; z < fz; z++)
        for (let y = 0; y < fy; y++)
          for (let x = 0; x < fx; x++) count(x, y, z);
      for (let z = 0; z < sz; z++)
        for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) sum(x, y, z);
      whole(0, earth.cells, NX, NY, NZ);
      whole(1, four, fx, fy, fz);
      whole(2, sixteen, sx, sy, sz);
      whole(4, glow, fx, fy, fz);
      [glowFrom, glowTo] = [fz, -1];
      return;
    }
    came.forEach(welcome);
    came.clear();
    // A lantern may go on without any stone moving.
    if (!dirty.size) return sendGlow();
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
    sendGlow();
  }

  /** Packs the crowd. What doesn't fit any more stays at home. */
  function pack(crowd: Box[][]) {
    let row = CROWD;
    let n = 0;
    for (const list of crowd) {
      if (n === CROWD || row + list.length > ROWS) break;
      if (!list.length) continue;
      const mid = [0, 0, 0];
      for (const b of list)
        for (let q = 0; q < 3; q++) mid[q] += b[q] / list.length;
      let ball = 0;
      const from = row;
      for (const b of list) {
        ball = Math.max(
          ball,
          Math.hypot(b[0] - mid[0], b[1] - mid[1], b[2] - mid[2]) +
            Math.hypot(b[3], b[5] && b[4], Math.max(0, b[5])),
        );
        const round = b[5] ? (b[5] < 0 ? -b[4] : 0) : b[3];
        things.set(
          [
            ...[b[0], b[1], b[2], round, b[3], b[4], b[5], 0],
            ...[Math.cos(b[6]), Math.sin(b[6]), Math.cos(b[7]), Math.sin(b[7])],
            ...[b[8], b[9], b[10], b[11]],
          ],
          row++ * 16,
        );
      }
      things.set([mid[0], mid[1], mid[2], ball, from, row], n++ * 16);
    }
    gl!.activeTexture(gl!.TEXTURE3);
    gl!.pixelStorei(gl!.UNPACK_ROW_LENGTH, 0);
    gl!.pixelStorei(gl!.UNPACK_IMAGE_HEIGHT, 0);
    gl!.texSubImage2D(
      gl!.TEXTURE_2D,
      0,
      0,
      0,
      4,
      row,
      gl!.RGBA,
      gl!.FLOAT,
      things,
    );
    return n;
  }
  const dust = new Float32Array(CLOUDS * 4);
  const thick = new Float32Array(CLOUDS);
  const steam = new Float32Array(CLOUDS);

  const about = gl.getExtension("WEBGL_debug_renderer_info");
  return {
    /** What the graphics chip calls itself. */
    name: String(
      gl.getParameter(about ? about.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ??
        "",
    ),
    /** Something that shines, without being part of the land. */
    lamp(x: number, y: number, z: number, n: number) {
      more.set(block(x, y, z), n);
      if (!earth.holds(Math.floor(x), Math.floor(y), Math.floor(z))) return;
      const i = at(Math.floor(x), 0, Math.floor(z));
      count(
        Math.floor((i % NX) / 4),
        Math.floor(y / 4),
        Math.floor(i / (NX * NY * 4)),
      );
    },
    dark() {
      more.clear();
    },
    /** Has the graphics card finished translating the shader? */
    ready() {
      const how = gl.getExtension("KHR_parallel_shader_compile");
      if (how && !gl.getProgramParameter(program, how.COMPLETION_STATUS_KHR))
        return false;
      // Then it has nothing to say about the shader, either.
      if (gl.isContextLost())
        throw new Error("The graphics card stopped while it got ready.");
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
    draw(v: View, crowd: Box[][]) {
      refresh();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1i(u("uCells"), 0);
      gl.uniform1i(u("uFour"), 1);
      gl.uniform1i(u("uSixteen"), 2);
      gl.uniform1i(u("uThings"), 3);
      gl.uniform2f(u("uSize"), canvas.width, canvas.height);
      gl.uniform3fv(u("uEye"), v.eye);
      gl.uniform3fv(u("uRight"), v.right);
      gl.uniform3fv(u("uUp"), v.up);
      gl.uniform3fv(u("uAhead"), v.ahead);
      gl.uniform1f(u("uTime"), v.time);
      gl.uniform1f(u("uCut"), v.cut);
      gl.uniform4fv(u("uSee"), v.see);
      gl.uniform4fv(u("uAim"), v.aim);
      gl.uniform3fv(u("uLamp"), v.lamp);
      gl.uniform1i(u("uCrowd"), pack(crowd));
      thick.fill(0);
      v.dust.slice(-CLOUDS).forEach((d, i) => {
        dust.set([d.x, d.y, d.z, d.r], i * 4);
        thick[i] = d.thick;
        steam[i] = d.steam ?? 0;
      });
      gl.uniform4fv(u("uDust[0]"), dust);
      gl.uniform1fv(u("uThick[0]"), thick);
      gl.uniform1fv(u("uSteam[0]"), steam);
      gl.uniform1i(u("uGlow"), 4);
      gl.uniform1f(u("uNight"), v.night);
      gl.uniform1f(u("uLit"), v.lit);
      gl.uniform1f(u("uPlain"), v.plain);
      gl.uniform3f(u("uLow"), earth.x0, 0, earth.z0);
      gl.uniform3f(u("uHigh"), earth.x1, NY, earth.z1);
      gl.uniform3i(
        u("uRound"),
        Math.floor(earth.x0 / NX) * NX,
        0,
        Math.floor(earth.z0 / NZ) * NZ,
      );
      gl.uniform3f(u("uHome"), v.home?.[0] ?? 0, 0, v.home?.[1] ?? 0);
      const none: Bend = [0, 0, 0, 0, 0];
      const [ring, rail] = [v.ring ?? none, v.rail ?? none];
      gl.uniform4f(u("uRing"), ring[0], ring[1], ring[2], ring[3]);
      gl.uniform1f(u("uBow"), ring[4]);
      gl.uniform4f(u("uRail"), rail[0], rail[1], rail[2], rail[3]);
      gl.uniform1f(u("uBend"), rail[4]);
      gl.uniform4fv(u("uBeam"), v.beam);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    free() {
      made.forEach((t) => gl.deleteTexture(t));
      gl.deleteProgram(program);
    },
  };
}
export type Light = ReturnType<typeof createLight>;
