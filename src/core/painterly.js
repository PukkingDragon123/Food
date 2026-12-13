import { Effect, EffectAttribute, BlendFunction } from 'postprocessing';
import { Uniform, Vector2, Vector3, RepeatWrapping } from 'three';

/**
 * Crumbcraft final grade: a clean, photographic finish (gentle split tone, soft S-curve, light vignette,
 * fine film grain). The paint/paper looks only switch on for memories (photo replays).
 * Runs after tone mapping (display-referred).
 */
const frag = /* glsl */`
uniform float uPaint;      // kuwahara blend 0..1
uniform float uSharp;      // contrast-adaptive sharpening 0..1
uniform float uInk;        // edge darkening
uniform float uPaperAmt;
uniform float uGrain;
uniform float uVignette;
uniform float uTime;
uniform float uMemory;     // nostalgic memory mode 0..1
uniform float uExposure;
uniform vec3 uShadowTint;
uniform vec3 uHighTint;
uniform sampler2D uPaper;
uniform vec2 uRes;

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

vec3 kuwahara(vec2 uv) {
  vec2 px = 1.0 / uRes;
  vec3 m0 = vec3(0.), m1 = vec3(0.), m2 = vec3(0.), m3 = vec3(0.);
  vec3 s0 = vec3(0.), s1 = vec3(0.), s2 = vec3(0.), s3 = vec3(0.);
  // radius 2, overlapping quadrants
  for (int j = -2; j <= 0; j++) for (int i = -2; i <= 0; i++) {
    vec3 c = texture2D(inputBuffer, uv + vec2(i, j) * px * 1.25).rgb; m0 += c; s0 += c * c; }
  for (int j = -2; j <= 0; j++) for (int i = 0; i <= 2; i++) {
    vec3 c = texture2D(inputBuffer, uv + vec2(i, j) * px * 1.25).rgb; m1 += c; s1 += c * c; }
  for (int j = 0; j <= 2; j++) for (int i = 0; i <= 2; i++) {
    vec3 c = texture2D(inputBuffer, uv + vec2(i, j) * px * 1.25).rgb; m2 += c; s2 += c * c; }
  for (int j = 0; j <= 2; j++) for (int i = -2; i <= 0; i++) {
    vec3 c = texture2D(inputBuffer, uv + vec2(i, j) * px * 1.25).rgb; m3 += c; s3 += c * c; }
  m0 /= 9.; m1 /= 9.; m2 /= 9.; m3 /= 9.;
  float v0 = luma(abs(s0 / 9. - m0 * m0)), v1 = luma(abs(s1 / 9. - m1 * m1));
  float v2 = luma(abs(s2 / 9. - m2 * m2)), v3 = luma(abs(s3 / 9. - m3 * m3));
  // generalized (soft) selection instead of hard min -> no blocky artifacts
  float w0 = 1. / (1. + pow(v0 * 900., 2.)), w1 = 1. / (1. + pow(v1 * 900., 2.));
  float w2 = 1. / (1. + pow(v2 * 900., 2.)), w3 = 1. / (1. + pow(v3 * 900., 2.));
  return (m0 * w0 + m1 * w1 + m2 * w2 + m3 * w3) / (w0 + w1 + w2 + w3);
}

// AMD-style contrast-adaptive sharpening: restores texture detail lost to upscaling/AA without halos on edges
vec3 cas(vec2 uv, vec3 c) {
  vec2 px = 1.0 / uRes;
  vec3 a = texture2D(inputBuffer, uv + vec2(0.0, -px.y)).rgb;
  vec3 b = texture2D(inputBuffer, uv + vec2(-px.x, 0.0)).rgb;
  vec3 d = texture2D(inputBuffer, uv + vec2(px.x, 0.0)).rgb;
  vec3 e = texture2D(inputBuffer, uv + vec2(0.0, px.y)).rgb;
  vec3 mn = min(c, min(min(a, b), min(d, e)));
  vec3 mx = max(c, max(max(a, b), max(d, e)));
  vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0));
  // only real detail gets sharpened: below ~2% local contrast it is noise (grain, shading dither) and is left alone
  vec3 cn = mx - mn;
  vec3 w = -amp * mix(0.08, 0.2, uSharp) * smoothstep(0.018, 0.06, max(cn.r, max(cn.g, cn.b)));
  return max((c + (a + b + d + e) * w) / (1.0 + 4.0 * w), 0.0);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 base = (uSharp > 0.001 ? cas(uv, inputColor.rgb) : inputColor.rgb) * uExposure;
  vec3 col = base;
  float l = luma(base);
  // the soft paint and paper looks are reserved for memories (photo replays); live play stays photographic
  if (uPaint > 0.001) col = mix(col, kuwahara(uv) * uExposure, uPaint);
  if (uPaperAmt > 0.001) {
    float paper = texture2D(uPaper, uv * uRes / 1024.0).r;
    col *= 1.0 + (paper - 0.5) * uPaperAmt * (0.55 + 0.9 * (1.0 - l));
  }

  // split tone grade (input is linear, post tone-map): cool shadows, warm creamy highlights, no lift
  float lc = luma(col);
  col = mix(col, col * uShadowTint, (1.0 - smoothstep(0.0, 0.16, lc)) * 0.3);
  col = mix(col, col * uHighTint, smoothstep(0.22, 0.9, lc) * 0.3);
  // gentle filmic S-curve in display space
  vec3 pc = pow(max(col, 0.0), vec3(1.0 / 2.2));
  pc = mix(pc, pc * pc * (3.0 - 2.0 * pc), 0.08);
  col = pow(pc, vec3(2.2));
  lc = luma(col);
  col = max(mix(vec3(lc), col, 1.04), 0.0);

  // memory mode: faded film, warm, soft
  if (uMemory > 0.001) {
    vec3 film = vec3(luma(col)) * vec3(1.08, 0.98, 0.84) * 0.92 + vec3(0.07, 0.05, 0.03);
    col = mix(col, mix(col, film, 0.55), uMemory);
  }

  // vignette (soft, oval)
  vec2 d = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  float vig = smoothstep(1.15, 0.25, length(d) * (1.0 + uMemory * 0.25));
  col *= mix(1.0, vig, uVignette);

  // film grain (luma-weighted, animated)
  float g = hash12(uv * uRes + fract(uTime * 37.0) * 1000.0) - 0.5;
  col += g * uGrain * (0.6 + 0.8 * (1.0 - lc)) * (1.0 + uMemory * 1.5);

  outputColor = vec4(clamp(col, 0.0, 1.0), inputColor.a);
}
`;

export class PainterlyEffect extends Effect {
  constructor(paperTex) {
    paperTex.wrapS = paperTex.wrapT = RepeatWrapping;
    super('PainterlyEffect', frag, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map([
        ['uPaint', new Uniform(0)],
        ['uSharp', new Uniform(0.55)],
        ['uInk', new Uniform(0)],
        ['uPaperAmt', new Uniform(0)],
        ['uGrain', new Uniform(0.008)],
        ['uVignette', new Uniform(0.22)],
        ['uTime', new Uniform(0)],
        ['uMemory', new Uniform(0)],
        ['uExposure', new Uniform(1)],
        ['uShadowTint', new Uniform(new Vector3(0.88, 0.92, 1.05))],
        ['uHighTint', new Uniform(new Vector3(1.04, 1.0, 0.92))],
        ['uPaper', new Uniform(paperTex)],
        ['uRes', new Uniform(new Vector2(1, 1))],
      ]),
    });
  }
  setSize(w, h) { this.uniforms.get('uRes').value.set(w, h); }
  update(renderer, inputBuffer, dt) { this.uniforms.get('uTime').value += dt; }
}
