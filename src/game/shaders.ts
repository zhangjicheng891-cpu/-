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
varying vec3 vDir;
void main() {
  float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.85));
  float sun = pow(max(dot(normalize(vDir), normalize(uSunDir)), 0.0), 280.0);
  float glow = pow(max(dot(normalize(vDir), normalize(uSunDir)), 0.0), 8.0);
  col += vec3(1.0, 0.86, 0.62) * sun * 1.8;
  col += vec3(1.0, 0.72, 0.38) * glow * 0.28 * (1.0 - uNight);
  float stars = step(0.996, fract(sin(dot(vDir.xz, vec2(12.9898, 78.233))) * 43758.5453));
  col += vec3(stars) * uNight * step(0.05, vDir.y);
  col *= mix(1.0, 0.22, uNight);
  gl_FragColor = vec4(col, 1.0);
}
`

export const WATER_VERT = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vec3 p = position;
  float w1 = sin(p.x * 0.045 + uTime * 0.9) * 0.28;
  float w2 = sin(p.z * 0.06 - uTime * 1.1) * 0.22;
  float w3 = sin((p.x + p.z) * 0.03 + uTime * 0.6) * 0.18;
  p.y += w1 + w2 + w3;
  float dx = cos(p.x * 0.045 + uTime * 0.9) * 0.045 * 0.28 + cos((p.x + p.z) * 0.03 + uTime * 0.6) * 0.03 * 0.18;
  float dz = cos(p.z * 0.06 - uTime * 1.1) * 0.06 * 0.22 + cos((p.x + p.z) * 0.03 + uTime * 0.6) * 0.03 * 0.18;
  vec3 n = normalize(vec3(-dx, 1.0, -dz));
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
uniform float uNight;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  float facing = dot(N, V);
  bool underwater = cameraPosition.y < 0.15;
  if (underwater) {
    N = -N;
    facing = dot(N, V);
  }
  float fres = pow(1.0 - clamp(abs(facing), 0.0, 1.0), 3.0);
  float shimmer = sin(vWorld.x * 0.35 + uTime * 1.7) * sin(vWorld.z * 0.31 - uTime * 1.3);
  vec3 col;
  if (!underwater) {
    vec3 sky = mix(vec3(0.55, 0.78, 0.92), vec3(0.18, 0.42, 0.7), clamp(N.y, 0.0, 1.0));
    col = mix(uDeepColor, uShallowColor, 0.45 + shimmer * 0.08);
    col = mix(col, sky, fres * 0.72);
    float spec = pow(max(dot(reflect(-normalize(uSunDir), N), V), 0.0), 80.0);
    col += vec3(1.0, 0.95, 0.8) * spec * (1.0 - uNight);
  } else {
    vec3 viewDir = normalize(vWorld - cameraPosition);
    float lookUp = clamp(viewDir.y, 0.0, 1.0);
    float snell = smoothstep(0.18, 0.62, lookUp);
    vec3 skyWin = mix(vec3(0.35, 0.62, 0.78), vec3(0.78, 0.92, 0.98), snell);
    vec3 ceiling = mix(uDeepColor * 0.9, skyWin, snell);
    ceiling += vec3(0.2, 0.3, 0.26) * shimmer * (0.25 + snell * 0.6);
    float spec = pow(max(dot(reflect(normalize(uSunDir), N), V), 0.0), 36.0);
    col = ceiling + vec3(0.85, 0.95, 1.0) * spec * 0.4;
  }
  col *= mix(1.0, 0.28, uNight);
  float alpha = underwater ? mix(0.55, 0.28, clamp(normalize(vWorld - cameraPosition).y, 0.0, 1.0)) : 0.72;
  gl_FragColor = vec4(col, alpha);
}
`

export const SEABED_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vColor;
void main() {
  vColor = color;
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
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vColor;

float caustic(vec2 p, float t) {
  vec2 uv = p * 0.16;
  float c = sin(uv.x * 6.2 + t * 1.25) * sin(uv.y * 5.4 - t * 1.05);
  c += sin((uv.x + uv.y) * 4.1 - t * 0.8) * 0.55;
  c += sin((uv.x - uv.y) * 7.3 + t * 1.4) * 0.35;
  return smoothstep(0.15, 0.95, c * 0.45 + 0.5);
}

void main() {
  vec3 N = normalize(vNormalW);
  float ndl = max(dot(N, normalize(uSunDir)), 0.0);
  float depth = max(0.0, -vWorld.y);
  float atten = exp(-depth * 0.011);
  float cau = caustic(vWorld.xz, uTime) * uCaustic * atten * max(N.y, 0.0);
  vec3 col = vColor * (0.34 + ndl * 0.72 * atten);
  col += vec3(0.55, 0.82, 0.72) * cau * 0.85;
  col *= mix(1.0, 0.42, uNight);
  float dist = length(vWorld - cameraPosition);
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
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
  float sway = sin(uTime * 1.15 + aPhase + p.y * 0.35) * 0.42 * max(p.y, 0.0);
  float sway2 = cos(uTime * 0.9 + aPhase * 1.7 + p.y * 0.22) * 0.22 * max(p.y, 0.0);
  p.x += sway;
  p.z += sway2;
  vec4 local = vec4(p, 1.0);
  #ifdef USE_INSTANCING
    local = instanceMatrix * local;
  #endif
  vec4 world = modelMatrix * local;
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const KELP_FRAG = /* glsl */ `
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uNight;
uniform vec3 uColor;
uniform vec3 uGlow;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec2 vUv;
void main() {
  float tip = smoothstep(0.55, 1.0, vUv.y);
  vec3 col = mix(uColor, uGlow, tip * 0.65);
  float ndl = 0.55 + 0.45 * max(vNormalW.y, 0.0);
  col *= ndl * mix(1.0, 0.55, uNight);
  col += uGlow * tip * 0.55;
  float dist = length(vWorld - cameraPosition);
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}
`

export const SHAFT_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const SHAFT_FRAG = /* glsl */ `
uniform float uTime;
uniform float uNight;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
  float fade = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
  float flicker = 0.75 + 0.25 * sin(uTime * 0.7 + vWorld.x * 0.05);
  float a = edge * fade * 0.09 * flicker * (1.0 - uNight * 0.7);
  gl_FragColor = vec4(0.75, 0.92, 1.0, a);
}
`
