export const FOG_UNIFORMS = /* glsl */ `
uniform vec3 uFogColor;
uniform float uFogDensity;
`

export const CAUSTIC_GLSL = /* glsl */ `
vec2 hash22(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453123);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash22(i).x;
  float b = hash22(i + vec2(1.0, 0.0)).x;
  float c = hash22(i + vec2(0.0, 1.0)).x;
  float d = hash22(i + vec2(1.0, 1.0)).x;
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * valueNoise(p);
    p = p * 2.07 + vec2(17.1, 9.3);
    a *= 0.5;
  }
  return v;
}

vec2 domainWarp(vec2 p, float t) {
  float n1 = fbm2(p + vec2(t * 0.07, -t * 0.05));
  float n2 = fbm2(p + vec2(-t * 0.04, t * 0.06) + 19.7);
  return p + vec2(n1, n2) * 1.35;
}

float rippleLayer(vec2 p, float t, float scale, float speed) {
  vec2 w = domainWarp(p * scale, t * speed);
  float waveA = sin(w.x * 2.15 + w.y * 1.35 + t * speed);
  float waveB = sin(w.x * -1.55 + w.y * 2.05 - t * speed * 0.82);
  float waveC = sin((w.x + w.y) * 1.7 + t * speed * 1.15);
  float field = waveA * 0.46 + waveB * 0.34 + waveC * 0.20;
  float crest = smoothstep(0.18, 0.78, field * 0.5 + 0.5);
  return crest * crest;
}

float causticWeb(vec2 worldXZ, float t) {
  float a = rippleLayer(worldXZ, t, 0.085, 0.55);
  float b = rippleLayer(worldXZ + vec2(11.3, -7.1), t, 0.143, 0.73);
  return a * 0.62 + b * 0.48;
}

vec3 applyCaustics(vec3 col, vec3 world, vec3 N, float t, float sunY, float strength) {
  float depth = max(0.0, -world.y);
  float atten = exp(-depth * 0.022);
  float slope = pow(clamp(N.y, 0.0, 1.0), 1.45);
  float sun = clamp(sunY, 0.08, 1.0);
  float dist = length(world - cameraPosition);
  float distFade = 1.0 - smoothstep(18.0, 62.0, dist);
  vec2 uv = world.xz;
  float cR = causticWeb(uv + vec2(0.028, 0.0), t);
  float cG = causticWeb(uv, t);
  float cB = causticWeb(uv - vec2(0.024, 0.016), t);
  vec3 cau = vec3(cR, cG, cB);
  col += cau * vec3(0.38, 0.72, 0.66) * strength * atten * slope * sun * distFade * 0.34;
  return col;
}
`

export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vDir = normalize(world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const SKY_FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform float uNight;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec3 uFogColor;
uniform float uUnderwater;
varying vec3 vDir;
void main() {
  float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.85));
  float sun = pow(max(dot(normalize(vDir), normalize(uSunDir)), 0.0), 420.0);
  float glow = pow(max(dot(normalize(vDir), normalize(uSunDir)), 0.0), 10.0);
  col += vec3(1.0, 0.9, 0.68) * sun * 2.4;
  col += vec3(1.0, 0.74, 0.42) * glow * 0.32 * (1.0 - uNight);
  float stars = step(0.996, fract(sin(dot(vDir.xz, vec2(12.9898, 78.233))) * 43758.5453));
  col += vec3(stars) * uNight * step(0.05, vDir.y);
  col *= mix(1.0, 0.18, uNight);
  vec3 deep = uFogColor * 0.62;
  vec3 under = mix(deep, uFogColor * 1.12, clamp(vDir.y * 0.72 + 0.18, 0.0, 1.0));
  float lookUp = smoothstep(0.18, 0.78, vDir.y);
  float horizonBand = 1.0 - smoothstep(0.0, 0.38, abs(vDir.y));
  col = mix(col, under, uUnderwater);
  col = mix(col, mix(uFogColor, deep, 0.35), uUnderwater * (1.0 - lookUp) * 0.55);
  float skyLift = smoothstep(-0.15, 0.72, vDir.y);
  col = mix(col, mix(deep, uFogColor * 1.18, skyLift), uUnderwater * 0.28);
  col = mix(col, uFogColor, uUnderwater * horizonBand * 0.36);
  gl_FragColor = vec4(col, 1.0);
}
`

export const WATER_VERT = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vCrest;

vec3 gerstner(vec2 xz, vec2 dir, float steep, float waveLen, float speed, float t, inout vec3 tangent, inout vec3 binormal) {
  float k = 6.2831853 / waveLen;
  float c = sqrt(9.8 / k) * speed;
  vec2 d = normalize(dir);
  float f = k * (dot(d, xz) - c * t);
  float a = steep / k;
  float sf = sin(f);
  float cf = cos(f);
  tangent += vec3(-d.x * d.x * steep * sf, d.x * steep * cf, -d.x * d.y * steep * sf);
  binormal += vec3(-d.x * d.y * steep * sf, d.y * steep * cf, -d.y * d.y * steep * sf);
  return vec3(d.x * a * cf, a * sf, d.y * a * cf);
}

void main() {
  vec3 p = position;
  vec3 tangent = vec3(1.0, 0.0, 0.0);
  vec3 binormal = vec3(0.0, 0.0, 1.0);
  vec3 disp = vec3(0.0);
  disp += gerstner(p.xz, vec2(1.0, 0.28), 0.18, 18.0, 0.55, uTime, tangent, binormal);
  disp += gerstner(p.xz, vec2(-0.4, 1.0), 0.14, 11.0, 0.72, uTime, tangent, binormal);
  disp += gerstner(p.xz, vec2(0.7, -0.8), 0.09, 6.4, 0.9, uTime, tangent, binormal);
  disp += gerstner(p.xz, vec2(-1.0, -0.2), 0.05, 3.2, 1.15, uTime, tangent, binormal);
  p += disp;
  vCrest = disp.y;
  vec3 n = normalize(cross(binormal, tangent));
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const WATER_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uNight;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vCrest;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  bool underwater = cameraPosition.y < 0.18;
  if (underwater) N = -N;
  float ndotv = clamp(dot(N, V), 0.0, 1.0);
  float fres = pow(1.0 - ndotv, 3.2);
  vec3 viewDir = normalize(vWorld - cameraPosition);
  float dist = length(vWorld - cameraPosition);
  float fog = 1.0 - exp(-uFogDensity * dist * 0.92);

  vec3 col;
  float alpha;
  if (!underwater) {
    vec3 sky = mix(vec3(0.62, 0.82, 0.94), vec3(0.16, 0.4, 0.68), clamp(N.y, 0.0, 1.0));
    col = mix(uDeepColor, uShallowColor, 0.42 + vCrest * 0.35);
    col = mix(col, sky, fres * 0.78);
    vec3 H = normalize(normalize(uSunDir) + V);
    float spec = pow(max(dot(N, H), 0.0), 180.0);
    float sparkle = pow(max(dot(N, H), 0.0), 48.0) * (0.35 + 0.65 * sin(vWorld.x * 2.4 + uTime * 3.0) * sin(vWorld.z * 2.1 - uTime * 2.4));
    col += vec3(1.0, 0.96, 0.84) * spec * 1.8 * (1.0 - uNight);
    col += vec3(0.85, 0.95, 1.0) * max(sparkle, 0.0) * 0.18 * (1.0 - uNight);
    alpha = mix(0.78, 0.96, fres);
  } else {
    float lookUp = clamp(viewDir.y, 0.0, 1.0);
    float snell = smoothstep(0.18, 0.72, lookUp);
    vec3 sunDir = normalize(uSunDir);
    float sunDisc = pow(max(dot(viewDir, sunDir), 0.0), 380.0);
    float sunGlow = pow(max(dot(viewDir, sunDir), 0.0), 12.0);
    vec3 skyWin = mix(vec3(0.62, 0.78, 0.70), vec3(0.92, 0.94, 0.82), snell);
    skyWin += vec3(1.0, 0.94, 0.72) * sunDisc * 1.8;
    skyWin += vec3(1.0, 0.82, 0.5) * sunGlow * 0.34;
    float ripple = sin(vWorld.x * 0.55 + uTime * 1.6) * sin(vWorld.z * 0.48 - uTime * 1.3);
    float waveBand = 0.5 + 0.5 * sin(vWorld.x * 0.22 + vWorld.z * 0.18 + uTime * 0.9);
    skyWin += vec3(0.16, 0.22, 0.18) * ripple * (0.35 + snell);
    skyWin += vec3(0.08, 0.12, 0.10) * waveBand;
    vec3 tir = mix(uFogColor * 0.72, uDeepColor * 0.55, 0.45 + fres * 0.3);
    col = mix(tir, skyWin, snell);
    float spec = pow(max(dot(reflect(-sunDir, N), V), 0.0), 64.0);
    col += vec3(0.9, 0.97, 1.0) * spec * 0.45 * (0.25 + snell);
    alpha = mix(0.62, 0.94, snell);
  }

  col *= mix(1.0, 0.26, uNight);
  float horizon = 1.0 - smoothstep(0.0, 0.62, abs(viewDir.y));
  float distFade = 1.0 - exp(-uFogDensity * dist * 1.85);
    col = mix(col, uFogColor, clamp(distFade * 0.28 + horizon * 0.1, 0.0, 1.0));
  if (underwater) {
    float lookUp = smoothstep(-0.08, 0.42, viewDir.y);
    alpha *= (0.72 + 0.28 * lookUp) * (1.0 - horizon * 0.22) * (1.0 - smoothstep(0.42, 0.92, distFade));
    col = mix(col, uFogColor, clamp(horizon * 0.42 + distFade * 0.28, 0.0, 1.0));
    col += vec3(0.22, 0.34, 0.28) * lookUp * (0.45 + 0.3 * sin(vWorld.x * 0.4 + uTime));
    float window = smoothstep(0.12, 0.78, lookUp);
    col = mix(col, vec3(0.78, 0.88, 0.74), window * 0.28);
  }
  alpha = mix(alpha, underwater ? 0.0 : 1.0, clamp(distFade, 0.0, 1.0));
  gl_FragColor = vec4(col, alpha);
}
`

export const SEABED_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vColor;
varying vec2 vUv;
void main() {
  vColor = color;
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const SEABED_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uCaustic;
uniform float uNight;
uniform sampler2D uSandMap;
uniform sampler2D uSandNormal;
uniform sampler2D uSandRough;
uniform sampler2D uSandAo;
uniform sampler2D uRockMap;
uniform sampler2D uRockNormal;
uniform sampler2D uRockRough;
uniform sampler2D uRockAo;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vColor;
varying vec2 vUv;

${CAUSTIC_GLSL}

vec3 unpackNormal(sampler2D map, vec2 uv) {
  vec3 n = texture2D(map, uv).xyz * 2.0 - 1.0;
  return normalize(n);
}

void main() {
  vec3 N = normalize(vNormalW);
  float slope = clamp(N.y, 0.0, 1.0);
  vec2 uvSand = vWorld.xz * 0.28;
  vec2 uvSandB = vWorld.xz * 0.073 + vec2(0.31, 0.17);
  vec3 blend = pow(abs(N), vec3(4.4));
  blend /= max(blend.x + blend.y + blend.z, 0.0001);
  vec2 uvRockX = vWorld.zy * 0.092;
  vec2 uvRockY = vWorld.xz * 0.092;
  vec2 uvRockZ = vWorld.xy * 0.092;
  vec3 sand = texture2D(uSandMap, uvSand).rgb;
  vec3 sandB = texture2D(uSandMap, uvSandB).rgb;
  float sandBreak = 0.5 + 0.5 * sin(vWorld.x * 0.037 + vWorld.z * 0.029);
  sand = mix(sand, sandB, 0.34 + sandBreak * 0.18);
  sand = (sand - 0.5) * 1.22 + 0.50;
  sand *= vec3(1.12, 1.00, 0.78);
  vec3 rock = texture2D(uRockMap, uvRockX).rgb * blend.x
    + texture2D(uRockMap, uvRockY).rgb * blend.y
    + texture2D(uRockMap, uvRockZ).rgb * blend.z;
  float moss = smoothstep(0.18, 0.55, 1.0 - slope) * 0.22;
  rock = mix(rock, rock * vec3(0.78, 0.88, 0.74), moss);
  float sandMask = smoothstep(0.58, 0.92, slope);
  vec3 albedo = mix(rock, sand, sandMask);
  float crevice = pow(1.0 - slope, 1.8) * 0.22;
  albedo *= mix(vec3(1.0), vColor, 0.28) * 1.08 * (1.0 - crevice);

  vec3 nSand = unpackNormal(uSandNormal, uvSand);
  vec3 nSandB = unpackNormal(uSandNormal, uvSandB);
  nSand = normalize(mix(nSand, nSandB, 0.35));
  vec3 nRock = unpackNormal(uRockNormal, uvRockX) * blend.x
    + unpackNormal(uRockNormal, uvRockY) * blend.y
    + unpackNormal(uRockNormal, uvRockZ) * blend.z;
  vec3 nMap = mix(nRock, nSand, sandMask);
  N = normalize(N + vec3(nMap.x, nMap.z * 0.22, nMap.y) * mix(0.72, 0.48, sandMask));
  float ao = mix(
    texture2D(uRockAo, uvRockX).r * blend.x + texture2D(uRockAo, uvRockY).r * blend.y + texture2D(uRockAo, uvRockZ).r * blend.z,
    texture2D(uSandAo, uvSand).r,
    sandMask
  );
  float rough = mix(
    texture2D(uRockRough, uvRockX).r * blend.x + texture2D(uRockRough, uvRockY).r * blend.y + texture2D(uRockRough, uvRockZ).r * blend.z,
    texture2D(uSandRough, uvSand).r,
    sandMask
  );
  albedo *= mix(0.72, 1.0, ao);

  vec3 L = normalize(uSunDir);
  float ndl = max(dot(N, L), 0.0);
  float depth = max(0.0, -vWorld.y);
  float atten = exp(-depth * 0.0075);
  float hemi = 0.38 + 0.62 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = albedo * (0.22 + ndl * 0.78 * atten) * hemi * mix(0.86, 1.04, 1.0 - rough);
  col = applyCaustics(col, vWorld, N, uTime, L.y, uCaustic);
  col *= mix(1.0, 0.38, uNight);

  float dist = length(vWorld - cameraPosition);
  float fog = 1.0 - exp(-uFogDensity * dist * 0.26);
  fog = max(fog, smoothstep(130.0, 190.0, dist) * 0.16);
  float horizon = 1.0 - smoothstep(0.0, 0.55, abs(normalize(vWorld - cameraPosition).y));
  fog = max(fog, horizon * smoothstep(96.0, 160.0, dist) * 0.10);
  float heightFade = smoothstep(-8.0, 10.0, vWorld.y) * smoothstep(48.0, 110.0, dist);
  fog = max(fog, heightFade * 0.12);
  fog = max(fog, smoothstep(2.0, 14.0, vWorld.y) * smoothstep(52.0, 96.0, dist) * 0.08);
  float nearClear = 1.0 - smoothstep(22.0, 54.0, dist);
  fog *= mix(1.0, 0.78, nearClear);
  float edge = smoothstep(120.0, 175.0, max(abs(vWorld.x), abs(vWorld.z)));
  fog = max(fog, edge * 0.55);
  col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}
`

export const KELP_VERT = /* glsl */ `
uniform float uTime;
attribute float aPhase;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  float h = max(p.y, 0.0);
  float sway = sin(uTime * 1.05 + aPhase + h * 0.28) * 0.55 * h;
  float sway2 = cos(uTime * 0.82 + aPhase * 1.6 + h * 0.2) * 0.28 * h;
  p.x += sway;
  p.z += sway2;
  vec4 local = vec4(p, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    local = instanceMatrix * local;
    n = mat3(instanceMatrix) * n;
  #endif
  vec4 world = modelMatrix * local;
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const KELP_FRAG = /* glsl */ `
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uNight;
uniform vec3 uColor;
uniform vec3 uGlow;
uniform vec3 uSunDir;
uniform sampler2D uKelpMap;
uniform sampler2D uKelpAlpha;
uniform float uUseMap;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec2 vUv;
void main() {
  vec4 tex = texture2D(uKelpMap, vUv);
  float alpha = mix(1.0, texture2D(uKelpAlpha, vUv).r, uUseMap);
  if (alpha < 0.18) discard;
  vec3 albedo = mix(uColor, tex.rgb, uUseMap);
  float tip = smoothstep(0.45, 1.0, vUv.y);
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(uSunDir);
  float ndl = 0.42 + 0.58 * max(dot(N, L), 0.0);
  float back = pow(max(dot(-N, L), 0.0), 1.4);
  vec3 col = albedo * ndl;
  col += uGlow * (tip * 0.35 + back * 0.55);
  col *= mix(1.0, 0.5, uNight);
  float dist = length(vWorld - cameraPosition);
  float fog = 1.0 - exp(-uFogDensity * dist);
  col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(col, alpha);
}
`

export const SHAFT_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const SHAFT_FRAG = /* glsl */ `
uniform float uTime;
uniform float uNight;
uniform vec3 uFogColor;
uniform float uFogDensity;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  float radial = abs(vUv.x - 0.5) * 2.0;
  float edge = 1.0 - smoothstep(0.15, 1.0, radial);
  float fade = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.42, vUv.y);
    float n = sin(vWorld.x * 0.21 + uTime * 0.55) * sin(vWorld.z * 0.17 - uTime * 0.4);
  float n3 = sin(vWorld.x * 1.7 + vWorld.y * 0.9 - uTime * 1.1) * sin(vWorld.z * 1.35 + uTime * 0.7);
  float dust = 0.55 + 0.45 * n3;
  float flicker = 0.68 + 0.32 * n;
  float view = abs(dot(normalize(vNormalW), normalize(cameraPosition - vWorld)));
  float n2 = sin(vWorld.x * 0.73 - uTime * 0.8) * sin(vWorld.z * 0.61 + uTime * 0.5);
  float a = edge * fade * 0.78 * flicker * dust * (0.5 + 0.5 * n2) * (0.25 + 0.75 * view) * (1.0 - uNight * 0.75);
  float dist = length(vWorld - cameraPosition);
  a *= exp(-uFogDensity * dist * 0.35);
  vec3 col = mix(vec3(0.78, 0.94, 1.0), uFogColor, 0.18);
  gl_FragColor = vec4(col, a);
}
`

export const PARTICLE_VERT = /* glsl */ `
attribute float aSize;
attribute float aPhase;
uniform float uTime;
uniform float uPixelRatio;
varying float vAlpha;
void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.35 + aPhase) * 0.35;
  p.z += cos(uTime * 0.28 + aPhase * 1.3) * 0.28;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = aSize * uPixelRatio * (180.0 / max(1.0, -mv.z));
  vAlpha = 0.35 + 0.45 * (0.5 + 0.5 * sin(uTime * 0.7 + aPhase));
  gl_Position = projectionMatrix * mv;
}
`

export const PARTICLE_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha;
void main() {
  vec2 pc = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(pc, pc);
  if (r2 > 1.0) discard;
  float disc = smoothstep(1.0, 0.18, r2);
  vec4 tex = texture2D(uMap, gl_PointCoord);
  float a = tex.a * disc * vAlpha * uOpacity;
  if (a < 0.02) discard;
  gl_FragColor = vec4(uColor * tex.rgb, a);
}
`

export const BEAM_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const BEAM_FRAG = /* glsl */ `
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  float along = clamp(vUv.y, 0.0, 1.0);
  float longFade = smoothstep(0.0, 0.06, along) * smoothstep(1.0, 0.28, along);
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  float facing = abs(dot(N, V));
  float fres = pow(1.0 - facing, 2.15);
  float core = pow(facing, 1.55);
  float rings = 0.5 + 0.5 * sin(along * 28.0 - uTime * 7.4);
  rings = smoothstep(0.42, 0.92, rings);
  float travel = 0.55 + 0.45 * sin(along * 9.0 - uTime * 4.6);
  float scan = mix(0.35, 1.0, rings) * travel;
  float sheen = 0.18 + 0.22 * sin(vUv.x * 18.0 + uTime * 2.2 + along * 6.0);
  float a = (core * 0.34 + fres * 0.92 + sheen * 0.18) * scan * longFade * uOpacity;
  if (a < 0.012) discard;
  vec3 col = mix(vec3(0.18, 0.78, 0.92), vec3(0.72, 0.97, 1.0), fres);
  col += vec3(0.12, 0.28, 0.34) * rings;
  gl_FragColor = vec4(col, a);
}
`

export const GRADE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const GRADE_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uUnderwater;
uniform float uVignette;
uniform float uAberration;
uniform float uLowO2;
uniform float uCrush;
uniform float uDroplet;
uniform sampler2D uDropletMap;
varying vec2 vUv;

void main() {
  vec2 uv = vUv;
  vec2 fromCenter = uv - 0.5;
  float r = length(fromCenter);
  vec2 aberr = fromCenter * uAberration * r;
  float cr = texture2D(tDiffuse, uv + aberr).r;
  float cg = texture2D(tDiffuse, uv).g;
  float cb = texture2D(tDiffuse, uv - aberr).b;
  vec3 col = vec3(cr, cg, cb);

  col.r *= mix(1.0, 0.97, uUnderwater);
  col.g *= mix(1.0, 1.01, uUnderwater);
  col.b *= mix(1.0, 1.02, uUnderwater);

  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  float ao = smoothstep(0.015, 0.26, luma);
  col *= mix(0.78, 1.0, ao);
  vec2 px = vec2(0.0016, 0.0022);
  float around = 0.0;
  around += dot(texture2D(tDiffuse, uv + vec2(px.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
  around += dot(texture2D(tDiffuse, uv - vec2(px.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
  around += dot(texture2D(tDiffuse, uv + vec2(0.0, px.y)).rgb, vec3(0.299, 0.587, 0.114));
  around += dot(texture2D(tDiffuse, uv - vec2(0.0, px.y)).rgb, vec3(0.299, 0.587, 0.114));
  float cavity = clamp((around * 0.25 - luma) * 1.6, 0.0, 0.28);
  col *= 1.0 - cavity;

  float vig = smoothstep(0.98, 0.38, r * uVignette);
  col *= mix(1.0, vig, 0.28);
  col = (col - 0.5) * 1.03 + 0.5;
  col = clamp(col, 0.0, 1.6);

  float o2Pulse = 0.5 + 0.5 * sin(uTime * 4.2);
  col = mix(col, vec3(0.15, 0.45, 0.7), uLowO2 * o2Pulse * smoothstep(0.35, 0.95, r) * 0.45);
  float crushPulse = 0.5 + 0.5 * sin(uTime * 2.6);
  col = mix(col, vec3(0.55, 0.05, 0.06), uCrush * crushPulse * smoothstep(0.55, 0.98, r) * 0.16);

  float drop = texture2D(uDropletMap, uv * 1.4 + vec2(uTime * 0.01, -uTime * 0.02)).r;
  col += vec3(0.08, 0.12, 0.14) * drop * uDroplet;

  gl_FragColor = vec4(col, 1.0);
}
`

export const KINTSUGI_VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const KINTSUGI_FRAG = /* glsl */ `
uniform float uTime;
uniform float uGlow;
varying vec3 vNormalW;
varying vec3 vWorld;
void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4);
  float seam = smoothstep(0.35, 0.95, fres);
  float pulse = 0.75 + 0.25 * sin(uTime * 3.0);
  vec3 gold = vec3(0.86, 0.68, 0.28) * (0.28 + seam * 0.55) * pulse * uGlow;
  gl_FragColor = vec4(gold, 0.18 + seam * 0.32);
}
`
