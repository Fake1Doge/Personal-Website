/**
 * Curved helmet-visor post-processing pass with MSAA WebGL2 target,
 * subtle optical bloom, outer-corner chromatic dispersion, ultra-faint
 * corner glass glint/reticle hairline, ACES filmic tone mapping & sRGB encode.
 */

const VISOR_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const VISOR_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uEnabled;
  uniform float uSunrise;
  uniform float uCurvature;
  uniform float uVignette;
  uniform float uAberration;
  uniform float uGrain;
  uniform float uBloom;

  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 acesFilm(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  vec3 linearToSRGB(vec3 lin) {
    vec3 c = max(lin, vec3(0.0));
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  vec2 barrelDistort(vec2 uv, float k) {
    vec2 centered = uv * 2.0 - 1.0;
    float r2 = dot(centered, centered);
    float zoom = 1.0 - k * 0.36;
    vec2 warped = centered * zoom * (1.0 + k * r2);
    return warped * 0.5 + 0.5;
  }

  float roundedBoxSDF(vec2 p, vec2 halfSize, float radius) {
    vec2 q = abs(p) - halfSize + vec2(radius);
    return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - radius;
  }

  vec3 bloomTap(vec2 uv, vec2 offset) {
    vec2 suv = clamp(uv + offset, vec2(0.001), vec2(0.999));
    vec3 s = max(texture2D(tDiffuse, suv).rgb, vec3(0.0));
    float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
    float bright = max(lum - 0.54, 0.0);
    return s * (bright / max(lum, 0.0001));
  }

  vec3 sampleBloom8(vec2 uv, vec2 invRes, float strength) {
    // Unrolled 8-tap circular two-ring bright-pass bloom (GLSL ES 1.00 safe)
    vec2 r1 = invRes * 2.8;
    vec2 r2 = invRes * 6.8 * 0.7071;
    vec3 accum = vec3(0.0);
    accum += bloomTap(uv, vec2( r1.x,  0.0));
    accum += bloomTap(uv, vec2(-r1.x,  0.0));
    accum += bloomTap(uv, vec2( 0.0,  r1.y));
    accum += bloomTap(uv, vec2( 0.0, -r1.y));
    accum += bloomTap(uv, vec2( r2.x,  r2.y));
    accum += bloomTap(uv, vec2(-r2.x,  r2.y));
    accum += bloomTap(uv, vec2( r2.x, -r2.y));
    accum += bloomTap(uv, vec2(-r2.x, -r2.y));
    return (accum * 0.125) * strength;
  }

  void main() {
    vec2 res = max(uResolution, vec2(1.0));
    vec2 invRes = 1.0 / res;
    float enabled = clamp(uEnabled, 0.0, 1.0);
    float aspect = res.x / res.y;

    // Gentle helmet-visor barrel distortion when enabled
    float k = uCurvature * enabled;
    vec2 uv = barrelDistort(vUv, k);
    vec2 safeUv = clamp(uv, vec2(0.001), vec2(0.999));

    // Centered coordinates & radial distance for outer-corner effects
    vec2 c = vUv * 2.0 - 1.0;
    float rNorm = clamp(length(c) * 0.7071, 0.0, 1.0);

    // Virtually zero aberration in center, delicate cyan/amber dispersion at outer corners
    float edgeWeight = pow(max(rNorm, 1e-5), 3.2);
    vec2 abOffset = normalize(c + vec2(1e-5)) * edgeWeight * uAberration * enabled;
    vec2 uvR = clamp(safeUv + abOffset, vec2(0.001), vec2(0.999));
    vec2 uvB = clamp(safeUv - abOffset, vec2(0.001), vec2(0.999));

    vec3 col;
    if (enabled > 0.001 && uAberration > 0.0) {
      col.r = texture2D(tDiffuse, uvR).r;
      col.g = texture2D(tDiffuse, safeUv).g;
      col.b = texture2D(tDiffuse, uvB).b;
    } else {
      col = texture2D(tDiffuse, safeUv).rgb;
    }

    // 8-tap soft optical bloom on desktop (uBloom == 0.0 skips completely on mobile)
    if (uBloom > 0.001 && enabled > 0.001) {
      float bloomBoost = uBloom * enabled * (1.0 + uSunrise * 0.36);
      col += sampleBloom8(safeUv, invRes, bloomBoost);
    }

    // Subtle visor corner glass glint & ultra-faint inner bevel hairline (no CRT scanlines)
    if (enabled > 0.001) {
      vec3 accentTint = mix(vec3(0.27, 0.89, 1.0), vec3(1.0, 0.71, 0.42), uSunrise);

      // Soft curved diagonal glass reflection tucked near top-left & bottom-right corners
      vec2 aspC = vec2(c.x * min(aspect, 1.6), c.y);
      float glintCorner = smoothstep(0.66, 1.25, length(aspC));
      float sheenA = (c.x * 0.7 + c.y * 0.85 - 0.92) * 3.8;
      float sheenB = (c.x * 0.7 + c.y * 0.85 + 1.05) * 4.5;
      float sheenDiag = exp(-(sheenA * sheenA));
      float sheenOpp = exp(-(sheenB * sheenB)) * 0.55;
      col += mix(vec3(0.68, 0.86, 1.0), accentTint, 0.35) * (sheenDiag + sheenOpp) * glintCorner * 0.045 * enabled;

      // Rounded helmet-visor dark bezel mask & delicate inner glass bevel
      vec2 pAspect = vec2(c.x * aspect, c.y);
      vec2 halfBox = vec2(aspect * 0.985, 0.985);
      float cornerRad = min(aspect, 1.0) * 0.145;
      float sdf = roundedBoxSDF(pAspect, halfBox, cornerRad);

      // Outer bezel mask (cleanly open when enabled == 0)
      float bezelMask = 1.0 - smoothstep(-0.006, 0.022, sdf);
      float rimDist = (sdf + 0.012) * 140.0;
      float innerRimLine = exp(-(rimDist * rimDist)) * 0.085;
      col += accentTint * innerRimLine * enabled;

      // Ultra-faint reticle hairlines tucked strictly in outer corners (center razor clean)
      vec2 ac = abs(c);
      float cornerZone = smoothstep(0.82, 0.91, ac.x) * smoothstep(0.76, 0.86, ac.y);
      float hLine = (1.0 - smoothstep(0.0, 0.0028, abs(ac.y - 0.85))) * step(0.86, ac.x) * step(ac.x, 0.915);
      float vLine = (1.0 - smoothstep(0.0, 0.0028, abs(ac.x - 0.915))) * step(0.78, ac.y) * step(ac.y, 0.85);
      col += accentTint * max(hLine, vLine) * cornerZone * 0.14 * enabled;

      // Subtle vignette darkening around outer perimeter
      float vig = 1.0 - smoothstep(0.45, 1.18, rNorm) * uVignette * enabled;
      col *= vig;

      // Blend cleanly into dark visor frame around rounded corners
      vec3 bezelCol = vec3(0.006, 0.009, 0.016);
      col = mix(bezelCol, col, mix(1.0, bezelMask, enabled));
    }

    // ACES filmic tone mapping
    vec3 mapped = acesFilm(max(col, vec3(0.0)));

    // Subtle analog film grain (attenuated in highlights, zero when disabled)
    if (uGrain > 0.0 && enabled > 0.001) {
      float lum = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
      float n = hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 197.1) - 0.5;
      mapped += n * uGrain * enabled * (1.0 - lum * 0.55);
    }

    // Exact linear → sRGB encode
    vec3 outRgb = linearToSRGB(clamp(mapped, 0.0, 1.0));
    gl_FragColor = vec4(outRgb, 1.0);
  }
`;

export function createVisorPass(THREE, width, height, { mobile = false, isWebGL2 = true } = {}) {
  const safeW = Math.max(1, Math.floor(width || 1));
  const safeH = Math.max(1, Math.floor(height || 1));

  const renderTarget = new THREE.WebGLRenderTarget(safeW, safeH, {
    type: isWebGL2 && !mobile ? THREE.HalfFloatType : THREE.UnsignedByteType,
    samples: isWebGL2 ? (mobile ? 0 : 4) : 0,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
  });

  const uniforms = {
    tDiffuse: { value: renderTarget.texture },
    uResolution: { value: new THREE.Vector2(safeW, safeH) },
    uTime: { value: 0 },
    uEnabled: { value: 1.0 },
    uSunrise: { value: 0.0 },
    uCurvature: { value: mobile ? 0.01 : 0.022 },
    uVignette: { value: mobile ? 0.30 : 0.42 },
    uAberration: { value: mobile ? 0.0008 : 0.0018 },
    uGrain: { value: mobile ? 0.006 : 0.009 },
    uBloom: { value: mobile ? 0.0 : 0.32 },
  };

  const quadScene = new THREE.Scene();
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VISOR_VERTEX_SHADER,
    fragmentShader: VISOR_FRAGMENT_SHADER,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const quadMesh = new THREE.Mesh(quadGeo, quadMat);
  quadMesh.frustumCulled = false;
  quadScene.add(quadMesh);

  function render(renderer, scene, camera) {
    uniforms.tDiffuse.value = renderTarget.texture;

    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;

    renderer.setRenderTarget(renderTarget);
    renderer.autoClear = true;
    renderer.clear(true, true, false);
    renderer.render(scene, camera);

    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = true;
    renderer.render(quadScene, quadCamera);

    renderer.autoClear = prevAutoClear;
  }

  function setSize(w, h) {
    const nw = Math.max(1, Math.floor(w || 1));
    const nh = Math.max(1, Math.floor(h || 1));
    renderTarget.setSize(nw, nh);
    uniforms.uResolution.value.set(nw, nh);
  }

  function dispose() {
    renderTarget.dispose();
    quadGeo.dispose();
    quadMat.dispose();
  }

  return { renderTarget, uniforms, render, setSize, dispose };
}
