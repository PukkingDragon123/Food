import { Effect, EffectAttribute, BlendFunction } from 'postprocessing';
import { Uniform, Vector2, Vector3, RepeatWrapping } from 'three';

/**
 * Crumbcraft "soft painterly finish": a light-touch generalized Kuwahara (paint
 * flattening that preserves edges), warm ink edges, paper tooth & pigment
 * granulation, split-tone grade, halation-friendly vignette and film grain.
 * Runs after tone mapping (display-referred).
 */
const frag = /* glsl */`
uniform float uPaint;      // kuwahara blend 0..1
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

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  // subtle lens chromatic fringe toward the edges
  vec2 cd = (uv - 0.5) * 0.0016;
  vec3 base = vec3(texture2D(inputBuffer, uv + cd).r, inputColor.g, texture2D(inputBuffer, uv - cd).b) * uExposure;
  vec3 col = mix(base, kuwahara(uv) * uExposure, uPaint);

  // warm ink edges from luminance gradient (soft, sparse)
  vec2 px = 1.0 / uRes;
  float l = luma(base);
  float lx = luma(texture2D(inputBuffer, uv + vec2(px.x * 1.5, 0.)).rgb) - luma(texture2D(inputBuffer, uv - vec2(px.x * 1.5, 0.)).rgb);
  float ly = luma(texture2D(inputBuffer, uv + vec2(0., px.y * 1.5)).rgb) - luma(texture2D(inputBuffer, uv - vec2(0., px.y * 1.5)).rgb);
  float edge = smoothstep(0.06, 0.32, length(vec2(lx, ly)));
  col = mix(col, col * vec3(0.62, 0.5, 0.42), edge * uInk);

  // paper tooth: pigment settles in paper valleys, more in mid/darks
  vec2 puv = uv * uRes / 1024.0;
  float paper = texture2D(uPaper, puv).r;
  float gran = (paper - 0.5) * uPaperAmt;
  col *= 1.0 + gran * (0.55 + 0.9 * (1.0 - l));
  col += (paper - 0.5) * uPaperAmt * 0.05;

  // split tone grade (input is linear, post tone-map): cool shadows, warm creamy highlights, no lift
  float lc = luma(col);
  col = mix(col, col * uShadowTint, (1.0 - smoothstep(0.0, 0.16, lc)) * 0.55);
  col = mix(col, col * uHighTint, smoothstep(0.22, 0.9, lc) * 0.5);
  // gentle filmic S-curve in display space
  vec3 pc = pow(max(col, 0.0), vec3(1.0 / 2.2));
  pc = mix(pc, pc * pc * (3.0 - 2.0 * pc), 0.16);
  col = pow(pc, vec3(2.2));
  lc = luma(col);
  col = max(mix(vec3(lc), col, 1.07), 0.0);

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
        ['uPaint', new Uniform(0.42)],
        ['uInk', new Uniform(0.22)],
        ['uPaperAmt', new Uniform(0.07)],
        ['uGrain', new Uniform(0.028)],
        ['uVignette', new Uniform(0.55)],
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
