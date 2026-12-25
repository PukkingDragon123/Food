import { Effect, EffectAttribute, BlendFunction } from 'postprocessing';
import { Uniform, Vector2, Vector3, Vector4, Matrix4, Color } from 'three';

/**
 * Film curve: linear and saturated through the mids, a soft shoulder that keeps hue, clean blacks. AgX greyed the
 * whole flat; this holds the colour of food and lets sunlit things bloom to cream instead of white.
 */
export class FilmCurve extends Effect {
  constructor() {
    super('FilmCurve', /* glsl */`
      uniform float uExposure, uVibrance;
      float shoulder(float v) { const float a = 0.46; return v <= a ? v : a + (1.0 - a) * (1.0 - exp(-(v - a) / (1.0 - a) * 0.86)); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 x = max(inputColor.rgb, 0.0) * uExposure;
        float pk = max(max(x.r, x.g), max(x.b, 1e-5));
        vec3 perChannel = vec3(shoulder(x.r), shoulder(x.g), shoulder(x.b));
        vec3 huePreserved = x / pk * shoulder(pk);
        vec3 c = mix(huePreserved, perChannel, mix(0.45, 1.0, smoothstep(0.7, 2.2, pk)));     // glare burns out to white, never to a coloured ring
        // vibrance: lifts quiet colours, leaves loud ones alone
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)), mx = max(max(c.r, c.g), c.b), mn = min(min(c.r, c.g), c.b);
        float sat = (mx - mn) / max(mx, 1e-4);
        c = max(mix(vec3(l), c, 1.0 + uVibrance * (1.0 - sat)), 0.0);
        outputColor = vec4(c, inputColor.a);
      }`, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['uExposure', new Uniform(1)], ['uVibrance', new Uniform(0.1)]]) });
  }
}

/**
 * Sunlight you can see: air marched against the window openings themselves (each opening is a rectangle on a wall,
 * so a point is lit when its ray back toward the light passes through it). Up to two openings.
 */
export class SunShafts extends Effect {
  constructor(camera) {
    super('SunShafts', /* glsl */`
      uniform mat4 uInvProj, uCamWorld; uniform vec3 uCam; uniform float uTime, uDensity;
      uniform vec3 uDir[2]; uniform vec4 uRect[2]; uniform vec2 uPlane[2]; uniform vec3 uCol[2]; uniform vec2 uBar[2];
      float sh31(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float svn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
        return mix(mix(mix(sh31(i), sh31(i + vec3(1,0,0)), f.x), mix(sh31(i + vec3(0,1,0)), sh31(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(sh31(i + vec3(0,0,1)), sh31(i + vec3(1,0,1)), f.x), mix(sh31(i + vec3(0,1,1)), sh31(i + vec3(1,1,1)), f.x), f.y), f.z); }
      // uPlane = (axis 0:x 1:z, coordinate); uRect = (min across, max across, min y, max y); uBar = (sash bar centre, half width)
      float open(int i, vec3 p) {
        bool ax = uPlane[i].x < .5; float here = ax ? p.x : p.z, d = ax ? uDir[i].x : uDir[i].z, k = (uPlane[i].y - here) / d;
        if (k < 0.) return 0.;
        vec3 q = p + uDir[i] * k; float a = ax ? q.z : q.x, s = 0.012 + k * 0.012;       // the edge softens with distance
        float r = smoothstep(uRect[i].x - s, uRect[i].x + s, a) * smoothstep(uRect[i].y + s, uRect[i].y - s, a)
                * smoothstep(uRect[i].z - s, uRect[i].z + s, q.y) * smoothstep(uRect[i].w + s, uRect[i].w - s, q.y);
        return r * smoothstep(uBar[i].y - s, uBar[i].y + s, abs(a - uBar[i].x));
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        outputColor = inputColor;
        if (uDensity <= 0.) return;
        vec4 v = uInvProj * vec4(uv * 2. - 1., depth * 2. - 1., 1.); v /= v.w;
        vec3 w = (uCamWorld * vec4(v.xyz, 1.)).xyz, dir = w - uCam; float len = min(length(dir), 7.5); dir = normalize(dir);
        float dt = len / 16., j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec3 sum = vec3(0.);
        for (int s = 0; s < 16; s++) {
          vec3 p = uCam + dir * dt * (float(s) + j);
          float a = open(0, p), b = open(1, p);
          if (a + b < .001) continue;
          float haze = .55 + .9 * svn(p * 1.7 + vec3(uTime * .03, -uTime * .017, uTime * .021));
          sum += (uCol[0] * a + uCol[1] * b) * haze;
        }
        // light scatters forward: beams glow when you look toward the window and thin out behind you
        float f0 = .35 + 1.3 * pow(max(dot(dir, uDir[0]), 0.), 3.), f1 = .35 + 1.3 * pow(max(dot(dir, uDir[1]), 0.), 3.);
        outputColor.rgb += sum * dt * uDensity * max(f0, f1);
      }`, {
      blendFunction: BlendFunction.NORMAL, attributes: EffectAttribute.DEPTH,
      uniforms: new Map([
        ['uInvProj', new Uniform(new Matrix4())], ['uCamWorld', new Uniform(new Matrix4())], ['uCam', new Uniform(new Vector3())],
        ['uTime', new Uniform(0)], ['uDensity', new Uniform(0)],
        ['uDir', new Uniform([new Vector3(0, 1, 0), new Vector3(0, 1, 0)])], ['uRect', new Uniform([new Vector4(), new Vector4()])],
        ['uPlane', new Uniform([new Vector2(), new Vector2()])], ['uCol', new Uniform([new Color(0), new Color(0)])], ['uBar', new Uniform([new Vector2(99, 0), new Vector2(99, 0)])],
      ]),
    });
    this.camera = camera;
  }
  /** openings: [{dir (toward the light), axis:'x'|'z', at, across:[a,b], y:[a,b], color, bar:[centre, half]}] */
  set(openings, density) {
    const U = (k) => this.uniforms.get(k).value;
    for (let i = 0; i < 2; i++) {
      const o = openings[i];
      if (!o) { U('uRect')[i].set(0, 0, 0, 0); U('uCol')[i].setRGB(0, 0, 0); U('uDir')[i].set(0.577, 0.577, 0.577); continue; }
      U('uDir')[i].copy(o.dir); U('uPlane')[i].set(o.axis === 'x' ? 0 : 1, o.at); U('uRect')[i].set(o.across[0], o.across[1], o.y[0], o.y[1]);
      U('uCol')[i].copy(o.color); U('uBar')[i].set(o.bar?.[0] ?? 99, o.bar?.[1] ?? 0);
    }
    this.uniforms.get('uDensity').value = density;
  }
  update(r, b, dt) {
    const U = this.uniforms, c = this.camera;
    U.get('uInvProj').value.copy(c.projectionMatrixInverse); U.get('uCamWorld').value.copy(c.matrixWorld);
    U.get('uCam').value.setFromMatrixPosition(c.matrixWorld); U.get('uTime').value += dt;
  }
}
