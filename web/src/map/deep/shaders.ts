import { COAST_FOAM, LATER, TERRAIN, rgb, type Rgb } from "../palette";

const paint = (color: Rgb) => `vec3(${color.map((part) => (part / 255).toFixed(4)).join(",")})`;

const SHARED = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
uniform vec3 uLook;      // the spot in the middle of the view
uniform vec4 uEye;       // distance, sine and cosine of the lean, pixels per cell
uniform vec2 uView;      // canvas size in pixels
uniform vec2 uLow;       // size of the small picture
uniform vec2 uMap;       // map size in cells
uniform float uRise;     // how much the hills stick out
uniform float uTime;
uniform float uSnap;
uniform sampler2D uHeight;
uniform sampler2D uDrape; // the flat map
uniform sampler2D uOver;  // night and smog
const vec3 SUN = vec3(-0.58, 0.30, 0.757);
const vec3 FOG = ${paint(rgb(COAST_FOAM))};
const vec3 NIGHT = ${paint(rgb(LATER.night))};

float hash(ivec2 p) {
  uvec2 u = uvec2(p) * uvec2(1597334673u, 3812015801u);
  uint n = (u.x ^ u.y ^ (u.x >> 15)) * 1597334673u;
  return float(n ^ (n >> 16)) * (1.0 / 4294967295.0);
}
float noise(vec2 p) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + ivec2(1, 0)), f.x), mix(hash(i + ivec2(0, 1)), hash(i + ivec2(1, 1)), f.x), f.y);
}
float corner(ivec2 p) { return texelFetch(uHeight, clamp(p, ivec2(0), ivec2(uMap)), 0).r; }
float ground(vec2 p) {
  if (p.x < 0.0 || p.y < 0.0 || p.x > uMap.x || p.y > uMap.y) return 0.0;
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  return mix(mix(corner(i), corner(i + ivec2(1, 0)), f.x), mix(corner(i + ivec2(0, 1)), corner(i + ivec2(1, 1)), f.x), f.y) * uRise;
}
float bayer(vec2 p) {
  ivec2 i = ivec2(p) & 3;
  int table[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(table[i.y * 4 + i.x]) + 0.5) / 16.0;
}
`;

const PROJECT = `
vec4 project(vec3 p) {
  vec3 r = p - uLook;
  float up = r.z * uEye.y - r.y * uEye.z;
  float depth = uEye.x - r.y * uEye.y - r.z * uEye.z;
  float near = uEye.x * 0.15, far = uEye.x * 6.0;
  vec4 c = vec4(vec2(r.x, up) * uEye.w * uEye.x * 2.0 / uView, ((far + near) * depth - 2.0 * far * near) / (far - near), depth);
  // Old consoles could only put corners on whole pixels.
  if (uSnap > 0.5 && c.w > 0.0) c.xy = floor(c.xy / c.w * uLow * 0.5 + 0.5) / (uLow * 0.5) * c.w;
  return c;
}
`;

const FINISH = `
/** Light in a few steps, with a dither pattern between them. Flat ground is exactly 1. */
float light(vec3 normal, float low, float high) {
  float raw = clamp(mix(low, 1.0, dot(normal, SUN) / SUN.z), low, high);
  return floor(raw * 10.0 + bayer(gl_FragCoord.xy) * 0.999) / 10.0;
}
vec3 haze(vec3 color, float depth) {
  float far = smoothstep(1.25, 2.7, depth / uEye.x) * 0.5 * uRise;
  return mix(color, FOG, floor(far * 8.0 + bayer(gl_FragCoord.xy)) / 8.0);
}
`;

export const LAND_VERTEX = `${SHARED}${PROJECT}
uniform vec2 uOrigin;
uniform float uStep;
uniform int uColumns;
out vec3 vAt;
out float vDepth;
void main() {
  vec2 p = uOrigin + vec2(gl_VertexID % uColumns, gl_VertexID / uColumns) * uStep;
  vAt = vec3(p, ground(p));
  gl_Position = project(vAt);
  vDepth = gl_Position.w;
}`;

export const LAND_FRAGMENT = `${SHARED}${FINISH}
uniform usampler2D uKind;
uniform float uTexels;   // small squares per cell
in vec3 vAt;
in float vDepth;
out vec4 outColor;
const vec3 FOAM = ${paint(rgb(COAST_FOAM))};
const vec3 DEEP[3] = vec3[3](${TERRAIN[0]!.map(paint).join(",")});
const vec3 SHALLOW[3] = vec3[3](${TERRAIN[1]!.map(paint).join(",")});
const vec3 ROCK[3] = vec3[3](${TERRAIN[9]!.map(paint).join(",")});
const vec3 SNOW = ${paint(TERRAIN[8]![1])};

uint kindAt(ivec2 cell) { return texelFetch(uKind, clamp(cell, ivec2(0), ivec2(uMap) - 1), 0).r; }

void main() {
  vec2 p = vAt.xy;
  if (p.x < 0.0 || p.y < 0.0 || p.x > uMap.x || p.y > uMap.y) {
    outColor = vec4(haze(DEEP[1], vDepth), 0.0);
    return;
  }
  ivec2 small = ivec2(floor(p * uTexels));
  vec2 q = (vec2(small) + 0.5) / uTexels;
  // Borders and coasts wander a little, so they do not look like stairs.
  vec2 bend = vec2(noise(q * 1.3 + 17.0), noise(q * 1.3 + 91.0)) - 0.5;
  vec2 g = q + bend * 0.95 * uRise - 0.5;
  ivec2 at = ivec2(floor(g));
  vec2 f = fract(g);
  ivec2 cells[4] = ivec2[4](at, at + ivec2(1, 0), at + ivec2(0, 1), at + ivec2(1, 1));
  float weights[4] = float[4]((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
  uint kinds[4];
  float land = 0.0, river = 0.0;
  for (int i = 0; i < 4; i++) {
    kinds[i] = kindAt(cells[i]);
    if ((kinds[i] & 15u) >= 2u) land += weights[i];
    if (kinds[i] >= 16u) river += weights[i];
  }
  bool dry = land > 0.5;
  int best = -1;
  float most = -1.0;
  for (int i = 0; i < 4; i++) {
    if (((kinds[i] & 15u) >= 2u) == dry && weights[i] > most) { best = i; most = weights[i]; }
  }
  ivec2 cell = clamp(cells[max(best, 0)], ivec2(0), ivec2(uMap) - 1);
  uint biome = kinds[max(best, 0)] & 15u;
  vec3 flatMap = texelFetch(uDrape, cell, 0).rgb;
  float speck = hash(small);
  vec3 color;
  bool stream = dry && river > 0.38;
  bool wet = !dry || stream;

  if (wet) {
    // Waves are patches of a lighter and a darker shade that drift.
    float drift = floor(uTime * 5.0) / 5.0;
    float wave = noise(q * vec2(0.9, 1.7) + vec2(drift * 0.35, drift * 0.16)) * 0.6 + noise(q * vec2(2.3, 4.1) - vec2(drift * 0.5, 0.0)) * 0.4;
    bool deep = biome == 0u && !dry;
    vec3 base = deep ? DEEP[1] : SHALLOW[1];
    color = base;
    if (wave > 0.66) color = mix(base, deep ? DEEP[2] : SHALLOW[2], 0.55);
    else if (wave < 0.34) color = deep ? DEEP[0] : SHALLOW[0];
    // Keep what the map shows on water, such as sea routes.
    vec3 other = abs(flatMap - base);
    if (!stream && max(other.r, max(other.g, other.b)) > 0.02) color = mix(color, flatMap, 0.75);
    if (!dry) {
      float beach = 0.36 + 0.1 * sin(drift * 1.6 + noise(q * 0.4) * 9.0);
      if (land > beach) color = FOAM;
      else if (land > beach - 0.12 && speck > 0.5) color = FOAM;
    }
  } else {
    vec2 e = vec2(0.8, 0.0);
    vec3 normal = normalize(vec3(ground(q - e.xy) - ground(q + e.xy), ground(q - e.yx) - ground(q + e.yx), 1.6));
    float height = vAt.z / max(uRise, 0.01);
    color = flatMap;
    float patch_ = noise(q * 0.55 + 40.0);
    float grain = speck > 0.88 ? 1.08 : speck < 0.12 ? 0.92 : 1.0;
    if (biome == 6u) grain = fract(q.y * 1.1 + noise(q * 0.7) * 2.2) < 0.22 ? 0.93 : speck > 0.95 ? 1.06 : 1.0;
    if (biome == 9u) grain = fract(height * 1.3 + noise(q) * 0.5) < 0.3 ? 0.9 : grain;
    if (biome == 2u || biome == 3u) grain *= patch_ > 0.66 ? 1.05 : patch_ < 0.3 ? 0.95 : 1.0;
    color *= mix(1.0, grain, uRise);
    // Bare rock on steep slopes, snow on high peaks.
    if (normal.z < 0.72 && biome != 8u) color = mix(color, ROCK[speck > 0.6 ? 2 : 1], 0.6 * uRise);
    float snowline = 8.6 + noise(q * 0.6) * 2.6;
    float shine = light(normal, 0.12, 1.2);
    if (biome == 9u && height > snowline && normal.z > 0.4) {
      color = mix(color, SNOW, 0.85 * uRise);
      shine = min(shine, 1.03);
    }
    color *= mix(1.0, biome == 8u ? min(shine, 1.04) : shine, uRise);
    // Wet sand at the water's edge.
    if (land < 0.72 && biome != 8u) color = mix(color, ${paint(TERRAIN[6]![1])}, 0.45 * uRise);
  }
  vec4 over = texelFetch(uOver, cell, 0);
  bool glow = max(over.r, max(over.g, over.b)) > over.a * 0.6 && over.a > 0.1;
  // From close by, a lit stretch of land is a scatter of lamps.
  if (glow && uEye.w > 5.0 && speck < min(0.965, 0.45 + uEye.w * 0.03)) color = mix(color, NIGHT, 0.46);
  else color = color * (1.0 - over.a) + over.rgb;
  outColor = vec4(haze(color, vDepth), 0.0);
}`;

/** 0 stands on the map, 1 lies on the ground, 2 is the shadow, 3 is a plant. */
export const THING_VERTEX = `${SHARED}${PROJECT}
layout(location = 0) in vec3 aSpot;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec4 aPlace; // x, y, lift, turn
layout(location = 4) in vec4 aForm;  // size, height, color pair, number from 0 to 1
uniform sampler2D uPairs;
uniform sampler2D uClear;
uniform int uUse;
uniform float uGrow;
flat out vec3 vColor;
flat out vec3 vNormal;
flat out vec4 vOver;
flat out float vId;
flat out float vSolid;
out float vDepth;
out vec2 vAt;
void main() {
  ivec2 home = clamp(ivec2(floor(aPlace.xy)), ivec2(0), ivec2(uMap) - 1);
  bool plant = uUse >= 3;
  if (plant && aForm.w < texelFetch(uClear, home, 0).r) {
    gl_Position = vec4(0.0, 0.0, 9.0, 1.0);
    return;
  }
  float s = sin(aPlace.w), c = cos(aPlace.w);
  vec2 size = uUse == 1 ? aForm.xy : aForm.xx;
  vec2 local = aSpot.xy * size * uGrow;
  local = vec2(local.x * c - local.y * s, local.x * s + local.y * c);
  float tall = aSpot.z * aForm.y * uGrow;
  vec3 p = vec3(aPlace.xy + local, 0.0);
  bool shade = uUse == 2 || uUse == 4;
  if (shade) {
    p.xy -= SUN.xy / SUN.z * max(tall + aPlace.z, 0.0) * 0.85 * uRise;
    p.z = ground(p.xy) + 0.04;
  } else if (uUse == 1) {
    p.z = ground(p.xy) + 0.06 + aSpot.z;
  } else {
    p.z = ground(aPlace.xy) + (tall + aPlace.z) * uRise;
  }
  gl_Position = project(p);
  if (!shade && uUse != 1) gl_Position.z -= 0.0004 * gl_Position.w;
  vAt = p.xy;
  vDepth = gl_Position.w;
  vNormal = vec3(aNormal.x * c - aNormal.y * s, aNormal.x * s + aNormal.y * c, aNormal.z);
  // No back sides: every face looks at the viewer.
  if (dot(vNormal, vec3(0.0, uEye.y, uEye.z)) < 0.0) vNormal = -vNormal;
  vOver = texelFetch(uOver, home, 0);
  int kind = int(aColor.a * 255.0 + 0.5);
  vec3 color = aColor.rgb;
  if (kind == 1) color = texelFetch(uPairs, ivec2(0, int(aForm.z)), 0).rgb;
  if (kind == 2) color = texelFetch(uPairs, ivec2(1, int(aForm.z)), 0).rgb;
  // Woods take on a little of the color of the land, so borders show through them.
  if (plant) color = mix(color, texelFetch(uDrape, home, 0).rgb * 0.85, 0.3);
  bool dark = vOver.a > 0.3;
  vId = plant ? 0.08 + 0.14 * aForm.w : 0.3 + 0.7 * fract(aForm.w * 7.13 + aPlace.x * 0.37 + aPlace.y * 0.61);
  if (kind == 3 && dark && hash(ivec2(aPlace.xy * 8.0) + ivec2(gl_VertexID / 6)) > 0.35) {
    color = ${paint(rgb(LATER.light))};
    vOver = vec4(0.0);
    vNormal = vec3(0.0, 0.0, 1.0);
  }
  // Color pair 99 is smoke, which thins out.
  vSolid = aForm.z > 98.0 ? aForm.w : 2.0;
  if (vSolid < 1.5) vId = 0.0;
  vColor = color * (0.94 + 0.12 * fract(aForm.w * 3.7));
}`;

export const THING_FRAGMENT = `${SHARED}${FINISH}
uniform int uUse;
flat in vec3 vColor;
flat in vec3 vNormal;
flat in vec4 vOver;
flat in float vId;
flat in float vSolid;
in float vDepth;
in vec2 vAt;
out vec4 outColor;
void main() {
  if (vSolid < bayer(gl_FragCoord.xy)) discard;
  vec3 color;
  vec4 over = vOver;
  float id = vId;
  if (uUse == 2 || uUse == 4) {
    // A shadow repaints the ground, so two shadows are never darker than one.
    ivec2 cell = clamp(ivec2(floor(vAt)), ivec2(0), ivec2(uMap) - 1);
    color = texelFetch(uDrape, cell, 0).rgb * 0.66;
    over = texelFetch(uOver, cell, 0);
    id = 0.0;
  } else {
    color = vColor * (uUse == 1 ? 1.0 : light(vNormal, 0.62, 1.08));
    if (uUse == 1) id = 0.0;
  }
  // City glow on the ground counts as night here, or walls would shine.
  bool glow = max(over.r, max(over.g, over.b)) > over.a * 0.6;
  color = glow ? mix(color, NIGHT, over.a * 0.5) : color * (1.0 - over.a) + over.rgb;
  outColor = vec4(haze(color, vDepth), id);
}`;

export const LAST_VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;

/** Blows the small picture up and draws the dark outlines around things. */
export const LAST_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uColor;
uniform sampler2D uDepth;
uniform float uPixel;
uniform vec2 uCorner;
uniform float uAway;
uniform vec2 uInk;   // outline strength for buildings and for plants
out vec4 outColor;
float depthAt(ivec2 p) {
  float near = uAway * 0.15, far = uAway * 6.0;
  return 2.0 * far * near / (far + near - (texelFetch(uDepth, p, 0).r * 2.0 - 1.0) * (far - near));
}
void main() {
  ivec2 p = ivec2((gl_FragCoord.xy - uCorner) / uPixel);
  ivec2 size = textureSize(uColor, 0);
  vec4 here = texelFetch(uColor, p, 0);
  vec3 color = here.rgb;
  if (here.a > 0.02) {
    float mine = depthAt(p);
    bool edge = false;
    ivec2 ways[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
    for (int i = 0; i < 4; i++) {
      ivec2 n = clamp(p + ways[i], ivec2(0), size - 1);
      if (abs(texelFetch(uColor, n, 0).a - here.a) > 0.012 && depthAt(n) > mine + 0.07) edge = true;
    }
    if (edge) color *= 1.0 - (here.a > 0.26 ? uInk.x : uInk.y);
  }
  // Few steps of color with a dither pattern, as on the first PlayStation.
  ivec2 i = p & 3;
  int table[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  float dither = (float(table[i.y * 4 + i.x]) + 0.5) / 16.0;
  outColor = vec4(floor(color * 56.0 + dither) / 56.0, 1.0);
}`;
