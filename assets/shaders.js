// ABOUTME: GLSL sources for the landscape: terrain, objects, clouds, and the final grade.
// ABOUTME: One wind function moves the trees, rice, water, and clouds together.
import { WIND, MOUNTAIN, FIELD, LAKE_LEVEL, SWELL, ROCK, BURIED } from './world.js'
import { PALETTE } from './models.js'
import { CASSIOPEIA, star } from './sky.js'

const f = (v) => { const s = String(+v.toFixed(5)); return /[.e]/.test(s) ? s : s + '.' }
const vec = (v) => `vec${v.length}(${v.map(f).join(', ')})`

const head = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2DShadow;
`
const scene = `
uniform mat4 uVP, uShadowVP;
uniform vec3 uCam, uSun, uSunC, uTop, uHor, uAmb;
uniform float uTime, uFog, uStars, uLamp, uHalf, uMoon;
vec3 sky(vec3 d){
  float h = max(d.y, 0.);
  vec3 c = mix(uHor, uTop, 1. - exp(-h * 4.2));
  float s = max(dot(d, uSun), 0.);
  return c + uSunC * (pow(s, 6.) * .05 + pow(s, 48.) * .16) * smoothstep(-.12, .05, uSun.y);
}
vec3 fogged(vec3 c, vec3 p){
  vec3 v = p - uCam; float l = length(v); vec3 d = v / l;
  float low = exp(-max(p.y, 0.) * .035);
  float f = 1. - exp(-pow(l * uFog * (.45 + .75 * low), 1.5));
  return mix(c, sky(normalize(vec3(d.x, .03, d.z))), f);
}
`
const shadow = `
uniform sampler2DShadow uShadow;
float shade(vec3 p, float bias){
  vec4 q = uShadowVP * vec4(p, 1.); vec3 s = q.xyz * .5 + .5;
  if (any(lessThan(s.xy, vec2(0.))) || any(greaterThan(s.xy, vec2(1.)))) return 1.;
  s.z -= bias; float t = 1. / 2048., r = 0.;
  for (int i = 0; i < 4; i++) r += texture(uShadow, s + vec3(vec2(float(i & 1), float(i >> 1)) * 1.6 * t - .8 * t, 0.));
  return r * .25;
}
`
const hash = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Smooth noise from a table. Each texel holds the four corners of its square, so one read is enough.
uniform sampler2D uGrain;
float vn(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); vec4 k = texelFetch(uGrain, ivec2(i) & 255, 0);
  return mix(mix(k.r, k.g, f.x), mix(k.b, k.a, f.x), f.y); }
`
// Slow gusts that travel across the whole landscape in one direction. Needs `hash`.
const wind = `
const vec2 WIND = ${vec(WIND)};
float gust(vec2 p){ vec2 q = p - WIND * uTime * 3.2; return smoothstep(.22, .82, .68 * vn(q * vec2(.05, .038)) + .32 * vn(q * .13 + 7.)); }
`
// Thin mist that gathers low among the trees and drifts with the wind.
const mist = `
uniform float uMist;
vec3 misty(vec3 c, vec3 p, float low){
  if (uMist * low < .01) return c;
  float a = uMist * low * smoothstep(12., 80., length(p - uCam)) * smoothstep(.25, .85, vn(p.xz * .06 - WIND * uTime * .035));
  return mix(c, uHor * .34 + uAmb * .42 + uSunC * .02, a);
}
`
const out0 = 'out vec4 o;\n'

export const terrainVS = head + scene + `
uniform sampler2D uGround; uniform vec3 uArea; uniform int uGrid; out vec3 vP;
void main(){
  vec2 uv = vec2(gl_VertexID % uGrid, gl_VertexID / uGrid) / float(uGrid - 1);
  float n = float(textureSize(uGround, 0).x);
  float y = textureLod(uGround, (uv * (n - 1.) + .5) / n, 0.).r;
  vP = vec3(uArea.x + (uv.x * 2. - 1.) * uArea.z, y, uArea.y + (uv.y * 2. - 1.) * uArea.z);
  gl_Position = uVP * vec4(vP, 1.);
}`

const ground = scene + shadow + hash + wind + mist + out0 + `
uniform sampler2D uNormal, uMask, uMirror, uPaint, uPlot; uniform vec3 uArea; uniform float uVeil; in vec3 vP;
// Ground deep inside the dawn cloud over the terraces: nobody sees it, so one color is enough. The same test as in world.js.
bool buried(vec3 p){ return uVeil > .99 && p.y < ${f(BURIED.below)} && length(p.xz - ${vec(FIELD)}) < ${f(BURIED.within)} && length(p.xz - ${vec(ROCK)}) > ${f(BURIED.clear)}; }
vec2 here(vec2 p){ float n = float(textureSize(uNormal, 0).x); return (((p - uArea.xy) / uArea.z * .5 + .5) * (n - 1.) + .5) / n; }
vec3 ripple(vec2 w, float size){
  float e = .12, t = uTime;
  #define W(q) (vn((q) * 1.1 - WIND * t * .5) + .5 * vn((q) * 2.7 - WIND * t * .95 + vec2(0., t * .12)))
  float a = W(w); return normalize(vec3((a - W(w + vec2(e, 0.))) * size, 1., (a - W(w + vec2(0., e))) * size));
}
// The moon on the water: its broken image, and a long path where small waves tilt the right way.
vec3 moonlight(vec3 p, vec3 v, vec3 n){
  if (uMoon < .01) return vec3(0.);
  vec3 h = normalize(uSun - v); vec2 need = h.xz / h.y, d = need - n.xz / n.y;
  float path = exp(-dot(need, need) / .02); if (path < .004) return vec3(0.);
  vec2 q = p.xz - WIND * uTime * .55;
  float glint = smoothstep(.6, .92, vn(q * vec2(2.1, 5.)) * .6 + vn(q * vec2(5.3, 9.) + uTime * .22) * .5);
  return vec3(.86, .92, 1.) * uMoon * shade(p + vec3(0., .1, 0.), .002) * (exp(-dot(d, d) / .0011) * 1.15 + path * (.05 + glint * .7));
}
// Still, clear water: a mirror of the hills and the sky, broken only where a gust passes.
// uMirror holds the land upside down below the lake, drawn from the same camera; alpha is 0 where there is only sky.
vec3 waterColor(vec3 p, vec3 v){
  float broken = smoothstep(.5, .95, gust(p.xz));
  vec3 n = ripple(p.xz, .012 + .2 * broken);
  vec3 r = reflect(v, n); r.y = max(abs(r.y), .01);
  float s = max(dot(r, uSun), 0.);
  vec3 c = sky(r) + uSunC * (pow(s, 500.) * 9. + pow(s, 60.) * .25) * step(uMoon, 1e-4);
  vec4 q = uVP * vec4(p + vec3(r.x, -r.y, r.z) * 25., 1.); vec2 uv = q.xy / q.w * .5 + .5, e = (.5 + 1.6 * broken) / vec2(textureSize(uMirror, 0));
  vec4 land = .25 * (texture(uMirror, uv + e) + texture(uMirror, uv - e) + texture(uMirror, uv + vec2(e.x, -e.y)) + texture(uMirror, uv + vec2(-e.x, e.y)));
  // The image is true at the level of the lake. Rivers climb away from it, so there it fades into the green of the banks.
  land = mix(land, vec4(vec3(.02, .034, .016) * (uAmb * 1.6 + uSunC * .3), 1.) * .4, smoothstep(1.2, 4., p.y - ${f(LAKE_LEVEL)}));
  land.rgb *= .85 / (1. + land.rgb); // lamps stay softer than the real ones
  c = c * (1. - land.a) + land.rgb;
  float fr = .3 + .7 * pow(1. - max(dot(-v, n), 0.), 2.4);
  return mix(vec3(.008, .034, .036) * (uAmb * 3. + uSunC * .4), c, fr) + moonlight(p, v, n) * (.35 + .65 * fr);
}
`
// The terraces: rice that shows the wind, flooded fields and koi ponds that mirror the sky.
const field = `
vec3 terrace(vec3 p, vec3 v, vec4 plot, vec3 tint, vec3 light, float mid, float dist, float g){
  float edge = plot.g * 2., across = plot.b * 8., seed = plot.a, wet = smoothstep(.3, .42, plot.r); bool pond = plot.r > .75;
  float near = 1. - smoothstep(35., 95., dist);
  float rows = smoothstep(-.7, .5, sin(across * 11.));
  // Rice: ears bend together as a gust passes, showing their pale side.
  vec3 rice = tint * mix(1., .74 + .3 * rows, near) * (.84 + .3 * mid) * (.76 + .5 * g) + vec3(.05, .045, .02) * g * g;
  if (wet < .01) return rice * light;
  vec3 n = ripple(p.xz * 1.6 + seed * 40., .03 + .07 * g), r = reflect(v, n); r.y = abs(r.y);
  float fr = .1 + .9 * pow(1. - max(dot(-v, n), 0.), 3.);
  vec3 bed = pond ? mix(vec3(.035, .06, .035), tint, .34) : mix(vec3(.07, .055, .035), tint, .5);
  vec3 water = mix(bed * light, sky(r) * .95, fr * (pond ? .85 : .7));
  water += uSunC * pow(max(dot(r, uSun), 0.), 260.) * 1.6 * step(uMoon, 1e-4);
  if (pond) {
    // Koi: a few small bright backs, each circling inside its own square.
    vec2 q = p.xz * .85 + seed * 9.; vec2 id = floor(q); float k = h21(id + seed), a = uTime * (.12 + .1 * k) * (k > .5 ? 1. : -1.) + k * 40.;
    vec2 d = fract(q) - .5 - vec2(cos(a), sin(a)) * .24, t = vec2(-sin(a), cos(a)); d = vec2(dot(d, t), dot(d, vec2(-t.y, t.x)));
    float body = (1. - smoothstep(.6, 1., length(d / vec2(.17, .052)))) * step(.3, k) * smoothstep(.3, .5, edge);
    float pick = fract(k * 7.3); vec3 koi = pick < .5 ? vec3(.8, .11, .03) : pick < .7 ? vec3(.85, .8, .72) : pick < .88 ? vec3(.85, .5, .08) : vec3(.05);
    if (pick < .5) koi = mix(koi, vec3(.85, .8, .75), step(.62, vn(d * 22. + k * 30.)));
    water = mix(water, koi * light, body * .85);
  } else {
    // Young plants stand in lines through the water.
    float plant = rows * smoothstep(.12, .3, edge) * (.45 + .3 * vn(p.xz * 6.));
    water = mix(water, tint * 1.05 * light, plant * mix(.6, .8, near));
  }
  // The subject color grows along every shore.
  water = mix(water, tint * (.85 + .3 * g) * light, 1. - smoothstep(pond ? .22 : .1, pond ? .42 : .2, edge));
  return mix(rice * light, water, wet);
}
`
const terrainMain = (terraced, mirrored) => `
void main(){
  ${mirrored ? `if (vP.y < ${f(LAKE_LEVEL + 0.03)}) discard;` : ''}
  ${mirrored ? '' : 'if (buried(vP)) { o = vec4(fogged(vec3(.05, .07, .03) * (uSunC * .2 + uAmb), vP), 1.); return; }'}
  vec2 uv = here(vP.xz);
  vec4 nt = texture(uNormal, uv), m = texture(uMask, uv);
  vec3 v = normalize(vP - uCam); float dist = length(vP - uCam);
  ${mirrored ? '// Rivers lie above the lake, so from below they would cover the sky; steep wet cells are shore.\n  if (m.b > .5 && nt.y > .97) discard;' : 'if (m.b > .5) { o = vec4(fogged(waterColor(vP, v), vP), 1.); return; }'}
  vec3 n = normalize(nt.xyz * 2. - 1.);
  float near = 1. - smoothstep(30., 130., dist), slope = 1. - n.y;
  float mid = vn(vP.xz * .7), breeze = gust(vP.xz);
  vec3 lamp = vec3(1., .46, .13) * m.a * uLamp * uLamp * 5., crop = vec3(0.);
  ${terraced ? `if (m.g > .3) {
    vec3 l = uSunC * max(dot(n, uSun), 0.) * shade(vP, .0011) + uAmb * (.55 + .45 * n.y) * nt.a + uHor * .12 * nt.a;
    crop = terrace(vP, v, texture(uPlot, uv), pow(texture(uPaint, uv).rgb, vec3(2.5)) * .82, l + lamp, mid, dist, breeze);
    // Inside a field nothing of the ground shows, so the rest can be skipped.
    if (m.g > .65) { o = vec4(fogged(crop, vP), 1.); return; }
  }` : ''}
  float big = vn(vP.xz * .11), fine = vn(vP.xz * 4.);
  float e = .25; vec2 q = vP.xz * 1.9;
  vec3 tw = pow(abs(n), vec3(3.)); tw /= tw.x + tw.y + tw.z;
  ${terraced ? 'vec4 paint = texture(uPaint, uv), plot = texture(uPlot, uv); float farm = smoothstep(.02, .2, max(paint.a, m.g));' : 'const float farm = 0.;'}
  if (near > .01 && farm < .99) {
  float b0 = vn(q) + .5 * vn(q * 2.3);
  vec3 bump = vec3(b0 - vn(q + vec2(e, 0.)) - .5 * vn((q + vec2(e, 0.)) * 2.3), 0., b0 - vn(q + vec2(0., e)) - .5 * vn((q + vec2(0., e)) * 2.3));
  n = normalize(n + bump * (.35 + slope * .5) * near * (1. - farm));
  }
  // The diary mountain is open and sunny: lighter grass, and less moss.
  float open = smoothstep(46., 30., length(vP.xz - ${vec(MOUNTAIN)}) + 9. * (big - .5));
  vec3 grass = mix(mix(vec3(.036, .066, .02), vec3(.098, .122, .036), big * .7 + mid * .3), mix(vec3(.05, .075, .024), vec3(.135, .14, .048), big * .7 + mid * .3), open);
  grass *= .9 + .24 * breeze;
  vec3 heath = mix(vec3(.17, .125, .055), vec3(.10, .10, .045), mid);
  vec3 c = mix(grass, heath, smoothstep(20., 34., vP.y + mid * 6.));
  // Moss lies over everything under the trees.
  float shadeOf = ${terraced ? '0.' : 'm.g'}, moss = smoothstep(.12, .6, shadeOf + (mid - .5) * .35);
  c = mix(c, mix(vec3(.016, .034, .011), vec3(.056, .086, .022), mid * .45 + fine * .55), moss * (.9 - .5 * open));
  float bare = smoothstep(.2, .42, slope + (fine - .5) * .12 + smoothstep(34., 50., vP.y) * .12);
  bare *= 1. - farm;
  if (bare > .001) {
    float tri = vn(vP.zy * vec2(.9, 1.5)) * tw.x + vn(vP.xz * .9) * tw.y + vn(vP.xy * vec2(.9, 1.5)) * tw.z;
    float triF = vn(vP.zy * vec2(3.6, 6.)) * tw.x + fine * tw.y + vn(vP.xy * vec2(3.6, 6.)) * tw.z;
    vec3 rock = mix(vec3(.085, .08, .078), vec3(.215, .195, .172), tri * .6 + triF * .4);
    c = mix(c, rock * (.72 + .5 * vn(vec2(vP.y * 1.5 + big * 3., (vP.x + vP.z) * .06))), bare);
  }
  c *= .82 + .36 * fine * near + .18 * (1. - near);
  ${terraced ? `// Banks are mown grass, darker at the foot; ridges are trodden earth.
  float worked = step(.004, plot.a + paint.a);
  c = mix(c, mix(vec3(.052, .085, .022), vec3(.12, .15, .04), mid * .6 + fine * .4) * (.85 + .25 * breeze), paint.a * .9);
  c = mix(c, mix(vec3(.17, .135, .08), vec3(.12, .13, .05), smoothstep(.45, .7, mid)) * (.8 + .4 * fine), worked * (1. - paint.a) * (1. - m.g) * .85);` : ''}
  c = mix(c, vec3(.36, .29, .19) * (.8 + .4 * fine), m.r * .85);
  c = mix(c, ${mirrored ? 'vec3(.07, .075, .045)' : 'vec3(.2, .17, .12)'}, smoothstep(.02, .5, m.b));
  float snow = smoothstep(38., 46., vP.y + big * 5.) * smoothstep(.5, .28, slope);
  c = mix(c, vec3(.75, .8, .88), snow * .85);
  float ndl = max(dot(n, uSun), 0.), sh = ndl > 0. ? shade(vP, .0011) : 0.;
  vec3 l = uSunC * ndl * sh + uAmb * (.55 + .45 * n.y) * nt.a + uHor * .12 * nt.a;
  vec3 col = c * (l + lamp);
  ${terraced ? 'col = mix(col, crop, smoothstep(.3, .65, m.g));' : ''}
  ${terraced ? '' : 'col = misty(col, vP, .42 * smoothstep(0., .9, m.g));'}
  o = vec4(fogged(col, vP), 1.);
}`
export const terrainFS = head + ground + terrainMain(false)
/** The land as the lake sees it: without the lake itself. */
export const mirrorFS = head + ground + terrainMain(false, true)
export const fieldFS = head + ground + field + terrainMain(true)

// Kinds: 0 trees, 1 buildings and rocks, 2 lanterns, 3 things that move.
export const objectVS = head + scene + hash + wind + `
layout(location=0) in vec4 aP; layout(location=1) in vec3 aN;
layout(location=2) in vec4 iP; layout(location=3) in vec4 iS;
uniform int uKind; uniform float uSway; uniform vec3 uPivot; out vec3 vP, vN; out vec3 vK; out vec3 vC;
const vec3 PALETTE[${PALETTE.length}] = vec3[](${PALETTE.map(vec).join(', ')});
vec2 spin(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x + s * p.y, c * p.y - s * p.x); }
void main(){
  vec3 p = aP.xyz, n = aN; int tag = int(aP.w + .5), part = tag / 32; vC = vec3(0.);
  if (uKind == 3) {
    if (part == 1) {
      p.yz -= uPivot.xy; p.zy = spin(p.zy, -iS.y); n.zy = spin(n.zy, -iS.y); p.xz = spin(p.xz, iS.z); n.xz = spin(n.xz, iS.z); p.yz += uPivot.xy;
    } else if (part == 2 || part == 3) p.z += (uPivot.z - p.y) * (part == 2 ? iS.w : -iS.w);
    else if (part == 4) p.x *= 1. + .06 * sin(uTime * .8 + iP.x);
    p *= iS.x;
  } else { p *= iS.xyz; n = normalize(n / iS.xyz); }
  p.xz = spin(p.xz, iP.w); n.xz = spin(n.xz, iP.w);
  if (uKind == 0) {
    float y = aP.y, g = gust(iP.xz);
    p.xz += WIND * (g * .085 + .018 * sin(uTime * 1.5 + iP.x * .7 + iP.z * .5) * (.4 + g)) * uSway * y * y;
  } else vC = PALETTE[tag % 32];
  vP = p + iP.xyz; vN = n; vK = vec3(uKind == 0 ? aP.w : float(tag % 32), iS.w, aP.y);
  gl_Position = uVP * vec4(vP, 1.);
}`

export const objectFS = head + scene + shadow + hash + wind + mist + out0 + `
uniform int uKind; uniform vec3 uLeafA, uLeafB, uLeafC, uBark; uniform float uTurned, uMossy; in vec3 vP, vN, vK, vC;
void main(){
  vec3 n = normalize(vN), c, v = normalize(vP - uCam); float ao = 1.; vec3 glow = vec3(0.);
  if (uKind == 0) {
    vec3 a = mix(uLeafA, uLeafB, vK.y);
    a = mix(a, uLeafC, smoothstep(1. - uTurned, 1.02 - uTurned * .8, fract(vK.y * 7.31)));
    // Smooth, plain surfaces: only a broad change of tone across the crown and up the trunk.
    a *= .62 + .4 * vn(vec2(vP.x + vP.z, vP.y * 1.3 + vP.z * .4) * 1.4);
    c = vK.x > 1.5 ? vec3(.62, .19, .02) : vK.x > .5 ? uBark * (.7 + .4 * smoothstep(0., 1.2, vK.z)) : a; ao = .45 + .55 * smoothstep(0., 1.7, vK.z);
    if (vK.x > .5 && vK.x < 1.5) c = mix(c, vec3(.045, .07, .018), uMossy * smoothstep(.9, 0., vK.z));
  } else {
    if (dot(n, v) > .3) n = -n;
    c = vC;
    if (vK.x > 2.5 && vK.x < 3.5) glow = vec3(1., .5, .17) * uLamp * uLamp * (uKind == 2 ? 9. : 4.5);
    if (vK.x > 7.5 && vK.x < 8.5) {
      // Weather the flat faces so they sit in the mountainside.
      vec2 a = vec2(vP.x + vP.z * .7, vP.y * 1.4), e = vec2(.22, 0.);
      #define ROCK(q) (vn((q) * 1.2) + .4 * vn((q) * 3.1))
      float h0 = ROCK(a), hx = h0 - ROCK(a + e), hy = h0 - ROCK(a + e.yx);
      n = normalize(n + vec3(hx, hy, hx * .7) * .6); c *= .72 + .42 * h0;
      c = mix(c, vec3(.07, .085, .03), smoothstep(.6, .95, n.y) * .6 * smoothstep(40., 26., vP.y));
    }
    float mossy = 0., grain = vn(vec2(vP.x - vP.z, vP.y) * 1.1);
    if (vK.x > 18.5 && vK.x < 19.5) { c *= .8 + .35 * vn(vec2(atan(vN.z, vN.x) * 2., vP.y * .5)); mossy = smoothstep(3.4, -.2, vK.z + grain * 1.6 - max(n.y, 0.) * 2.); }
    if (vK.x > 3.5 && vK.x < 4.5) mossy = smoothstep(-.25, .5, n.y + (grain - .5) * .9);
    if (vK.x > 24.5 && vK.x < 25.5) mossy = smoothstep(-.1, .6, n.y + (grain - .5) * .9) * .9;
    if (mossy > 0.) c = mix(c, mix(vec3(.022, .042, .012), vec3(.066, .1, .024), vn(vec2(vP.x + vP.y, vP.z - vP.y) * 1.6)), mossy * .92);
    if (vK.x > 20.5 && vK.x < 21.5) c *= .8 + .4 * vn(vec2(vP.x + vP.z, vP.y * 1.3) * 1.2);
  }
  float ndl = dot(n, uSun), sh = shade(vP + n * .08, .0014);
  float wrap = uKind == 0 ? max(ndl * .75 + .25, 0.) : max(ndl, 0.);
  float back = uKind == 0 ? pow(max(dot(v, uSun), 0.), 5.) * .5 : 0.;
  vec3 l = uSunC * (wrap + back) * sh + uAmb * (.6 + .4 * n.y) + uHor * .12;
  o = vec4(fogged(misty(c * l * ao + glow, vP, uKind == 0 ? exp(-max(vK.z, 0.) * 1.1) * .5 : 0.), vP), 1.);
}`

export const depthFS = head + 'void main(){}'

export const birdVS = head + scene + `
void main(){
  int b = gl_VertexID / 6, k = gl_VertexID % 6; float f = float(b);
  float r = fract(sin(f * 12.98) * 43758.5), q = fract(sin(f * 78.2) * 12543.1);
  float a = uTime * .045 + r * .5; vec3 c = vec3(-20. + cos(a) * (46. + q * 9.), 41. + r * 7. + sin(uTime * .4 + f) * .6, 4. + sin(a) * (46. + q * 9.));
  vec3 fwd = vec3(-sin(a), 0., cos(a)), side = vec3(cos(a), 0., sin(a));
  float s = k < 3 ? 1. : -1.; int j = k % 3; float flap = sin(uTime * (6. + r * 2.) + f * 3.) * .55 + .15;
  vec3 p = j == 0 ? fwd * .42 : j == 1 ? -fwd * .2 : side * s * 1.05 + vec3(0., flap, 0.) - fwd * .28;
  gl_Position = uVP * vec4(c + p * .8, 1.);
}`
export const birdFS = head + scene + out0 + 'void main(){ o = vec4(uHor * .16 + .004, 1.); }'

export const quadVS = head + `out vec2 vU;
void main(){ vU = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(vU * 2. - 1., 1., 1.); }`

export const skyFS = head + scene + hash + out0 + `
in vec2 vU; uniform mat4 uInv; uniform mat3 uSky; uniform vec2 uRes;
const vec4 CAS[5] = vec4[](${CASSIOPEIA.map(([ra, dec, k]) => vec([...star(ra, dec), k])).join(', ')});
void main(){
  vec4 q = uInv * vec4(vU * 2. - 1., 1., 1.); vec3 d = normalize(q.xyz / q.w - uCam);
  vec3 c = sky(d); float s = max(dot(d, uSun), 0.);
  c += uSunC * smoothstep(.99965, .9998, s) * 14. * smoothstep(-.03, .02, d.y) * step(uMoon, 1e-4);
  if (uStars > .01 && d.y > 0.) {
    // Stars live in the frame of the sky, whose axis is the pole, so the pole star alone stays put.
    vec3 k = uSky * d; float up = smoothstep(0., .18, d.y), lat = asin(clamp(k.y, -1., 1.)), row = floor(lat * 72.);
    float n = max(1., floor(452.39 * cos((row + .5) / 72.))), lon = (atan(k.z, k.x) / 6.28319 + .5) * n;
    vec2 id = vec2(floor(lon), row); float h = h21(id);
    vec2 off = vec2(h21(id + 7.), h21(id + 13.)) * .7 + .15; float r = length(vec2(fract(lon), fract(lat * 72.)) - off);
    float tw = .7 + .3 * sin(uTime * (1. + h * 3.) + h * 60.), north = smoothstep(.72, .84, k.y);
    vec3 st = step(.9, h) * smoothstep(.09, .0, r) * mix(vec3(.75, .85, 1.), vec3(1., .85, .7), h21(id + 3.)) * tw * (.4 + 2.4 * pow(h21(id + 21.), 5.) * (1. - .8 * north));
    if (north > 0.) {
      for (int i = 0; i < 5; i++) { float a = length(k - CAS[i].xyz); st += vec3(.9, .94, 1.) * exp(-a * a / 1.7e-6) * 1.5 * CAS[i].w * (.9 + .1 * sin(uTime * 1.7 + float(i) * 2.)); }
      float a = length(k - vec3(0., 1., 0.)); st *= smoothstep(.006, .012, a);
      // Kept under the bloom threshold, so it has no halo.
      st += vec3(1., .98, .93) * exp(-a * a / 1.7e-6) * .95 * (.96 + .04 * sin(uTime * .9));
    }
    float band = exp(-pow(dot(k, vec3(-.8677, .4560, -.1981)) * 3.4, 2.));
    c += band * vec3(.028, .034, .055) * uStars * (.5 + vn(k.xz * 7. + k.y * 5.) * vn(k.xy * 15. + 9.) * 2.2);
    if (uMoon > .01) {
      // A nearly full moon with faint seas; stars fade in its glow.
      // Measured on the screen, so the wide lens does not stretch it.
      vec4 at = uVP * vec4(uCam + uSun, 1.); vec2 m = (vU * 2. - 1. - at.xy / at.w) * vec2(uRes.x / uRes.y, 1.) / .027; float l = length(m);
      st *= 1. - .85 * pow(s, 60.);
      if (s > 0.) {
        float seas = .82 + .3 * smoothstep(.65, .3, vn(m * 1.7 + 3.) * .7 + vn(m * 3.9 + 11.) * .3);
        st *= smoothstep(1., 1.3, l);
        c = mix(c, vec3(1., .96, .86) * .5 * seas * (1. - .22 * l * l), smoothstep(1.04, .96, l) * uMoon);
        c += vec3(.5, .6, .8) * uMoon * (.10 * exp(-max(l - 1., 0.) * .55) + .035 * exp(-l * .1));
      }
    }
    c += st * uStars * up;
  }
  o = vec4(c, 1.);
}`

export const cloudFS = head + scene + out0 + `
in vec2 vU; uniform mat4 uInv; uniform sampler2D uDepth; uniform sampler3D uNoise;
uniform sampler2D uDrape; uniform vec4 uSlab; uniform int uSteps; uniform float uFrame, uVeil;
const vec2 WIND = ${vec(WIND)};
float dens(vec3 p, vec3 bend, bool cheap){
  float t = (p.y - uSlab.x) / (uSlab.y + bend.z - uSlab.x); if (t < 0. || t > 1.) return 0.;
  float env = smoothstep(0., .18, t) * smoothstep(1., .35, t);
  // The whole sheet drifts with the wind while its lumps slowly rise and dissolve.
  vec3 w = vec3(WIND.x * uTime, uTime * -.14, WIND.y * uTime); w.xz += vec2(-WIND.y, WIND.x) * bend.y;
  float n = texture(uNoise, (p - w * 1.05) * vec3(.0105, .017, .0105)).r;
  // Most samples are clear air: stop before the second lookup if no detail could fill them.
  if (!cheap && n * .74 + .26 < 1. - (uSlab.z + .13) * env) return 0.;
  if (!cheap) n = n * .74 + .26 * texture(uNoise, (p - w * 1.6) * vec3(.047, .06, .047)).r;
  return clamp((n - (1. - (uSlab.z + bend.x) * env)) * 5., 0., 1.) * uSlab.w;
}
// Clouds pile up on the windward side of hills, thin out behind them, and slide around their flanks.
vec3 drape(vec3 p){
  if (uSlab.x > 24.) return vec3(0.);
  vec4 g = texture(uDrape, p.xz / uHalf * .5 + .5); vec3 h = g.rgb * 64. - p.y;
  float pile = smoothstep(-5., 7., h.g), lee = smoothstep(-4., 8., h.b) * (1. - pile);
  vec2 usual = vec2(.13 * pile - .17 * lee, (g.a - .5) * 22.);
  if (uVeil <= 0.) return vec3(usual, 0.);
  // At dawn the valley of the terraces is full of cloud, which climbs the slope to cover the highest fields.
  float veil = uVeil * smoothstep(58., 40., length(p.xz - ${vec(FIELD)}));
  // It parts around the one rock in front.
  float part = uVeil * smoothstep(12., 4., length(p.xz - ${vec(ROCK)})); veil *= 1. - part;
  return vec3(mix(usual.x, .9, veil) - .34 * part, usual.y, veil * smoothstep(8., 17., g.r * 64.) * ${f(SWELL)});
}
void main(){
  float z = texture(uDepth, vU).r;
  vec4 q = uInv * vec4(vU * 2. - 1., z * 2. - 1., 1.); vec3 e = q.xyz / q.w - uCam; float far = z >= 1. ? 520. : length(e); vec3 d = normalize(e);
  float a = (uSlab.x - uCam.y) / d.y, b = (uSlab.y + uVeil * ${f(SWELL)} - uCam.y) / d.y;
  float t0 = max(min(a, b), 0.), t1 = min(max(a, b), far); o = vec4(0.);
  if (t1 <= t0 || uSlab.w <= 0.) return;
  t1 = min(t1, t0 + 190.);
  float dt = (t1 - t0) / float(uSteps);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uFrame * .618);
  float T = 1.; vec3 c = vec3(0.); float s = dot(d, uSun);
  float phase = .55 + 1.5 * pow(max(s, 0.), 6.) + .25 * s * s, first = -1.;
  for (int i = 0; i < uSteps; i++) {
    float t = t0 + (float(i) + j) * dt; vec3 p = uCam + d * t; vec3 bend = drape(p); float r = dens(p, bend, false);
    if (r > .002) {
      if (first < 0.) first = t;
      float sh = exp(-(dens(p + uSun * 2.2, bend, true) + dens(p + uSun * 5.5, bend, true) * 1.4) * 3.6);
      float up = clamp((p.y - uSlab.x) / (uSlab.y + bend.z - uSlab.x), 0., 1.);
      vec3 l = uSunC * sh * phase * .36 + mix(uHor * .55 + uAmb * .4, uTop * .5 + uAmb * 1.5, up) * (.55 + .45 * up);
      float k = 1. - exp(-r * dt * .34); c += T * k * l; T *= 1. - k; if (T < .015) break;
    }
  }
  float A = 1. - T;
  if (first > 0.) { float f = 1. - exp(-pow(first * uFog * .8, 1.5)); c = mix(c, sky(normalize(vec3(d.x, .03, d.z))) * A, f); }
  o = vec4(c, A);
}`

export const glowVS = head + scene + `
layout(location=0) in vec3 iP; layout(location=1) in float iI; layout(location=2) in float iA;
uniform vec2 uRes; uniform float uHot; out vec2 vQ; out float vA; out float vD; out vec2 vS;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vec4 p = uVP * vec4(iP, 1.);
  float hot = iI == uHot ? 1. : 0.;
  float size = (1.9 + hot * 2.6) * (.94 + .06 * sin(uTime * 2.2 + iI * 5.)); vQ = c; vA = (1. + hot * 1.6) * iA; vD = p.w;
  float px = max(size * 2.75 * uRes.y / p.w, 7.);
  p.xy += c * px / uRes * p.w; gl_Position = p; vS = p.xy / p.w * .5 + .5;
}`
export const glowFS = head + out0 + `
in vec2 vQ; in float vA, vD; in vec2 vS; uniform float uLamp, uNear, uFar; uniform sampler2D uDepth;
void main(){
  float z = texture(uDepth, vS).r * 2. - 1., d = 2. * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
  float r = length(vQ); float f = pow(max(1. - r, 0.), 3.) * smoothstep(-1.4, .4, d - vD);
  o = vec4(vec3(1., .5, .17) * f * uLamp * vA * .8, 0.);
}`

export const downFS = head + out0 + `
in vec2 vU; uniform sampler2D uTex; uniform vec2 uStep; uniform float uCut;
void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec3 s = min(texture(uTex, vU + (vec2(i & 1, i >> 1) * 2. - 1.) * uStep).rgb, vec3(24.)); c += s; }
  c *= .25; float l = max(c.r, max(c.g, c.b)); o = vec4(c * (uCut > 0. ? smoothstep(uCut, uCut * 2.5, l) : 1.), 1.); }`
export const blurFS = head + out0 + `
in vec2 vU; uniform sampler2D uTex; uniform vec2 uStep;
void main(){ vec3 c = texture(uTex, vU).rgb * .227; vec2 a = uStep * 1.3846, b = uStep * 3.2308;
  c += (texture(uTex, vU + a).rgb + texture(uTex, vU - a).rgb) * .3162 + (texture(uTex, vU + b).rgb + texture(uTex, vU - b).rgb) * .0703; o = vec4(c, 1.); }`

export const gradeFS = head + hash + out0 + `
in vec2 vU; uniform sampler2D uTex, uCloud, uB1, uB2; uniform vec2 uCStep; uniform float uExp, uTime, uFade;
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main(){
  vec4 k = texture(uCloud, vU) * .28;
  k += (texture(uCloud, vU + uCStep * vec2(1., .4)) + texture(uCloud, vU + uCStep * vec2(-.4, 1.)) + texture(uCloud, vU - uCStep * vec2(1., .4)) + texture(uCloud, vU + uCStep * vec2(.4, -1.))) * .18;
  vec3 c = texture(uTex, vU).rgb * (1. - k.a) + k.rgb;
  c += texture(uB1, vU).rgb * .3 + texture(uB2, vU).rgb * .34;
  vec2 q = vU - .5; c *= 1. - dot(q, q) * .55;
  c = aces(c * uExp); float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, 1.1); c = pow(max(c, 0.), vec3(1. / 2.2));
  c += (h21(vU * 913. + fract(uTime)) - .5) * .018;
  o = vec4(c * uFade, 1.);
}`
