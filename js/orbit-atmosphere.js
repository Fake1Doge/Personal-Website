/**
 * Procedural atmosphere, lighting state, deep-space sky dome,
 * rising sun billboard assembly, and custom planet/ring shaders
 * for "Orbital Drift → Planetary Sunrise" (Three.js r170+).
 */

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalDir;
  void main() {
    vLocalDir = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunrise;
  uniform vec3 uRimColor;
  uniform vec3 uAmbientColor;

  varying vec3 vLocalDir;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float trigNoise3(vec3 p) {
    float n = 0.0;
    n += sin(p.x * 1.7 + p.y * 1.1) * cos(p.z * 1.5 - p.x * 0.8);
    n += 0.5 * sin(p.y * 3.1 - p.z * 2.4 + 1.3) * cos(p.x * 2.7 + p.y * 1.2);
    n += 0.25 * sin(p.z * 5.2 + p.x * 4.3 - 0.7) * cos(p.y * 4.8 - p.z * 2.1);
    return n * 0.57 + 0.5;
  }

  void main() {
    vec3 dir = normalize(vLocalDir + vec3(0.0, 1e-5, 0.0));
    vec3 sunDir = normalize(uSunDir + vec3(0.0, 1e-5, 0.0));

    // Base deep-space midnight navy (#050912 in linear space before visor linearToSRGB)
    vec3 baseDeep = vec3(0.0014, 0.0026, 0.0060);
    vec3 zenithCol = vec3(0.0006, 0.0012, 0.0032);
    float upFactor = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = mix(baseDeep, zenithCol, smoothstep(0.35, 1.0, upFactor));

    // Subtle angled galactic nebula band (velvet indigo + muted teal + faint violet)
    vec3 bandAxis = normalize(vec3(0.42, 0.78, 0.46));
    float bandDist = abs(dot(dir, bandAxis));
    float bandMask = exp(-bandDist * bandDist * 9.5);
    float drift = uTime * 0.004;
    float n1 = trigNoise3(dir * 2.6 + vec3(drift, -drift * 0.5, 0.0));
    float n2 = trigNoise3(dir * 5.4 + vec3(1.7, 3.1, -0.8));
    float nebula = bandMask * smoothstep(0.32, 0.90, n1 * 0.65 + n2 * 0.35);

    vec3 nebIndigo = vec3(0.0048, 0.0095, 0.0255);
    vec3 nebTeal = vec3(0.0036, 0.0175, 0.0265);
    vec3 nebViolet = vec3(0.0110, 0.0062, 0.0195);
    vec3 nebCol = mix(nebIndigo, nebTeal, smoothstep(0.35, 0.78, n2));
    nebCol = mix(nebCol, nebViolet, smoothstep(0.55, 0.92, n1) * 0.42);
    col += nebCol * nebula * (0.58 + 0.16 * uSunrise);

    // Subtle secondary teal cosmic haze lower-left to frame the corridor
    float hz = (dir.y + 0.12) * 3.1;
    float hazeMask = exp(-(hz * hz));
    col += uAmbientColor * hazeMask * 0.032;

    // Horizon sunrise atmospheric scatter toward uSunDir (deep eclipse -> radiant sunrise)
    float sunAlign = clamp(dot(dir, sunDir), 0.0, 1.0);
    float wideScatter = pow(max(sunAlign, 1e-5), 3.4);
    float midScatter = pow(max(sunAlign, 1e-5), 11.0);
    float tightScatter = pow(max(sunAlign, 1e-5), 40.0);

    vec3 coolHorizon = vec3(0.008, 0.042, 0.068);
    vec3 warmHorizon = mix(vec3(0.72, 0.30, 0.12), uSunColor, 0.42);
    vec3 scatterTint = mix(coolHorizon, warmHorizon, clamp(uSunrise * 1.15, 0.0, 1.0));

    col += mix(uRimColor * 0.12, scatterTint, 0.62) * wideScatter * (0.04 + 0.24 * uSunrise);
    col += warmHorizon * midScatter * (0.014 + 0.38 * uSunrise);
    col += uSunColor * tightScatter * (0.022 + 0.58 * uSunrise);

    // Subtle indigo-amber horizon sweep across orbital plane during sunrise
    float hp = (dir.y - sunDir.y * 0.35) * 4.6;
    float horizonPlane = exp(-(hp * hp));
    col += vec3(0.16, 0.065, 0.042) * horizonPlane * uSunrise * (0.08 + 0.22 * wideScatter);

    // Fine linear anti-banding dither (kept tiny so dark space stays silky smooth)
    float dither = (hash12(gl_FragCoord.xy) - 0.5) * 0.00018;
    col = max(col + dither, vec3(0.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

const SUN_DISC_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SUN_CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uLocalSunrise;
  uniform vec3 uSunColor;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    float ripple = 1.0 + 0.04 * sin(angle * 7.0 + uTime * 0.9) * cos(angle * 4.0 - uTime * 0.6);
    float rMod = r / ripple;

    // Hot molten white-gold solar disc with crisp limb falloff
    float core = 1.0 - smoothstep(0.18, 0.36, rMod);
    float rimDist = max(rMod - 0.22, 0.0) * 5.2;
    float innerRim = exp(-(rimDist * rimDist));
    float chromo = exp(-r * r * 6.5);

    vec3 hotWhite = vec3(1.0, 0.98, 0.90);
    vec3 moltenGold = mix(uSunColor, vec3(1.0, 0.72, 0.32), 0.38);
    vec3 coral = vec3(1.0, 0.48, 0.24);

    float intensity = mix(0.65, 1.85, clamp(uLocalSunrise, 0.0, 1.0));
    vec3 col = hotWhite * core * 2.2 + moltenGold * innerRim * 1.15 + coral * chromo * 0.65;
    float alpha = clamp(core + innerRim * 0.65 + chromo * 0.55, 0.0, 1.0) * (1.0 - smoothstep(0.84, 1.0, r));

    gl_FragColor = vec4(col * intensity, alpha);
  }
`;

const SUN_CORONA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uLocalSunrise;
  uniform vec3 uSunColor;
  uniform vec3 uRimColor;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    float rays = 0.78
      + 0.14 * sin(angle * 6.0 + uTime * 0.18)
      + 0.08 * cos(angle * 11.0 - uTime * 0.25);

    float radial = exp(-r * 3.8) * (1.0 - smoothstep(0.72, 1.0, r));
    float softOuter = pow(max(1.0 - r, 1e-5), 2.8) * 0.42;

    vec3 innerCol = mix(uSunColor, vec3(1.0, 0.84, 0.58), 0.45);
    vec3 outerCol = mix(vec3(0.95, 0.44, 0.22), uRimColor, 0.18 * (1.0 - uLocalSunrise));

    vec3 col = mix(outerCol, innerCol, exp(-r * 4.5));
    float strength = mix(0.32, 1.12, clamp(uLocalSunrise, 0.0, 1.0));
    float alpha = (radial * rays + softOuter * 0.6) * strength;

    gl_FragColor = vec4(col * alpha * 1.4, alpha);
  }
`;

const SUN_STREAK_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uLocalSunrise;
  uniform vec3 uSunColor;
  uniform vec3 uRimColor;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float edgeFade = 1.0 - smoothstep(0.65, 1.0, r);

    // Anamorphic horizontal streak (retro-NASA optic flare)
    float horiz = exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 2.4);
    float horizWide = exp(-abs(p.y) * 9.5) * exp(-abs(p.x) * 1.9) * 0.28;

    // Faint diagonal 6-point diffraction spikes
    vec2 d1 = vec2(p.x * 0.5 + p.y * 0.866, -p.x * 0.866 + p.y * 0.5);
    vec2 d2 = vec2(p.x * 0.5 - p.y * 0.866,  p.x * 0.866 + p.y * 0.5);
    float spikeA = exp(-abs(d1.y) * 42.0) * exp(-abs(d1.x) * 4.4);
    float spikeB = exp(-abs(d2.y) * 42.0) * exp(-abs(d2.x) * 4.4);
    float spikes = (spikeA + spikeB) * 0.35;

    float shimmer = 0.94 + 0.06 * sin(uTime * 1.4);
    float strength = mix(0.18, 0.88, clamp(uLocalSunrise, 0.0, 1.0)) * shimmer;

    vec3 streakCol = mix(uRimColor, uSunColor, 0.58);
    vec3 warmCore = vec3(1.0, 0.88, 0.68);
    vec3 col = mix(streakCol, warmCore, exp(-abs(p.x) * 4.0));

    float alpha = (horiz + horizWide + spikes) * edgeFade * strength;
    gl_FragColor = vec4(col * alpha * 1.15, alpha);
  }
`;

const PLANET_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;

  void main() {
    vLocalPos = normalize(position + vec3(0.0, 1e-5, 0.0));
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const PLANET_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunrise;
  uniform vec3 uRimColor;
  uniform vec3 uAmbientColor;

  varying vec3 vNormalWorld;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;

  float hash13(vec3 p3) {
    p3 = fract(p3 * 0.1031);
    p3 += dot(p3, p3.zyx + 31.32);
    return fract((p3.x + p3.y) * p3.z);
  }

  float trigField(vec3 p) {
    float a = sin(p.x * 3.1 + p.z * 2.3) * cos(p.y * 4.2 - p.x * 1.9);
    float b = 0.52 * sin(p.z * 6.4 - p.y * 3.7 + 1.1) * cos(p.x * 5.1 + p.z * 2.2);
    float c = 0.26 * sin(p.y * 11.2 + p.x * 8.4 - p.z * 4.7) * cos(p.x * 7.2 - p.y * 6.1);
    float d = 0.14 * sin(p.z * 19.5 + p.x * 15.1 + p.y * 13.7);
    return (a + b + c + d) * 0.50 + 0.5;
  }

  float ridgeField(vec3 p) {
    float r1 = 1.0 - abs(sin(p.x * 5.3 + p.y * 4.1 - p.z * 3.7));
    float r2 = 1.0 - abs(cos(p.z * 9.8 - p.x * 7.2 + p.y * 6.4));
    return r1 * 0.65 + r2 * 0.35;
  }

  float sampleClouds(vec3 p, float lonShift) {
    float cs = cos(lonShift);
    float sn = sin(lonShift);
    vec3 cp = vec3(p.x * cs - p.z * sn, p.y, p.x * sn + p.z * cs);

    // Swirling cyclonic eddies distorting latitude cloud bands
    float swirlAngle = sin(cp.y * 7.5 + cp.x * 2.8) * 0.42 + cos(cp.z * 4.4 - cp.y * 5.2) * 0.28;
    float sC = cos(swirlAngle);
    float sS = sin(swirlAngle);
    vec3 warped = vec3(
      cp.x * sC - cp.z * sS,
      cp.y * 2.35 + sin(cp.x * 4.8 + cp.z * 3.9) * 0.16,
      cp.x * sS + cp.z * sC
    );

    float eddyBand = exp(-pow(max(abs(sin(p.y * 5.4 + 0.55)), 1e-5), 1.65) * 1.25);
    float cVal1 = trigField(warped * 2.3 + vec3(0.8, 0.2, 2.3));
    float cVal2 = trigField(warped * 5.2 + vec3(-1.6, 1.4, 0.5));
    float raw = cVal1 * 0.54 + cVal2 * 0.24 + eddyBand * 0.34;
    return smoothstep(0.57, 0.72, raw);
  }

  void main() {
    vec3 N = normalize(vNormalWorld + vec3(0.0, 1e-5, 0.0));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(0.0, 1e-5, 0.0));
    vec3 L = normalize(uSunDir + vec3(0.0, 1e-5, 0.0));
    vec3 p = normalize(vLocalPos + vec3(0.0, 1e-5, 0.0));

    // Sharper multi-octave continental coastlines with subtle stylized facet blend
    float absLat = abs(p.y);
    vec3 qPos = floor(p * 24.0 + 0.5) / 24.0;
    float contFine = trigField(p * 1.75 + vec3(0.3, -0.2, 0.5));
    float contDetail = trigField(p * 4.8 + vec3(1.9, 0.4, -1.1));
    float contFacet = trigField(qPos * 1.75 + vec3(0.3, -0.2, 0.5));
    float continentNoise = mix(contFine * 0.76 + contDetail * 0.24, contFacet, 0.28);

    float polarLimit = 1.0 - smoothstep(0.75, 0.87, absLat);
    float isLand = smoothstep(0.505, 0.532, continentNoise) * polarLimit;
    float shelf = smoothstep(0.455, 0.515, continentNoise) * (1.0 - isLand) * polarLimit;

    // Mountain ridge elevation shading on continent interiors
    float ridgeVal = ridgeField(p * 2.8);
    float highland = smoothstep(0.58, 0.76, continentNoise) * isLand;
    float peaks = smoothstep(0.68, 0.92, ridgeVal) * smoothstep(0.55, 0.72, continentNoise) * isLand;

    // Richer abyssal ocean + turquoise continental shelves + subtle latitude current bands
    float latBand = sin(p.y * 24.0 + sin(p.x * 3.8 + p.z * 3.1) * 0.5) * 0.5 + 0.5;
    vec3 abyssOcean = vec3(0.022, 0.056, 0.140);
    vec3 midOcean = vec3(0.048, 0.132, 0.245);
    vec3 shelfCyan = vec3(0.088, 0.275, 0.355);
    vec3 oceanCol = mix(abyssOcean, midOcean, smoothstep(0.32, 0.86, latBand) * 0.62);
    oceanCol = mix(oceanCol, shelfCyan, shelf * 0.72);

    // Coastal teal-slate -> temperate moss-slate -> warm ochre highland -> alpine rock peak
    vec3 coastCol = vec3(0.105, 0.258, 0.292);
    vec3 interiorCol = vec3(0.168, 0.268, 0.262);
    vec3 highlandCol = vec3(0.335, 0.278, 0.222);
    vec3 peakCol = vec3(0.485, 0.448, 0.415);

    vec3 landCol = mix(coastCol, interiorCol, smoothstep(0.52, 0.62, continentNoise));
    landCol = mix(landCol, highlandCol, highland);
    landCol = mix(landCol, peakCol, peaks * 0.78);
    vec3 surfaceCol = mix(oceanCol, landCol, isLand);

    // Polar ice caps
    float polarMask = smoothstep(0.75, 0.85, absLat + (contFine - 0.5) * 0.15);
    vec3 iceCol = vec3(0.64, 0.80, 0.90);
    surfaceCol = mix(surfaceCol, iceCol, polarMask);

    // Swirling cloud deck + subtle sun-offset cloud shadow cast onto surface beneath
    float lonShift = uTime * 0.008;
    float clouds = sampleClouds(p, lonShift) * 0.78;
    vec3 shadowDir = normalize(L - N * dot(L, N) + vec3(1e-5, 0.0, 0.0));
    float cloudShadow = sampleClouds(normalize(p + shadowDir * 0.028), lonShift) * (1.0 - clouds * 0.75);
    surfaceCol *= (1.0 - cloudShadow * 0.34);

    // Blend subtle mountain ridge relief into lighting dot product
    float rawNdotL = dot(N, L);
    float ridgeSlope = (ridgeVal - 0.5) * 0.22 * isLand;
    float steppedNdotL = floor((rawNdotL + ridgeSlope) * 6.5) / 6.5;
    float ndotl = mix(rawNdotL + ridgeSlope * 0.65, steppedNdotL, 0.20);
    float dayMask = smoothstep(-0.12, 0.24, ndotl);
    float litIntensity = max(ndotl, 0.0);

    vec3 cloudCol = mix(vec3(0.72, 0.85, 0.92), vec3(1.0, 0.84, 0.66), uSunrise * 0.48);
    surfaceCol = mix(surfaceCol, cloudCol, clouds);

    // Twilight terminator band (glowing cyan-to-amber edge right along ndotl = 0)
    float termCoord = (rawNdotL + 0.02) * 8.5;
    float terminator = exp(-(termCoord * termCoord));
    vec3 terminatorCol = mix(vec3(0.18, 0.68, 0.92), vec3(1.0, 0.56, 0.24), 0.52 + 0.38 * uSunrise);

    // Sunlit vs deep eclipsed night-side
    vec3 nightBase = surfaceCol * mix(vec3(0.05, 0.09, 0.17), vec3(0.08, 0.12, 0.22), uSunrise * 0.5);
    nightBase += uAmbientColor * 0.05;

    vec3 keyColor = mix(vec3(0.76, 0.90, 1.0), uSunColor, 0.35 + 0.65 * uSunrise);
    vec3 dayCol = surfaceCol * keyColor * (0.28 + litIntensity * (1.28 + 0.36 * uSunrise));

    // Specular glint on oceans
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 1e-5), 32.0) * (1.0 - isLand) * (1.0 - clouds) * dayMask;
    dayCol += keyColor * spec * 0.48;

    vec3 col = mix(nightBase, dayCol, dayMask);
    col += terminatorCol * terminator * (0.28 + 0.38 * uSunrise) * (0.65 + 0.35 * clouds);

    // Night-side city lights (fine circular amber pinpoints clustered on clear continents only)
    float nightLand = smoothstep(0.535, 0.585, continentNoise) * (1.0 - smoothstep(0.72, 0.84, absLat));
    float nightClear = 1.0 - smoothstep(0.20, 0.55, clouds);
    float nightOnly = smoothstep(-0.06, -0.28, rawNdotL) * nightLand * nightClear * (1.0 - polarMask);
    float latRad = asin(clamp(p.y, -0.9999, 0.9999));
    float lonNorm = atan(p.z, p.x) * (1.0 / 6.2831853) + 0.5;
    float latBands = 150.0;
    float latScaled = (latRad * (1.0 / 3.14159265) + 0.5) * latBands;
    float latId = floor(latScaled);
    float lonCount = max(floor(260.0 * cos(latRad) + 0.5), 18.0);
    float lonScaled = lonNorm * lonCount;
    float lonId = floor(lonScaled);
    vec2 cellKey = vec2(mod(lonId, lonCount), latId);
    float rSeed = hash13(vec3(cellKey, 1.7));
    float rJx = hash13(vec3(cellKey, 4.3)) - 0.5;
    float rJy = hash13(vec3(cellKey, 9.1)) - 0.5;
    vec2 cellPos = vec2(fract(lonScaled) - 0.5, fract(latScaled) - 0.5) - vec2(rJx, rJy) * 0.42;
    float dotDistSq = dot(cellPos, cellPos);
    float softPinpoint = exp(-dotDistSq * 68.0) * (1.0 - smoothstep(0.14, 0.28, sqrt(dotDistSq)));
    float cluster = smoothstep(0.52, 0.72, trigField(p * 10.5 + vec3(2.1, -1.3, 0.7)));
    float cityDensity = smoothstep(0.76, 0.96, rSeed) * cluster;
    vec3 cityCol = mix(vec3(1.0, 0.62, 0.24), vec3(1.0, 0.88, 0.58), hash13(vec3(cellKey, 13.7)));
    col += cityCol * softPinpoint * cityDensity * nightOnly * (1.25 - 0.40 * uSunrise);

    // Delicate shimmering teal-emerald polar aurora ribbons over dark polar hemisphere
    float auroraNight = smoothstep(0.06, -0.26, rawNdotL);
    float lonAngle = atan(p.z, p.x);
    float ribbonWave = sin(lonAngle * 3.0 + uTime * 0.22) * 0.032 + cos(lonAngle * 5.0 - uTime * 0.16) * 0.018;
    float auroraLatDist = (absLat - (0.785 + ribbonWave)) * 22.0;
    float auroraLatDist2 = (absLat - (0.742 - ribbonWave * 0.8)) * 26.0;
    float ribbonA = exp(-(auroraLatDist * auroraLatDist));
    float ribbonB = exp(-(auroraLatDist2 * auroraLatDist2)) * 0.58;
    float curtain = 0.52 + 0.48 * sin(lonAngle * 14.0 + uTime * 0.55 + p.y * 8.0)
                  * cos(lonAngle * 8.0 - uTime * 0.31);
    float auroraMask = (ribbonA + ribbonB) * smoothstep(0.18, 0.92, curtain) * auroraNight;
    vec3 auroraEmerald = vec3(0.16, 0.98, 0.68);
    vec3 auroraCyan = vec3(0.22, 0.74, 1.0);
    vec3 auroraViolet = vec3(0.56, 0.32, 0.95);
    vec3 auroraHue = mix(auroraEmerald, auroraCyan, smoothstep(0.0, 0.7, ribbonB));
    auroraHue = mix(auroraHue, auroraViolet, smoothstep(0.79, 0.85, absLat) * 0.45);
    col += auroraHue * auroraMask * (0.42 + 0.12 * sin(uTime * 0.9)) * (1.0 - 0.32 * uSunrise);

    // Surface Fresnel rim light toward viewer & sun
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(max(1.0 - ndotv, 1e-5), 3.6);
    float sunSide = smoothstep(-0.35, 0.65, dot(N, L));
    vec3 limbTint = mix(vec3(0.22, 0.82, 1.0), mix(uRimColor, vec3(1.0, 0.72, 0.44), uSunrise * 0.78), sunSide);
    col += limbTint * fresnel * (0.44 + 0.84 * sunSide * (0.45 + 0.55 * uSunrise));

    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  }
`;

const ATMO_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const ATMO_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunrise;
  uniform vec3 uRimColor;

  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vNormalWorld + vec3(0.0, 1e-5, 0.0));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(0.0, 1e-5, 0.0));
    vec3 L = normalize(uSunDir + vec3(0.0, 1e-5, 0.0));

    // BackSide atmosphere shell (1.065 * R):
    // At outer silhouette, -dot(N, V) == 0.0; kissing planet limb (r=1.0*R), -dot(N, V) ~= 0.344.
    float rimRaw = clamp(-dot(N, V), 0.0, 1.0);
    float limb = clamp(rimRaw / 0.35, 0.0, 1.0);
    float halo = pow(max(limb, 1e-5), 3.1);

    // Sunlit crescent weighting & forward scatter around sunrise limb
    float sunAlign = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
    float dayArc = smoothstep(0.18, 0.88, sunAlign);
    float brightArc = pow(max(dot(N, L), 1e-5), 1.45);
    float forwardScatter = pow(max(dot(-V, L), 1e-5), 6.0);

    vec3 cyanLimb = vec3(0.24, 0.87, 1.0);
    vec3 amberLimb = mix(vec3(1.0, 0.68, 0.38), uSunColor, 0.35);
    vec3 hue = mix(cyanLimb, amberLimb, clamp(dayArc * (0.28 + 0.72 * uSunrise), 0.0, 1.0));
    hue = mix(hue, vec3(1.0, 0.90, 0.70), brightArc * uSunrise * 0.65);

    // Subtle eclipse floor so night limb still gleams cool cyan
    float power = (0.22 + 0.92 * dayArc) + brightArc * (0.45 + 0.95 * uSunrise) + forwardScatter * 0.45 * uSunrise;
    vec3 col = hue * halo * power;
    float alpha = clamp(halo * (0.45 + 0.55 * dayArc), 0.0, 1.0);

    gl_FragColor = vec4(col, alpha);
  }
`;

const RING_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const RING_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunrise;
  uniform vec3 uRimColor;
  uniform vec3 uAmbientColor;
  uniform vec3 uPlanetCenter;
  uniform float uPlanetRadius;
  uniform float uInnerRadius;
  uniform float uOuterRadius;

  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;

  void main() {
    float r = length(vLocalPos.xy);
    float span = max(uOuterRadius - uInnerRadius, 1.0);
    float rn = clamp((r - uInnerRadius) / span, 0.0, 1.0);

    // Feather inner and outer ring boundaries
    float edgeMask = smoothstep(0.0, 0.032, rn) * (1.0 - smoothstep(0.965, 1.0, rn));
    if (edgeMask <= 0.001) discard;

    // Fine multi-octave icy ringlets & density waves
    float rUltra = sin(rn * 310.0 + 0.7) * 0.5 + 0.5;
    float rFine1 = sin(rn * 172.0) * 0.5 + 0.5;
    float rFine2 = sin(rn * 74.0 + 1.4) * 0.5 + 0.5;
    float rBroad = sin(rn * 21.0 - 0.5) * 0.5 + 0.5;
    float rWave = sin(rn * 44.0 + sin(rn * 11.0) * 1.4) * 0.5 + 0.5;
    float density = mix(0.24, 1.0, rUltra * 0.16 + rFine1 * 0.28 + rFine2 * 0.28 + rBroad * 0.18 + rWave * 0.10);

    // Inner C-ring fades gracefully translucent
    density *= mix(0.38, 1.0, smoothstep(0.0, 0.21, rn));

    // Sharper Cassini-style primary gap, Encke gap & delicate outer F-ring arc
    float cassini = 1.0 - 0.94 * (smoothstep(0.562, 0.574, rn) * (1.0 - smoothstep(0.642, 0.654, rn)));
    float encke = 1.0 - 0.86 * (smoothstep(0.844, 0.851, rn) * (1.0 - smoothstep(0.870, 0.877, rn)));
    float fRing = exp(-pow(max(abs(rn - 0.955) * 95.0, 1e-5), 1.6)) * 0.65;
    density = max(density * cassini * encke, fRing);

    // Palette: luminous ice-silver, cool cyan-teal, dusty slate, warm sunlit amber ringlets
    vec3 iceSilver = vec3(0.80, 0.89, 0.96);
    vec3 iceTeal = vec3(0.30, 0.74, 0.88);
    vec3 dustSlate = vec3(0.46, 0.52, 0.64);
    vec3 amberBand = vec3(0.96, 0.74, 0.48);

    vec3 bandCol = mix(dustSlate, iceSilver, smoothstep(0.22, 0.78, rBroad * 0.6 + rFine2 * 0.4));
    bandCol = mix(bandCol, iceTeal, smoothstep(0.44, 0.88, rFine2) * 0.44);
    bandCol = mix(bandCol, amberBand, smoothstep(0.68, 0.96, rFine1) * (0.16 + 0.38 * uSunrise));
    bandCol += vec3(0.18, 0.22, 0.26) * smoothstep(0.75, 0.98, rUltra) * 0.35;

    // Subtle azimuth sparkle shimmer
    float angle = atan(vLocalPos.y, vLocalPos.x);
    float micro = 0.92 + 0.08 * sin(angle * 32.0 + rn * 52.0 + uTime * 0.06);

    // Analytical ray-sphere planetary shadow eclipse cast across the ring
    vec3 L = normalize(uSunDir + vec3(0.0, 1e-5, 0.0));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(0.0, 1e-5, 0.0));
    vec3 oc = vWorldPos - uPlanetCenter;
    float tProj = dot(-oc, L);
    float distSq = max(dot(oc, oc) - tProj * tProj, 0.0);
    float dist = sqrt(distSq);

    float inShadow = 0.0;
    float penumbraRim = 0.0;
    if (tProj > 0.0) {
      inShadow = 1.0 - smoothstep(uPlanetRadius * 0.955, uPlanetRadius * 1.045, dist);
      float penCoord = (dist - uPlanetRadius * 1.01) / (uPlanetRadius * 0.065);
      penumbraRim = exp(-(penCoord * penCoord));
    }

    // Backlit icy forward-scattering glow when sunrise peaks behind the rings
    float fwdScatter = pow(max(dot(-V, L), 1e-5), 4.5);
    vec3 scatterCol = mix(vec3(0.62, 0.86, 1.0), vec3(1.0, 0.72, 0.42), 0.38 + 0.56 * uSunrise);
    float litVisibility = 1.0 - inShadow * 0.92;

    vec3 lightTint = mix(vec3(0.78, 0.90, 1.0), uSunColor, 0.32 + 0.62 * uSunrise);
    vec3 litCol = bandCol * lightTint * (0.86 + 0.48 * uSunrise) * micro;
    litCol += scatterCol * fwdScatter * (0.25 + 0.95 * uSunrise) * (0.55 + 0.45 * rFine1) * litVisibility;

    vec3 umbraCol = bandCol * mix(vec3(0.07, 0.12, 0.22), uAmbientColor, 0.35);

    vec3 col = mix(litCol, umbraCol, inShadow * 0.88);
    // Warm sunrise penumbra scatter along the shadow boundary
    col += mix(uRimColor, vec3(1.0, 0.66, 0.36), 0.55 + 0.35 * uSunrise) * penumbraRim * 0.36;

    float alpha = clamp(density * edgeMask * (0.80 + fwdScatter * 0.14 * uSunrise * litVisibility), 0.0, 0.92);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(max(col, vec3(0.0)), alpha);
  }
`;

export function createOrbitAtmosphere(THREE, timeline = null) {
  const sunriseStart = timeline?.sunriseStart ?? 0.66;
  const sunriseEnd = timeline?.sunriseEnd ?? 1.0;

  const sharedUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.2, 0.34, -0.92).normalize() },
    uSunColor: { value: new THREE.Color('#8ec8ff') },
    uSunrise: { value: 0 },
    uRimColor: { value: new THREE.Color('#45e3ff') },
    uAmbientColor: { value: new THREE.Color('#182a45') },
  };

  // Pre-allocated color endpoints (zero per-frame allocations)
  const sunDirEclipse = new THREE.Vector3(-0.21, 0.34, -0.91).normalize();
  const sunDirSunrise = new THREE.Vector3(-0.34, 0.52, -0.78).normalize();

  const sunColEclipse = new THREE.Color('#9ad1ff');
  const sunColSunrise = new THREE.Color('#ffd08a');

  const rimColEclipse = new THREE.Color('#45e3ff');
  const rimColSunrise = new THREE.Color('#ffb46b');

  const ambColEclipse = new THREE.Color('#172842');
  const ambColSunrise = new THREE.Color('#322938');

  const hemiSkyEclipse = new THREE.Color('#2d4d78');
  const hemiSkySunrise = new THREE.Color('#5a9ec4');

  const hemiGroundEclipse = new THREE.Color('#091224');
  const hemiGroundSunrise = new THREE.Color('#3e2a29');

  const fillColEclipse = new THREE.Color('#5bbbe0');
  const fillColSunrise = new THREE.Color('#ffbe7d');

  const fogColEclipse = new THREE.Color('#050912');
  const fogColSunrise = new THREE.Color('#0f1628');

  const state = {
    progress: 0,
    sunrise: 0,
    sunDir: sharedUniforms.uSunDir.value,
    sunColor: new THREE.Color('#9ad1ff'),
    sunIntensity: 0.72,
    hemiSky: new THREE.Color('#2d4d78'),
    hemiGround: new THREE.Color('#091224'),
    hemiIntensity: 0.58,
    fillColor: new THREE.Color('#5bbbe0'),
    fillIntensity: 0.48,
    rimColor: new THREE.Color('#45e3ff'),
    fogColor: new THREE.Color('#050912'),
  };

  function update(scrollProgress, elapsed) {
    const p = clamp01(scrollProgress);
    const sunrise = smoothstep(sunriseStart, sunriseEnd, p);
    const earlyDrift = smoothstep(0.0, sunriseStart, p) * 0.08;
    const warmBlend = clamp01(sunrise * 0.92 + earlyDrift);

    state.progress = p;
    state.sunrise = sunrise;

    sharedUniforms.uTime.value = elapsed;
    sharedUniforms.uSunrise.value = sunrise;

    // Interpolate sun direction & shared shader palette
    sharedUniforms.uSunDir.value
      .lerpVectors(sunDirEclipse, sunDirSunrise, sunrise)
      .normalize();

    sharedUniforms.uSunColor.value.lerpColors(sunColEclipse, sunColSunrise, warmBlend);
    sharedUniforms.uRimColor.value.lerpColors(rimColEclipse, rimColSunrise, sunrise);
    sharedUniforms.uAmbientColor.value.lerpColors(ambColEclipse, ambColSunrise, warmBlend);

    // Sync scene lighting state
    state.sunColor.copy(sharedUniforms.uSunColor.value);
    state.rimColor.copy(sharedUniforms.uRimColor.value);
    state.hemiSky.lerpColors(hemiSkyEclipse, hemiSkySunrise, sunrise);
    state.hemiGround.lerpColors(hemiGroundEclipse, hemiGroundSunrise, sunrise);
    state.fillColor.lerpColors(fillColEclipse, fillColSunrise, sunrise);
    state.fogColor.lerpColors(fogColEclipse, fogColSunrise, sunrise);

    state.sunIntensity = lerp(0.85, 2.85, sunrise);
    state.hemiIntensity = lerp(0.62, 1.18, sunrise);
    state.fillIntensity = lerp(0.52, 0.88, sunrise);

    return state;
  }

  update(0, 0);

  return { sharedUniforms, state, update };
}

export function buildSkyDome(THREE, sharedUniforms) {
  const geo = new THREE.SphereGeometry(1400, 48, 32);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uSunrise: sharedUniforms.uSunrise,
      uRimColor: sharedUniforms.uRimColor,
      uAmbientColor: sharedUniforms.uAmbientColor,
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'OrbitalSkyDome';
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;

  function update(elapsed) {
    sharedUniforms.uTime.value = elapsed;
  }

  return { mesh, update };
}

export function buildRisingSun(THREE, sharedUniforms) {
  const group = new THREE.Group();
  group.name = 'RisingSun';

  const localSunriseUniform = { value: 0 };

  const coreMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uLocalSunrise: localSunriseUniform,
      uSunColor: sharedUniforms.uSunColor,
    },
    vertexShader: SUN_DISC_VERTEX_SHADER,
    fragmentShader: SUN_CORE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });

  const coronaMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uLocalSunrise: localSunriseUniform,
      uSunColor: sharedUniforms.uSunColor,
      uRimColor: sharedUniforms.uRimColor,
    },
    vertexShader: SUN_DISC_VERTEX_SHADER,
    fragmentShader: SUN_CORONA_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });

  const streakMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uLocalSunrise: localSunriseUniform,
      uSunColor: sharedUniforms.uSunColor,
      uRimColor: sharedUniforms.uRimColor,
    },
    vertexShader: SUN_DISC_VERTEX_SHADER,
    fragmentShader: SUN_STREAK_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });

  const coreMesh = new THREE.Mesh(new THREE.PlaneGeometry(155, 155), coreMat);
  coreMesh.position.z = 0;
  coreMesh.renderOrder = 3;

  const coronaMesh = new THREE.Mesh(new THREE.PlaneGeometry(430, 430), coronaMat);
  coronaMesh.position.z = 0.5;
  coronaMesh.renderOrder = 4;

  const streakMesh = new THREE.Mesh(new THREE.PlaneGeometry(680, 270), streakMat);
  streakMesh.position.z = 1.0;
  streakMesh.renderOrder = 5;

  group.add(coreMesh, coronaMesh, streakMesh);

  function update(elapsed, sunrise) {
    const s = clamp01(sunrise ?? sharedUniforms.uSunrise.value);
    sharedUniforms.uTime.value = elapsed;
    localSunriseUniform.value = s;

    const coreScale = lerp(0.82, 1.18, s) * (1.0 + 0.015 * Math.sin(elapsed * 1.1));
    const coronaScale = lerp(0.76, 1.24, s) * (1.0 + 0.025 * Math.cos(elapsed * 0.7));
    const streakScaleX = lerp(0.72, 1.28, s);
    const streakScaleY = lerp(0.85, 1.15, s);

    coreMesh.scale.setScalar(coreScale);
    coronaMesh.scale.setScalar(coronaScale);
    streakMesh.scale.set(streakScaleX, streakScaleY, 1.0);
  }

  update(0, 0);

  return { group, update };
}

export function createPlanetMaterials(THREE, sharedUniforms) {
  const surfaceMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uSunrise: sharedUniforms.uSunrise,
      uRimColor: sharedUniforms.uRimColor,
      uAmbientColor: sharedUniforms.uAmbientColor,
    },
    vertexShader: PLANET_VERTEX_SHADER,
    fragmentShader: PLANET_FRAGMENT_SHADER,
    fog: false,
    toneMapped: false,
  });

  const atmosphereMat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uSunrise: sharedUniforms.uSunrise,
      uRimColor: sharedUniforms.uRimColor,
    },
    vertexShader: ATMO_VERTEX_SHADER,
    fragmentShader: ATMO_FRAGMENT_SHADER,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });

  const ringMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uSunrise: sharedUniforms.uSunrise,
      uRimColor: sharedUniforms.uRimColor,
      uAmbientColor: sharedUniforms.uAmbientColor,
      uPlanetCenter: { value: new THREE.Vector3(92, -62, -490) },
      uPlanetRadius: { value: 195.0 },
      uInnerRadius: { value: 248.0 },
      uOuterRadius: { value: 395.0 },
    },
    vertexShader: RING_VERTEX_SHADER,
    fragmentShader: RING_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
  });

  return { surfaceMat, atmosphereMat, ringMat };
}
