// ABOUTME: GLSL sources for the landscape: terrain, objects, clouds, and the final grade.

const head = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2DShadow;
`
const scene = `
uniform mat4 uVP, uShadowVP;
uniform vec3 uCam, uSun, uSunC, uTop, uHor, uAmb;
uniform float uTime, uFog, uStars, uLamp, uHalf;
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
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
`
const out0 = 'out vec4 o;\n'

export const terrainVS = head + scene + `
uniform sampler2D uHeight; uniform int uGrid; out vec3 vP;
void main(){
  vec2 uv = vec2(gl_VertexID % uGrid, gl_VertexID / uGrid) / float(uGrid - 1);
  float n = float(textureSize(uHeight, 0).x);
  float y = textureLod(uHeight, (uv * (n - 1.) + .5) / n, 0.).r;
  vP = vec3((uv.x * 2. - 1.) * uHalf, y, (uv.y * 2. - 1.) * uHalf);
  gl_Position = uVP * vec4(vP, 1.);
}`

export const terrainFS = head + scene + shadow + hash + out0 + `
uniform sampler2D uHeight, uNormal, uMask, uPaint; in vec3 vP;
vec2 at(vec2 p){ float n = float(textureSize(uHeight, 0).x); return ((p / uHalf * .5 + .5) * (n - 1.) + .5) / n; }
vec3 waterColor(vec3 p, vec3 v){
  vec2 w = p.xz;
  float e = .12, t = uTime;
  #define W(q) (vn((q) * 1.1 + vec2(t * .35, t * .2)) + .5 * vn((q) * 2.7 - vec2(t * .5, t * .3)))
  float a = W(w); vec3 n = normalize(vec3((a - W(w + vec2(e, 0.))) * .22, 1., (a - W(w + vec2(0., e))) * .22));
  vec3 r = reflect(v, n); r.y = abs(r.y) + .01;
  vec3 c = sky(r); float len = .8; bool hit = false;
  for (int i = 0; i < 34; i++) {
    vec3 q = p + r * len; if (q.y > 52. || any(greaterThan(abs(q.xz), vec2(uHalf)))) break;
    float g = textureLod(uHeight, at(q.xz), 0.).r;
    if (q.y < g) {
      vec4 m = textureLod(uMask, at(q.xz), 0.);
      vec3 base = vec3(.05, .07, .035) * (uAmb * 1.4 + uSunC * .35 * max(uSun.y, 0.)) + vec3(1., .5, .16) * m.a * uLamp * 1.1;
      c = fogged(base, q); hit = true; break;
    }
    len *= 1.17; len += .25;
  }
  float s = max(dot(r, uSun), 0.);
  if (!hit) c += uSunC * (pow(s, 500.) * 9. + pow(s, 60.) * .25);
  float fr = .06 + .94 * pow(1. - max(dot(-v, n), 0.), 4.);
  return mix(vec3(.012, .045, .05) * (uAmb * 3. + uSunC * .5), c, fr);
}
void main(){
  vec2 uv = at(vP.xz);
  vec4 nt = texture(uNormal, uv), m = texture(uMask, uv), paint = texture(uPaint, uv);
  vec3 v = normalize(vP - uCam); float dist = length(vP - uCam);
  if (m.b > .5) { o = vec4(fogged(waterColor(vP, v), vP), 1.); return; }
  vec3 n = normalize(nt.xyz * 2. - 1.);
  float near = 1. - smoothstep(30., 130., dist), slope = 1. - n.y;
  float big = vn(vP.xz * .11), mid = vn(vP.xz * .7), fine = vn(vP.xz * 4.);
  float e = .25; vec2 q = vP.xz * 1.9;
  vec3 tw = pow(abs(n), vec3(3.)); tw /= tw.x + tw.y + tw.z;
  float tri = vn(vP.zy * vec2(.9, 1.5)) * tw.x + vn(vP.xz * .9) * tw.y + vn(vP.xy * vec2(.9, 1.5)) * tw.z;
  float triF = vn(vP.zy * vec2(3.6, 6.)) * tw.x + fine * tw.y + vn(vP.xy * vec2(3.6, 6.)) * tw.z;
  float b0 = vn(q) + .5 * vn(q * 2.3);
  vec3 bump = vec3(b0 - vn(q + vec2(e, 0.)) - .5 * vn((q + vec2(e, 0.)) * 2.3), 0., b0 - vn(q + vec2(0., e)) - .5 * vn((q + vec2(0., e)) * 2.3));
  n = normalize(n + bump * (.35 + slope * .5) * near * (1. - m.g));
  vec3 grass = mix(vec3(.05, .075, .024), vec3(.135, .14, .048), big * .7 + mid * .3);
  vec3 heath = mix(vec3(.17, .125, .055), vec3(.10, .10, .045), mid);
  vec3 rock = mix(vec3(.085, .08, .078), vec3(.215, .195, .172), tri * .6 + triF * .4);
  rock *= .72 + .5 * vn(vec2(vP.y * 1.5 + big * 3., (vP.x + vP.z) * .06));
  vec3 c = mix(grass, heath, smoothstep(20., 34., vP.y + mid * 6.));
  c = mix(c, rock, smoothstep(.2, .42, slope + (fine - .5) * .12 + smoothstep(34., 50., vP.y) * .12));
  c *= .82 + .36 * fine * near + .18 * (1. - near);
  c = mix(c, vec3(.17, .145, .095), smoothstep(.02, .3, m.g) * (1. - m.g));
  float ang = paint.a * 3.14159; float rows = sin(dot(vP.xz, vec2(cos(ang), sin(ang))) * 9.);
  vec3 crop = pow(paint.rgb, vec3(2.5)) * .82;
  crop *= mix(1., .72 + .34 * smoothstep(-.6, .6, rows), 1. - smoothstep(35., 95., dist)); crop *= .85 + .3 * mid;
  c = mix(c, crop, smoothstep(.45, .8, m.g));
  c = mix(c, vec3(.36, .29, .19) * (.8 + .4 * fine), m.r * .85);
  c = mix(c, vec3(.2, .17, .12), smoothstep(.02, .5, m.b));
  float snow = smoothstep(38., 46., vP.y + big * 5.) * smoothstep(.5, .28, slope);
  c = mix(c, vec3(.75, .8, .88), snow * .85);
  float ndl = max(dot(n, uSun), 0.), sh = ndl > 0. ? shade(vP, .0011) : 0.;
  vec3 l = uSunC * ndl * sh + uAmb * (.55 + .45 * n.y) * nt.a + uHor * .12 * nt.a;
  vec3 col = c * l + c * vec3(1., .46, .13) * m.a * uLamp * uLamp * 5.;
  o = vec4(fogged(col, vP), 1.);
}`

export const objectVS = head + scene + `
layout(location=0) in vec4 aP; layout(location=1) in vec3 aN;
layout(location=2) in vec4 iP; layout(location=3) in vec4 iS;
uniform int uKind; out vec3 vP, vN; out vec3 vK;
void main(){
  vec3 p = aP.xyz * iS.xyz; float c = cos(iP.w), s = sin(iP.w); mat2 r = mat2(c, s, -s, c);
  p.xz = r * p.xz; vec3 n = normalize(aN / iS.xyz); n.xz = r * n.xz;
  if (uKind == 0) p.x += sin(uTime * 1.3 + iP.x * .4 + iP.z * .3) * .03 * aP.y * aP.y;
  vP = p + iP.xyz; vN = n; vK = vec3(aP.w, iS.w, aP.y);
  gl_Position = uVP * vec4(vP, 1.);
}`

export const objectFS = head + scene + shadow + out0 + `
uniform int uKind; in vec3 vP, vN, vK;
void main(){
  vec3 n = normalize(vN), c; float ao = 1.; vec3 glow = vec3(0.);
  if (uKind == 0) {
    vec3 a = mix(vec3(.028, .062, .026), vec3(.075, .105, .032), vK.y);
    a = mix(a, vec3(.24, .115, .03), smoothstep(.8, .86, vK.y)); a = mix(a, vec3(.22, .165, .035), smoothstep(.93, .96, vK.y));
    c = vK.x > .5 ? vec3(.07, .045, .03) : a; ao = .35 + .65 * smoothstep(0., 1.9, vK.z);
  } else {
    c = vK.x < .5 ? vec3(.42, .38, .31) : vK.x < 1.5 ? vec3(.085, .08, .085) : vec3(.3, .28, .25);
    if (vK.x > 2.5) { c = vec3(.5, .4, .25); glow = vec3(1., .5, .17) * uLamp * uLamp * (uKind == 2 ? 9. : 4.5); }
  }
  float ndl = dot(n, uSun), sh = shade(vP + n * .08, .0014);
  float wrap = uKind == 0 ? max(ndl * .75 + .25, 0.) : max(ndl, 0.);
  float back = uKind == 0 ? pow(max(dot(normalize(vP - uCam), uSun), 0.), 5.) * .5 : 0.;
  vec3 l = uSunC * (wrap + back) * sh + uAmb * (.6 + .4 * n.y) + uHor * .12;
  o = vec4(fogged(c * l * ao + glow, vP), 1.);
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
in vec2 vU; uniform mat4 uInv;
void main(){
  vec4 q = uInv * vec4(vU * 2. - 1., 1., 1.); vec3 d = normalize(q.xyz / q.w - uCam);
  vec3 c = sky(d); float s = max(dot(d, uSun), 0.);
  c += uSunC * smoothstep(.99965, .9998, s) * 14. * smoothstep(-.03, .02, d.y);
  if (uStars > .01 && d.y > 0.) {
    vec2 g = vec2(atan(d.z, d.x) * 72., asin(d.y) * 72.); vec2 id = floor(g); float h = h21(id);
    vec2 off = vec2(h21(id + 7.), h21(id + 13.)) * .7 + .15; float r = length((fract(g) - off) * vec2(cos(asin(d.y)), 1.));
    float tw = .7 + .3 * sin(uTime * (1. + h * 3.) + h * 60.);
    c += step(.9, h) * smoothstep(.09, .0, r) * mix(vec3(.75, .85, 1.), vec3(1., .85, .7), h21(id + 3.)) * tw * uStars * (.4 + 2.4 * pow(h21(id + 21.), 5.)) * smoothstep(0., .18, d.y);
    float band = exp(-pow(dot(d, normalize(vec3(.55, .42, .5))) * 3.4, 2.));
    c += band * vec3(.028, .034, .055) * uStars * (.5 + vn(d.xz * 7. + d.y * 5.) * vn(d.xy * 15. + 9.) * 2.2);
  }
  o = vec4(c, 1.);
}`

export const cloudFS = head + scene + out0 + `
in vec2 vU; uniform mat4 uInv; uniform sampler2D uDepth; uniform sampler3D uNoise;
uniform vec4 uSlab; uniform int uSteps; uniform float uFrame;
float dens(vec3 p, bool cheap){
  float t = (p.y - uSlab.x) / (uSlab.y - uSlab.x); if (t < 0. || t > 1.) return 0.;
  float env = smoothstep(0., .18, t) * smoothstep(1., .35, t);
  vec3 w = vec3(uTime * .16, 0., uTime * .07);
  float n = texture(uNoise, (p + w) * vec3(.0105, .017, .0105)).r;
  if (!cheap) n = n * .74 + .26 * texture(uNoise, (p + w * 1.8) * vec3(.047, .06, .047)).r;
  return clamp((n - (1. - uSlab.z * env)) * 5., 0., 1.) * uSlab.w;
}
void main(){
  float z = texture(uDepth, vU).r;
  vec4 q = uInv * vec4(vU * 2. - 1., z * 2. - 1., 1.); vec3 e = q.xyz / q.w - uCam; float far = z >= 1. ? 520. : length(e); vec3 d = normalize(e);
  float a = (uSlab.x - uCam.y) / d.y, b = (uSlab.y - uCam.y) / d.y;
  float t0 = max(min(a, b), 0.), t1 = min(max(a, b), far); o = vec4(0.);
  if (t1 <= t0 || uSlab.w <= 0.) return;
  t1 = min(t1, t0 + 190.);
  float dt = (t1 - t0) / float(uSteps);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uFrame * .618);
  float T = 1.; vec3 c = vec3(0.); float s = dot(d, uSun);
  float phase = .55 + 1.5 * pow(max(s, 0.), 6.) + .25 * s * s, first = -1.;
  for (int i = 0; i < uSteps; i++) {
    float t = t0 + (float(i) + j) * dt; vec3 p = uCam + d * t; float r = dens(p, false);
    if (r > .002) {
      if (first < 0.) first = t;
      float sh = exp(-(dens(p + uSun * 2.2, true) + dens(p + uSun * 5.5, true) * 1.4) * 3.6);
      float up = clamp((p.y - uSlab.x) / (uSlab.y - uSlab.x), 0., 1.);
      vec3 l = uSunC * sh * phase * .36 + mix(uHor * .55 + uAmb * .4, uTop * .5 + uAmb * 1.5, up) * (.55 + .45 * up);
      float k = 1. - exp(-r * dt * .34); c += T * k * l; T *= 1. - k; if (T < .015) break;
    }
  }
  float A = 1. - T;
  if (first > 0.) { float f = 1. - exp(-pow(first * uFog * .8, 1.5)); c = mix(c, sky(normalize(vec3(d.x, .03, d.z))) * A, f); }
  o = vec4(c, A);
}`

export const glowVS = head + scene + `
layout(location=0) in vec3 iP; layout(location=1) in float iI;
uniform vec2 uRes; uniform float uHot; out vec2 vQ; out float vA; out float vD; out vec2 vS;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vec4 p = uVP * vec4(iP, 1.);
  float hot = iI == uHot ? 1. : 0.;
  float size = (1.9 + hot * 2.6) * (.94 + .06 * sin(uTime * 2.2 + iI * 5.)); vQ = c; vA = 1. + hot * 1.6; vD = p.w;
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
