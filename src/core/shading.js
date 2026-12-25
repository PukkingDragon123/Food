import * as THREE from 'three';

/**
 * Painted light. Every lit material in the game goes through these three changes to three's physical model:
 *  - the terminator is a short warm band instead of a grey ramp, and the lit side is a little flatter (cel-soft);
 *  - penumbras carry colour: red light survives furthest into a shadow edge, the way it does in skin, dough and paper.
 *  - a sun glint has a ceiling, so glaze and honey shine without going white.
 * Everything else stays physical, so food and ceramics still read as real things.
 */
const C = THREE.ShaderChunk;
let done = false;
export function installPaintedLight() {
  if (done) return; done = true;
  const swap = (k, a, b) => { if (!(a instanceof RegExp ? a.test(C[k]) : C[k].includes(a))) throw new Error('shading: chunk changed: ' + k); C[k] = C[k].replace(a, b); };
  // three takes 5 taps with per-pixel noise: on small food the penumbra shows as a dither grid. 14 taps, less turn.
  const five = /shadow = \(\s*(texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( \d, 5, phi \) \* radius, shadowCoord\.z \) \)\s*\+?\s*){5}\) \* 0\.2;/;
  swap('shadowmap_pars_fragment', five, 'shadow = 0.0; for ( int i = 0; i < 14; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 14, phi * 0.35 ) * radius, shadowCoord.z ) ); shadow /= 14.0;');
  C.lights_pars_begin = /* glsl */`
vec3 paintShadow( const in float s ) { return vec3( pow( s, 0.66 ), pow( s, 0.98 ), pow( s, 1.22 ) ); }
vec3 paintDiffuse( const in float x ) {
  float t = clamp( ( x + 0.14 ) / 1.14, 0.0, 1.0 );
  float lit = mix( t, smoothstep( 0.0, 0.8, t ), 0.38 );
  return lit * mix( vec3( 1.12, 0.66, 0.46 ), vec3( 1.0 ), smoothstep( 0.0, 0.42, t ) );
}
` + C.lights_pars_begin;
  C.lights_fragment_begin = C.lights_fragment_begin.replace(/\? (get(?:Point)?Shadow\([^;]*\)) : 1\.0;/g, '? paintShadow( $1 ) : vec3( 1.0 );');
  if (!C.lights_fragment_begin.includes('paintShadow')) throw new Error('shading: shadow chunk changed');
  // the diffuse lobe alone gets the painted ramp; speculars keep the true cosine
  swap('lights_physical_pars_fragment', 'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;',
    'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;\n\tirradiance = paintDiffuse( dot( geometryNormal, directLight.direction ) ) * directLight.color;');
  // a highlight is a small bright mark, never a hole burnt through the texture: the sun's mirror image rolls off
  C.lights_pars_begin = /* glsl */`
vec3 calmGlint( const in vec3 s ) { float p = max( max( s.r, s.g ), max( s.b, 1e-5 ) ); return p <= 0.32 ? s : s * ( ( 0.32 + 0.46 * ( 1.0 - exp( -( p - 0.32 ) / 0.46 ) ) ) / p ); }
` + C.lights_pars_begin;
  C.lights_fragment_end += /* glsl */`
#ifdef STANDARD
  reflectedLight.directSpecular = calmGlint( reflectedLight.directSpecular );
  #ifdef USE_CLEARCOAT
    clearcoatSpecularDirect = calmGlint( clearcoatSpecularDirect );
  #endif
#endif
`;
}
installPaintedLight();
