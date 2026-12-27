/**
 * Procedural low-poly cassette-futurism / retro-NASA 3D assets
 * with procedural PBR CanvasTextures, hero aft-engine spaceship,
 * open-lattice docking station, detailed relay satellites,
 * 3-variant cratered vertex-colored asteroids, and 3D orbital dust parallax.
 */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smoothstep(e0, e1, x) {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// ---------------------------------------------------------------------------
// Cached Procedural PBR CanvasTextures (Node-safe via document check)
// ---------------------------------------------------------------------------

const glowTexCache = new WeakMap();
const kaptonCache = new WeakMap();
const solarCache = new WeakMap();
const ceramicCache = new WeakMap();

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(THREE, canvas, { srgb = false, repeatX = 1, repeatY = 1 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb && 'SRGBColorSpace' in THREE) {
    tex.colorSpace = THREE.SRGBColorSpace;
  } else if (!srgb && 'NoColorSpace' in THREE) {
    tex.colorSpace = THREE.NoColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function getSoftGlowTexture(THREE) {
  if (glowTexCache.has(THREE)) return glowTexCache.get(THREE);
  const size = 64;
  const canvas = makeCanvas(size, size);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.68)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  glowTexCache.set(THREE, tex);
  return tex;
}

function getKaptonFoilTextures(THREE) {
  if (kaptonCache.has(THREE)) return kaptonCache.get(THREE);
  const size = 256;
  const cAlbedo = makeCanvas(size, size);
  const cBump = makeCanvas(size, size);
  const cRough = makeCanvas(size, size);
  if (!cAlbedo || !cBump || !cRough) return null;

  const ctxA = cAlbedo.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const ctxR = cRough.getContext('2d');
  if (!ctxA || !ctxB || !ctxR) return null;

  const rng = mulberry32(7103);

  // Build organic crumpled foil facet points (tiled across 3x3 wrap for seamlessness)
  const pts = [];
  for (let i = 0; i < 42; i++) {
    pts.push({ x: rng() * size, y: rng() * size, h: rng(), tint: (rng() - 0.5) * 0.25 });
  }

  const imgA = ctxA.createImageData(size, size);
  const imgB = ctxB.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let d1 = 1e9;
      let d2 = 1e9;
      let best = pts[0];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        let dx = Math.abs(x - p.x);
        let dy = Math.abs(y - p.y);
        if (dx > size * 0.5) dx = size - dx;
        if (dy > size * 0.5) dy = size - dy;
        const d = dx * dx + dy * dy;
        if (d < d1) {
          d2 = d1;
          d1 = d;
          best = p;
        } else if (d < d2) {
          d2 = d;
        }
      }

      const sd1 = Math.sqrt(d1);
      const sd2 = Math.sqrt(d2);
      const crease = clamp01((sd2 - sd1) * 0.22);
      const facetShade = 0.72 + best.h * 0.42;

      // Crinkled Kapton seam tape grid every 128px
      const tapeX = Math.min(x % 128, 128 - (x % 128));
      const tapeY = Math.min(y % 128, 128 - (y % 128));
      const isTape = tapeX < 3 || tapeY < 3;

      const idx = (y * size + x) * 4;
      if (isTape) {
        imgA.data[idx] = 176;
        imgA.data[idx + 1] = 114;
        imgA.data[idx + 2] = 32;
        imgA.data[idx + 3] = 255;

        imgB.data[idx] = imgB.data[idx + 1] = imgB.data[idx + 2] = 228;
        imgB.data[idx + 3] = 255;

        imgR.data[idx] = imgR.data[idx + 1] = imgR.data[idx + 2] = 112;
        imgR.data[idx + 3] = 255;
      } else {
        const gR = clamp01((0.88 + best.tint * 0.45) * facetShade * (0.72 + 0.28 * crease));
        const gG = clamp01((0.63 + best.tint * 0.35) * facetShade * (0.68 + 0.32 * crease));
        const gB = clamp01((0.18 + best.tint * 0.14) * facetShade * (0.65 + 0.35 * crease));
        imgA.data[idx] = Math.round(gR * 255);
        imgA.data[idx + 1] = Math.round(gG * 255);
        imgA.data[idx + 2] = Math.round(gB * 255);
        imgA.data[idx + 3] = 255;

        const bumpVal = Math.round(clamp01(0.18 + best.h * 0.38 + crease * 0.44) * 255);
        imgB.data[idx] = imgB.data[idx + 1] = imgB.data[idx + 2] = bumpVal;
        imgB.data[idx + 3] = 255;

        // Low-to-mid glint roughness variance (0.22..0.48)
        const rVal = Math.round(lerp(56, 126, 1.0 - crease * 0.65 - best.h * 0.2) );
        imgR.data[idx] = imgR.data[idx + 1] = imgR.data[idx + 2] = rVal;
        imgR.data[idx + 3] = 255;
      }
    }
  }

  ctxA.putImageData(imgA, 0, 0);
  ctxB.putImageData(imgB, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  const pack = {
    map: finalizeTexture(THREE, cAlbedo, { srgb: true, repeatX: 2, repeatY: 1 }),
    bumpMap: finalizeTexture(THREE, cBump, { srgb: false, repeatX: 2, repeatY: 1 }),
    roughnessMap: finalizeTexture(THREE, cRough, { srgb: false, repeatX: 2, repeatY: 1 }),
  };
  kaptonCache.set(THREE, pack);
  return pack;
}

function getSolarCellTextures(THREE) {
  if (solarCache.has(THREE)) return solarCache.get(THREE);
  const size = 256;
  const cAlbedo = makeCanvas(size, size);
  const cBump = makeCanvas(size, size);
  const cRough = makeCanvas(size, size);
  if (!cAlbedo || !cBump || !cRough) return null;

  const ctxA = cAlbedo.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const ctxR = cRough.getContext('2d');
  if (!ctxA || !ctxB || !ctxR) return null;

  const rng = mulberry32(3141);

  // Dark anodized backing & rough frame base
  ctxA.fillStyle = '#182436';
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#404040';
  ctxB.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#9a9a9a';
  ctxR.fillRect(0, 0, size, size);

  const cols = 4;
  const rows = 8;
  const cellW = size / cols;
  const cellH = size / rows;
  const pad = 2.5;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cellW + pad;
      const y = r * cellH + pad;
      const w = cellW - pad * 2;
      const h = cellH - pad * 2;

      // Subtle wafer-to-wafer sapphire hue variance
      const shift = Math.floor((rng() - 0.5) * 18);
      const red = Math.max(8, 16 + Math.floor(shift * 0.4));
      const grn = Math.max(24, 48 + Math.floor(shift * 0.8));
      const blu = Math.max(66, 108 + shift);
      ctxA.fillStyle = `rgb(${red}, ${grn}, ${blu})`;
      ctxA.fillRect(x, y, w, h);

      // Glass wafer sheen in bump/roughness (smooth specular cell face)
      ctxB.fillStyle = '#d4d4d4';
      ctxB.fillRect(x, y, w, h);
      ctxR.fillStyle = '#2d2d2d';
      ctxR.fillRect(x, y, w, h);

      // Fine silver micro-busbar collector fingers
      ctxA.fillStyle = 'rgba(180, 212, 240, 0.38)';
      for (let fy = y + 4; fy < y + h - 2; fy += 5) {
        ctxA.fillRect(x + 1, fy, w - 2, 1);
      }

      // Paired vertical silver ribbons
      ctxA.fillStyle = 'rgba(206, 224, 245, 0.65)';
      ctxA.fillRect(x + w * 0.28, y, 1.5, h);
      ctxA.fillRect(x + w * 0.72, y, 1.5, h);
    }
  }

  // Amber-gold cell divider seams
  ctxA.fillStyle = '#c89e4c';
  ctxB.fillStyle = '#909090';
  ctxR.fillStyle = '#707070';
  for (let c = 0; c <= cols; c++) {
    const cx = c * cellW - 0.75;
    ctxA.fillRect(cx, 0, 1.5, size);
    ctxB.fillRect(cx, 0, 1.5, size);
    ctxR.fillRect(cx, 0, 1.5, size);
  }
  for (let r = 0; r <= rows; r += 2) {
    const ry = r * cellH - 1;
    ctxA.fillRect(0, ry, size, 2);
    ctxB.fillRect(0, ry, size, 2);
    ctxR.fillRect(0, ry, size, 2);
  }

  const pack = {
    map: finalizeTexture(THREE, cAlbedo, { srgb: true, repeatX: 1, repeatY: 1 }),
    bumpMap: finalizeTexture(THREE, cBump, { srgb: false, repeatX: 1, repeatY: 1 }),
    roughnessMap: finalizeTexture(THREE, cRough, { srgb: false, repeatX: 1, repeatY: 1 }),
  };
  solarCache.set(THREE, pack);
  return pack;
}

function getCeramicHullTextures(THREE) {
  if (ceramicCache.has(THREE)) return ceramicCache.get(THREE);
  const w = 512;
  const h = 256;
  const cAlbedo = makeCanvas(w, h);
  const cBump = makeCanvas(w, h);
  if (!cAlbedo || !cBump) return null;

  const ctxA = cAlbedo.getContext('2d');
  const ctxB = cBump.getContext('2d');
  if (!ctxA || !ctxB) return null;

  const rng = mulberry32(5521);

  // Off-white aerospace ceramic plating base
  ctxA.fillStyle = '#dde3ea';
  ctxA.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#c8c8c8';
  ctxB.fillRect(0, 0, w, h);

  // Subtle rectangular hull plate tone variation
  const pxCount = 8;
  const pyCount = 4;
  const pw = w / pxCount;
  const ph = h / pyCount;

  for (let gy = 0; gy < pyCount; gy++) {
    for (let gx = 0; gx < pxCount; gx++) {
      const shade = 212 + Math.floor((rng() - 0.5) * 18);
      ctxA.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 9})`;
      ctxA.fillRect(gx * pw + 1, gy * ph + 1, pw - 2, ph - 2);

      // Panel seam groove
      ctxA.strokeStyle = '#6c7a8c';
      ctxA.lineWidth = 2;
      ctxA.strokeRect(gx * pw, gy * ph, pw, ph);

      ctxB.strokeStyle = '#383838';
      ctxB.lineWidth = 2.5;
      ctxB.strokeRect(gx * pw, gy * ph, pw, ph);

      // Corner rivets
      ctxA.fillStyle = '#536172';
      ctxB.fillStyle = '#888888';
      const offs = [
        [6, 6],
        [pw - 6, 6],
        [6, ph - 6],
        [pw - 6, ph - 6],
      ];
      for (const [ox, oy] of offs) {
        ctxA.beginPath();
        ctxA.arc(gx * pw + ox, gy * ph + oy, 1.5, 0, Math.PI * 2);
        ctxA.fill();
        ctxB.beginPath();
        ctxB.arc(gx * pw + ox, gy * ph + oy, 1.5, 0, Math.PI * 2);
        ctxB.fill();
      }
    }
  }

  // Recessed service hatch outlines
  ctxA.fillStyle = '#ccd4de';
  ctxA.fillRect(142, 78, 42, 34);
  ctxA.strokeStyle = '#4c5969';
  ctxA.lineWidth = 1.5;
  ctxA.strokeRect(142, 78, 42, 34);
  ctxB.strokeStyle = '#2c2c2c';
  ctxB.strokeRect(142, 78, 42, 34);

  // Retro-NASA caution orange accent band & micro stripes
  ctxA.fillStyle = '#d97832';
  ctxA.fillRect(0, 178, w, 12);
  ctxA.fillStyle = '#2a3748';
  ctxA.fillRect(0, 192, w, 4);

  // Crisp technical stencil markings
  ctxA.fillStyle = '#273548';
  ctxA.font = 'bold 28px monospace';
  ctxA.fillText('OD-03', 32, 114);
  ctxA.fillText('OD-03', 288, 114);

  ctxA.font = 'bold 11px monospace';
  ctxA.fillStyle = '#495a6e';
  ctxA.fillText('ORBITAL DRIFT // SYS-03', 32, 134);
  ctxA.fillText('ORBITAL DRIFT // SYS-03', 288, 134);

  // Small cyan / amber telemetry patches
  ctxA.fillStyle = '#2aa4b8';
  ctxA.fillRect(200, 90, 12, 6);
  ctxA.fillStyle = '#df8a38';
  ctxA.fillRect(216, 90, 12, 6);

  const pack = {
    map: finalizeTexture(THREE, cAlbedo, { srgb: true, repeatX: 1, repeatY: 1 }),
    bumpMap: finalizeTexture(THREE, cBump, { srgb: false, repeatX: 1, repeatY: 1 }),
  };
  ceramicCache.set(THREE, pack);
  return pack;
}

// ---------------------------------------------------------------------------
// Shared Low-Poly Structural Helpers
// ---------------------------------------------------------------------------

function makeStrobeHalo(THREE, color, size, opacity = 0.5) {
  const map = getSoftGlowTexture(THREE);
  if (map) {
    const mat = new THREE.SpriteMaterial({
      map,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(size, size, 1);
    return { halo: sprite, haloMat: mat, baseSize: size };
  }
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: opacity * 0.6,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(size * 0.25, 10, 8), mat);
  return { halo: mesh, haloMat: mat, baseSize: 1 };
}

function makeTubeBetween(THREE, a, b, radius, radialSegs, mat) {
  const delta = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(delta.length(), 1e-4);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, radialSegs), mat);
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  return mesh;
}

function makeOpenLatticeTruss(THREE, length, width, height, bays, railR, braceR, mat) {
  const truss = new THREE.Group();
  const hx = length * 0.5;
  const hy = height * 0.5;
  const hz = width * 0.5;

  const corners = [
    [-hy, -hz],
    [hy, -hz],
    [hy, hz],
    [-hy, hz],
  ];

  // 4 longitudinal corner rails along X
  for (const [cy, cz] of corners) {
    truss.add(
      makeTubeBetween(
        THREE,
        new THREE.Vector3(-hx, cy, cz),
        new THREE.Vector3(hx, cy, cz),
        railR,
        5,
        mat
      )
    );
  }

  // Bay rings & alternating diagonal X-braces on all 4 truss faces
  for (let i = 0; i <= bays; i++) {
    const x = lerp(-hx, hx, i / bays);
    for (let c = 0; c < 4; c++) {
      const [y0, z0] = corners[c];
      const [y1, z1] = corners[(c + 1) % 4];
      truss.add(
        makeTubeBetween(
          THREE,
          new THREE.Vector3(x, y0, z0),
          new THREE.Vector3(x, y1, z1),
          braceR,
          4,
          mat
        )
      );
    }

    if (i < bays) {
      const xn = lerp(-hx, hx, (i + 1) / bays);
      const flip = i % 2 === 0;
      for (let c = 0; c < 4; c++) {
        const [y0, z0] = corners[c];
        const [y1, z1] = corners[(c + 1) % 4];
        const a = new THREE.Vector3(flip ? x : xn, y0, z0);
        const b = new THREE.Vector3(flip ? xn : x, y1, z1);
        truss.add(makeTubeBetween(THREE, a, b, braceR * 0.9, 4, mat));
      }
    }
  }

  return truss;
}

function makeSolarSegment(THREE, width, height, frameMat, cellMat, barMat) {
  const seg = new THREE.Group();

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.08, 0.048, height + 0.08),
    frameMat
  );
  seg.add(frame);

  const cells = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.95, 0.058, height * 0.92),
    cellMat
  );
  seg.add(cells);

  // Subtle gold side trim rails
  for (const zs of [-1, 1]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.04, 0.068, 0.025),
      barMat
    );
    rail.position.z = zs * (height * 0.48);
    seg.add(rail);
  }

  // Structural rear spine bar
  const spine = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.14, 0.072, 0.036),
    frameMat
  );
  seg.add(spine);

  return seg;
}

// ---------------------------------------------------------------------------
// Volumetric Plasma Plume & Exhaust Spark Shaders (GLSL ES 1.00 safe)
// ---------------------------------------------------------------------------

const PLUME_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PLUME_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uThrust;
  uniform vec3 uColorCore;
  uniform vec3 uColorOuter;
  uniform float uOpacityScale;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vNormalWorld + vec3(0.0, 1e-5, 0.0));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(0.0, 1e-5, 0.0));

    // vUv.y runs 0 (nozzle exit) -> 1 (plume tail tip)
    float along = clamp(vUv.y, 0.0, 1.0);
    float edgeSoft = pow(max(abs(dot(N, V)), 1e-5), 1.45);
    float headFade = smoothstep(0.0, 0.08, along);
    float tailFade = pow(max(1.0 - along, 1e-5), 1.85);

    // Subtle Mach shock diamond modulation along exhaust stream
    float shock = 0.78 + 0.22 * sin(along * 26.0 - uTime * (16.0 + uThrust * 20.0));
    vec3 col = mix(uColorCore, uColorOuter, smoothstep(0.05, 0.78, along));
    float alpha = edgeSoft * headFade * tailFade * shock * uOpacityScale;

    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col * (1.2 + uThrust * 1.1), alpha);
  }
`;

const SPARK_VERTEX_SHADER = /* glsl */ `
  attribute float aLife;
  attribute float aSize;

  uniform float uPixelRatio;
  uniform float uThrust;

  varying float vLife;

  void main() {
    vLife = aLife;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float fade = sin(clamp(aLife, 0.0, 1.0) * 3.14159265);
    float distScale = 22.0 / max(-mvPos.z, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * distScale * (0.65 + uThrust * 0.55) * (0.5 + 0.5 * fade), 1.0, 12.0);
  }
`;

const SPARK_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSparkColor;
  uniform float uOpacity;
  varying float vLife;

  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    if (d > 0.5) discard;

    float core = exp(-d * d * 20.0);
    float fade = pow(max(1.0 - vLife, 1e-5), 1.45) * smoothstep(0.0, 0.12, vLife);
    float alpha = core * fade * uOpacity;
    gl_FragColor = vec4(uSparkColor * 1.6, alpha);
  }
`;

// ---------------------------------------------------------------------------
// Hero Spaceship: buildOrbitalProbe
// ---------------------------------------------------------------------------

export function buildOrbitalProbe(THREE) {
  const group = new THREE.Group();
  group.name = 'OrbitalProbe';

  const kaptonTex = getKaptonFoilTextures(THREE);
  const solarTex = getSolarCellTextures(THREE);
  const ceramicTex = getCeramicHullTextures(THREE);

  // Materials calibrated for procedural PMREM env reflections + crisp low-poly shadow read
  const goldFoilMat = new THREE.MeshStandardMaterial({
    color: kaptonTex ? '#ffffff' : '#e5b046',
    map: kaptonTex?.map ?? null,
    bumpMap: kaptonTex?.bumpMap ?? null,
    bumpScale: 0.045,
    roughnessMap: kaptonTex?.roughnessMap ?? null,
    roughness: kaptonTex ? 0.92 : 0.36,
    metalness: 0.72,
    flatShading: true,
    emissive: '#3e2306',
    emissiveIntensity: 0.22,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#8e9bad',
    metalness: 0.68,
    roughness: 0.3,
    flatShading: true,
    emissive: '#121926',
    emissiveIntensity: 0.14,
  });

  const slateMat = new THREE.MeshStandardMaterial({
    color: '#3c4b62',
    metalness: 0.48,
    roughness: 0.42,
    flatShading: true,
    emissive: '#0c1420',
    emissiveIntensity: 0.16,
  });

  const darkTileMat = new THREE.MeshStandardMaterial({
    color: '#252c36',
    metalness: 0.24,
    roughness: 0.68,
    flatShading: true,
    emissive: '#080b10',
    emissiveIntensity: 0.1,
  });

  const copperPipeMat = new THREE.MeshStandardMaterial({
    color: '#c9884f',
    metalness: 0.66,
    roughness: 0.32,
    emissive: '#281408',
    emissiveIntensity: 0.16,
  });

  const hullWhiteMat = new THREE.MeshStandardMaterial({
    color: ceramicTex ? '#ffffff' : '#dde3ea',
    map: ceramicTex?.map ?? null,
    bumpMap: ceramicTex?.bumpMap ?? null,
    bumpScale: 0.018,
    metalness: 0.12,
    roughness: 0.52,
    flatShading: true,
    emissive: '#0f1622',
    emissiveIntensity: 0.12,
  });

  const radiatorMat = new THREE.MeshStandardMaterial({
    color: '#dce4ec',
    metalness: 0.24,
    roughness: 0.42,
    flatShading: true,
    emissive: '#3b1e08',
    emissiveIntensity: 0.06,
  });

  const orangeStripeMat = new THREE.MeshStandardMaterial({
    color: '#df8139',
    metalness: 0.18,
    roughness: 0.48,
    flatShading: true,
    emissive: '#221004',
    emissiveIntensity: 0.14,
  });

  const solarCellMat = new THREE.MeshStandardMaterial({
    color: solarTex ? '#ffffff' : '#193768',
    map: solarTex?.map ?? null,
    bumpMap: solarTex?.bumpMap ?? null,
    bumpScale: 0.014,
    roughnessMap: solarTex?.roughnessMap ?? null,
    roughness: solarTex ? 0.9 : 0.26,
    metalness: 0.58,
    emissive: '#0a2042',
    emissiveIntensity: 0.38,
  });

  const busbarMat = new THREE.MeshStandardMaterial({
    color: '#d2b068',
    metalness: 0.62,
    roughness: 0.3,
  });

  const amberWindowMat = new THREE.MeshStandardMaterial({
    color: '#ffcf86',
    emissive: '#ffaa44',
    emissiveIntensity: 1.45,
    roughness: 0.18,
    metalness: 0.1,
  });

  const opticMat = new THREE.MeshStandardMaterial({
    color: '#10243b',
    metalness: 0.72,
    roughness: 0.14,
    emissive: '#1f6488',
    emissiveIntensity: 0.48,
  });

  const beaconCyanMat = new THREE.MeshBasicMaterial({ color: '#45e3ff' });
  const beaconAmberMat = new THREE.MeshBasicMaterial({ color: '#ffbe6b' });

  // --- 1. Main Crinkled Kapton Bus & External Avionics (-0.64 .. +0.76) ---
  const busGeo = new THREE.CylinderGeometry(0.75, 0.81, 1.4, 8, 1);
  busGeo.rotateX(Math.PI / 2);
  const bus = new THREE.Mesh(busGeo, goldFoilMat);
  bus.position.z = 0.06;
  group.add(bus);

  // Beveled dark-slate structural collar rings (fore, mid, aft)
  for (const [cz, rad, thick] of [
    [-0.64, 0.83, 0.16],
    [0.06, 0.84, 0.09],
    [0.76, 0.85, 0.18],
  ]) {
    const collarGeo = new THREE.CylinderGeometry(rad, rad * 0.98, thick, 8, 1);
    collarGeo.rotateX(Math.PI / 2);
    const collar = new THREE.Mesh(collarGeo, slateMat);
    collar.position.z = cz;
    group.add(collar);
  }

  // External avionics boxes, copper cable conduits & EVA handholds along flanks
  for (const side of [-1, 1]) {
    const avBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.56), slateMat);
    avBox.position.set(side * 0.78, 0.34, -0.18);
    avBox.rotation.z = side * -0.35;
    group.add(avBox);

    const avTrim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.44), goldFoilMat);
    avTrim.position.set(side * 0.86, 0.36, -0.18);
    avTrim.rotation.z = side * -0.35;
    group.add(avTrim);

    // Copper cable conduit along fuselage lower flank
    const conduit = makeTubeBetween(
      THREE,
      new THREE.Vector3(side * 0.62, -0.52, -0.58),
      new THREE.Vector3(side * 0.66, -0.52, 0.74),
      0.028,
      6,
      copperPipeMat
    );
    group.add(conduit);

    // Delicate EVA grab rail
    const rail = makeTubeBetween(
      THREE,
      new THREE.Vector3(side * 0.76, 0.18, 0.28),
      new THREE.Vector3(side * 0.76, 0.18, 0.64),
      0.015,
      5,
      hullWhiteMat
    );
    group.add(rail);
  }

  // --- 2. Tapered Ceramic Forward Command / Instrument Module (-1.54 .. -0.64) ---
  const fairingGeo = new THREE.CylinderGeometry(0.55, 0.75, 0.62, 10, 1);
  fairingGeo.rotateX(Math.PI / 2);
  const fairing = new THREE.Mesh(fairingGeo, hullWhiteMat);
  fairing.position.z = -1.02;
  group.add(fairing);

  const stripeGeo = new THREE.CylinderGeometry(0.64, 0.68, 0.11, 10, 1);
  stripeGeo.rotateX(Math.PI / 2);
  const stripe = new THREE.Mesh(stripeGeo, orangeStripeMat);
  stripe.position.z = -0.94;
  group.add(stripe);

  // Dark charcoal thermal belly tiles underneath forward module
  const bellyShield = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.14, 0.92), darkTileMat);
  bellyShield.position.set(0, -0.68, -0.46);
  group.add(bellyShield);

  // Recessed warm-amber illuminated viewport / sensor bay with dark mullions
  for (const side of [-1, 1]) {
    const vpFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.28), slateMat);
    vpFrame.position.set(side * 0.56, 0.34, -0.84);
    vpFrame.rotation.z = side * -0.45;
    group.add(vpFrame);

    const vpGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.21), amberWindowMat);
    vpGlass.position.set(side * 0.6, 0.36, -0.84);
    vpGlass.rotation.z = side * -0.45;
    group.add(vpGlass);

    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.025), slateMat);
    mullion.position.set(side * 0.605, 0.36, -0.84);
    mullion.rotation.z = side * -0.45;
    group.add(mullion);
  }

  // Forward nose optical star-tracker turret pointing -Z
  const noseCapGeo = new THREE.CylinderGeometry(0.28, 0.50, 0.28, 10, 1);
  noseCapGeo.rotateX(Math.PI / 2);
  const noseCap = new THREE.Mesh(noseCapGeo, slateMat);
  noseCap.position.z = -1.44;
  group.add(noseCap);

  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), opticMat);
  lens.position.z = -1.56;
  group.add(lens);

  // Twin delicate swept whip antennas on forward collar
  for (const side of [-1, 1]) {
    const whip = makeTubeBetween(
      THREE,
      new THREE.Vector3(side * 0.42, 0.66, -0.68),
      new THREE.Vector3(side * 0.62, 1.08, -0.42),
      0.011,
      4,
      titaniumMat
    );
    group.add(whip);
  }

  // Off-center nose sensor boom with glowing amber tip
  const noseBoom = makeTubeBetween(
    THREE,
    new THREE.Vector3(-0.34, -0.26, -1.08),
    new THREE.Vector3(-0.34, -0.26, -1.86),
    0.02,
    6,
    titaniumMat
  );
  group.add(noseBoom);

  const noseTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), beaconAmberMat);
  noseTip.position.set(-0.34, -0.26, -1.89);
  group.add(noseTip);

  // --- 3. Hero Aft Engine Cluster (Camera-Facing +Z Section!) ---
  const aftGroup = new THREE.Group();
  aftGroup.name = 'AftEngineCluster';

  // Aft structural octagonal mounting ring + exposed open truss cage (z: 0.80 -> 1.38)
  const aftRingOuter = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.048, 6, 8), slateMat);
  aftRingOuter.position.z = 1.36;
  aftRingOuter.rotation.z = Math.PI / 8;
  aftGroup.add(aftRingOuter);

  const aftRingInner = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.036, 6, 8), titaniumMat);
  aftRingInner.position.z = 1.24;
  aftGroup.add(aftRingInner);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const aNext = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;
    const pFront = new THREE.Vector3(Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0.82);
    const pBack = new THREE.Vector3(Math.cos(a) * 0.76, Math.sin(a) * 0.76, 1.36);
    const pBackNext = new THREE.Vector3(Math.cos(aNext) * 0.76, Math.sin(aNext) * 0.76, 1.36);
    aftGroup.add(makeTubeBetween(THREE, pFront, pBack, 0.024, 5, slateMat));
    aftGroup.add(makeTubeBetween(THREE, pFront, pBackNext, 0.014, 4, titaniumMat));
  }

  // Central aft bulkhead plate (recessed behind tanks)
  const aftPlateGeo = new THREE.CylinderGeometry(0.68, 0.76, 0.16, 8, 1);
  aftPlateGeo.rotateX(Math.PI / 2);
  const aftPlate = new THREE.Mesh(aftPlateGeo, slateMat);
  aftPlate.position.z = 0.86;
  aftGroup.add(aftPlate);

  // 2 spherical cryogenic propellant tanks housed visibly inside aft truss bays
  for (const side of [-1, 1]) {
    const tankPos = new THREE.Vector3(side * 0.48, 0.0, 1.07);
    const tank = new THREE.Mesh(
      new THREE.SphereGeometry(0.245, 14, 12),
      new THREE.MeshStandardMaterial({
        color: '#dfe5ed',
        metalness: 0.25,
        roughness: 0.34,
        emissive: '#101824',
        emissiveIntensity: 0.12,
      })
    );
    tank.position.copy(tankPos);
    aftGroup.add(tank);

    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.248, 0.022, 6, 16),
      goldFoilMat
    );
    band.position.copy(tankPos);
    band.rotation.y = Math.PI / 2;
    aftGroup.add(band);

    // Curved copper propellant feed pipe curving cleanly into the central drive collar
    const pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.48, -0.22, 1.07),
      new THREE.Vector3(side * 0.46, -0.34, 1.24),
      new THREE.Vector3(side * 0.26, -0.18, 1.28),
      new THREE.Vector3(side * 0.18, -0.06, 1.20),
    ]);
    const pipeMesh = new THREE.Mesh(
      new THREE.TubeGeometry(pipeCurve, 12, 0.022, 6, false),
      copperPipeMat
    );
    aftGroup.add(pipeMesh);

    // Upper return feed tube
    const topPipe = makeTubeBetween(
      THREE,
      new THREE.Vector3(side * 0.44, 0.22, 1.06),
      new THREE.Vector3(side * 0.24, 0.16, 1.16),
      0.018,
      5,
      copperPipeMat
    );
    aftGroup.add(topPipe);
  }

  // Central Main Ion / Plasma Drive Bell (lathe-turned ribbed titanium bell)
  const bellProfile = [
    new THREE.Vector2(0.16, 0.0),
    new THREE.Vector2(0.19, 0.12),
    new THREE.Vector2(0.28, 0.28),
    new THREE.Vector2(0.36, 0.46),
    new THREE.Vector2(0.41, 0.62),
  ];
  const driveBellGeo = new THREE.LatheGeometry(bellProfile, 18);
  driveBellGeo.rotateX(Math.PI / 2);
  const driveBell = new THREE.Mesh(
    driveBellGeo,
    new THREE.MeshStandardMaterial({
      color: '#7a8799',
      metalness: 0.68,
      roughness: 0.3,
      side: THREE.DoubleSide,
      flatShading: true,
      emissive: '#0e1622',
      emissiveIntensity: 0.14,
    })
  );
  driveBell.position.z = 1.04;
  aftGroup.add(driveBell);

  // 3 raised circumferential cooling rings around main drive bell
  for (const [rz, rr] of [
    [1.22, 0.245],
    [1.38, 0.325],
    [1.56, 0.395],
  ]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.022, 6, 18), titaniumMat);
    ring.position.z = rz;
    aftGroup.add(ring);
  }

  // 6 external axial stiffener ribs
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ribStart = new THREE.Vector3(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 1.12);
    const ribEnd = new THREE.Vector3(Math.cos(a) * 0.41, Math.sin(a) * 0.41, 1.63);
    aftGroup.add(makeTubeBetween(THREE, ribStart, ribEnd, 0.015, 4, slateMat));
  }

  // Recessed glowing cyan-white ion accelerator throat core
  const throatCoreMat = new THREE.MeshBasicMaterial({ color: '#c8f8ff' });
  const throatCore = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), throatCoreMat);
  throatCore.position.z = 1.14;
  aftGroup.add(throatCore);

  const throatRingMat = new THREE.MeshBasicMaterial({
    color: '#45e3ff',
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const throatRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 6, 16), throatRingMat);
  throatRing.position.z = 1.32;
  aftGroup.add(throatRing);

  // Volumetric dual-layer plasma exhaust plume (smooth axial & Fresnel shader fade)
  const mainOuterGeo = new THREE.CylinderGeometry(0.36, 0.14, 1.0, 16, 1, true);
  mainOuterGeo.rotateX(Math.PI / 2);
  mainOuterGeo.translate(0, 0, 0.5);
  const mainOuterUniforms = {
    uTime: { value: 0 },
    uThrust: { value: 0 },
    uColorCore: { value: new THREE.Color('#65ebff') },
    uColorOuter: { value: new THREE.Color('#1f78c8') },
    uOpacityScale: { value: 0.35 },
  };
  const mainOuterPlume = new THREE.Mesh(
    mainOuterGeo,
    new THREE.ShaderMaterial({
      uniforms: mainOuterUniforms,
      vertexShader: PLUME_VERTEX_SHADER,
      fragmentShader: PLUME_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
  );
  mainOuterPlume.position.z = 1.48;
  aftGroup.add(mainOuterPlume);

  const mainInnerGeo = new THREE.CylinderGeometry(0.19, 0.06, 1.0, 12, 1, true);
  mainInnerGeo.rotateX(Math.PI / 2);
  mainInnerGeo.translate(0, 0, 0.5);
  const mainInnerUniforms = {
    uTime: { value: 0 },
    uThrust: { value: 0 },
    uColorCore: { value: new THREE.Color('#f4feff') },
    uColorOuter: { value: new THREE.Color('#45e3ff') },
    uOpacityScale: { value: 0.55 },
  };
  const mainInnerPlume = new THREE.Mesh(
    mainInnerGeo,
    new THREE.ShaderMaterial({
      uniforms: mainInnerUniforms,
      vertexShader: PLUME_VERTEX_SHADER,
      fragmentShader: PLUME_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
  );
  mainInnerPlume.position.z = 1.42;
  aftGroup.add(mainInnerPlume);

  // Real-time bounce PointLight just behind drive bell lighting aft truss, tanks & fins
  const ionLight = new THREE.PointLight('#45e3ff', 1.4, 7.5, 2);
  ionLight.position.set(0, 0, 1.66);
  aftGroup.add(ionLight);

  // Pooled trailing ion micro-sparks streaming aft along +Z
  const sparkCount = 56;
  const sparkRng = mulberry32(8421);
  const sparkPositions = new Float32Array(sparkCount * 3);
  const sparkLives = new Float32Array(sparkCount);
  const sparkSizes = new Float32Array(sparkCount);
  const sparkSeeds = [];

  for (let i = 0; i < sparkCount; i++) {
    const life = sparkRng();
    const angle = sparkRng() * Math.PI * 2;
    const rad = (0.04 + sparkRng() * 0.24) * (0.4 + life * 1.15);
    sparkSeeds.push({
      life,
      speed: 0.55 + sparkRng() * 0.65,
      angle,
      spread: 0.08 + sparkRng() * 0.24,
      maxDist: 1.8 + sparkRng() * 2.2,
    });
    sparkPositions[i * 3] = Math.cos(angle) * rad;
    sparkPositions[i * 3 + 1] = Math.sin(angle) * rad;
    sparkPositions[i * 3 + 2] = 1.56 + life * 2.4;
    sparkLives[i] = life;
    sparkSizes[i] = 0.8 + sparkRng() * 1.5;
  }

  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  sparkGeo.setAttribute('aLife', new THREE.BufferAttribute(sparkLives, 1));
  sparkGeo.setAttribute('aSize', new THREE.BufferAttribute(sparkSizes, 1));

  const sparkMat = new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
      uThrust: { value: 0 },
      uSparkColor: { value: new THREE.Color('#65ebff') },
      uOpacity: { value: 0.45 },
    },
    vertexShader: SPARK_VERTEX_SHADER,
    fragmentShader: SPARK_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  aftGroup.add(sparkPoints);

  // 2 Swept Thermal Radiator Fins (dorsal-aft & ventral-aft with recessed heat-pipe ribs)
  const radPipeColor = new THREE.Color('#3b1e08');
  for (const dirY of [1, -1]) {
    const fin = new THREE.Group();
    fin.position.set(0, dirY * 0.68, 1.05);

    const panelShape = new THREE.Shape();
    panelShape.moveTo(0, 0);
    panelShape.lineTo(0.42, dirY * 0.14);
    panelShape.lineTo(0.68, dirY * 0.62);
    panelShape.lineTo(0.18, dirY * 0.56);
    panelShape.closePath();

    const finGeo = new THREE.ExtrudeGeometry(panelShape, { depth: 0.042, bevelEnabled: false });
    finGeo.translate(0, 0, -0.021);
    // Rotate so fin sweeps backward along +Z cleanly in YZ plane
    finGeo.rotateY(-Math.PI / 2);

    const blade = new THREE.Mesh(finGeo, radiatorMat);
    fin.add(blade);

    // Recessed heat-pipe ribs on both sides
    for (let r = 0; r < 3; r++) {
      const zOff = 0.20 + r * 0.14;
      const pipe = makeTubeBetween(
        THREE,
        new THREE.Vector3(0, dirY * 0.08, zOff * 0.65),
        new THREE.Vector3(0, dirY * 0.52, zOff),
        0.014,
        4,
        titaniumMat
      );
      fin.add(pipe);
    }

    aftGroup.add(fin);
  }

  // 4 Canted Attitude-Control RCS Quad Pods
  const rcsThrusters = [];
  const rcsOffsets = [
    [-0.66, 0.58],
    [0.66, 0.58],
    [-0.66, -0.58],
    [0.66, -0.58],
  ];
  const rcsBellGeo = new THREE.CylinderGeometry(0.052, 0.11, 0.20, 8, 1, true);
  rcsBellGeo.rotateX(Math.PI / 2);
  const rcsPlumeGeo = new THREE.ConeGeometry(0.10, 0.72, 8, 1, true);
  rcsPlumeGeo.rotateX(Math.PI / 2);
  rcsPlumeGeo.translate(0, 0, 0.36);

  for (let i = 0; i < rcsOffsets.length; i++) {
    const [nx, ny] = rcsOffsets[i];
    const pod = new THREE.Group();
    pod.position.set(nx, ny, 0.96);
    pod.rotation.set(-ny * 0.16, nx * 0.16, 0);

    const block = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.22), slateMat);
    block.position.z = -0.08;
    pod.add(block);

    const bell = new THREE.Mesh(rcsBellGeo, titaniumMat);
    bell.position.z = 0.08;
    pod.add(bell);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.014, 5, 10), copperPipeMat);
    collar.position.z = 0.11;
    pod.add(collar);

    const pMat = new THREE.MeshBasicMaterial({
      color: '#45e3ff',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const plume = new THREE.Mesh(rcsPlumeGeo, pMat);
    plume.position.z = 0.16;
    pod.add(plume);

    aftGroup.add(pod);
    rcsThrusters.push({ plume, pMat, phase: i * 1.57 });
  }

  group.add(aftGroup);

  // --- 4. Articulated Dorsal Parabolic High-Gain Dish & Magnetometer Boom ---
  const dishPivot = new THREE.Group();
  dishPivot.position.set(0.0, 0.92, -0.08);
  dishPivot.rotation.set(-0.34, 0.12, 0.0);

  const gimbalDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.18, 8), slateMat);
  gimbalDrum.position.y = -0.14;
  dishPivot.add(gimbalDrum);

  const dishPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.2, 0.03),
    new THREE.Vector2(0.42, 0.12),
    new THREE.Vector2(0.62, 0.26),
    new THREE.Vector2(0.7, 0.34),
  ];
  const dishGeo = new THREE.LatheGeometry(dishPoints, 20);
  const dish = new THREE.Mesh(
    dishGeo,
    new THREE.MeshStandardMaterial({
      color: '#e0e6ec',
      metalness: 0.24,
      roughness: 0.42,
      side: THREE.DoubleSide,
      flatShading: true,
    })
  );
  dishPivot.add(dish);

  // 6 radial rear structural truss ribs behind the dish
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    dishPivot.add(
      makeTubeBetween(
        THREE,
        new THREE.Vector3(Math.cos(a) * 0.12, -0.08, Math.sin(a) * 0.12),
        new THREE.Vector3(Math.cos(a) * 0.64, 0.27, Math.sin(a) * 0.64),
        0.016,
        4,
        titaniumMat
      )
    );
  }

  // Exact vector-aligned gold feed-horn tripod
  const hornTarget = new THREE.Vector3(0, 0.56, 0);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const basePt = new THREE.Vector3(Math.cos(a) * 0.54, 0.18, Math.sin(a) * 0.54);
    dishPivot.add(makeTubeBetween(THREE, basePt, hornTarget, 0.014, 5, goldFoilMat));
  }
  const feedHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.068, 0.15, 8), goldFoilMat);
  feedHorn.position.y = 0.55;
  dishPivot.add(feedHorn);

  const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), beaconCyanMat);
  beaconMesh.position.set(0.0, 0.67, 0.0);
  dishPivot.add(beaconMesh);

  const { halo: beaconHalo, haloMat: beaconHaloMat, baseSize: beaconBaseSize } = makeStrobeHalo(
    THREE,
    '#45e3ff',
    0.48,
    0.58
  );
  beaconHalo.position.copy(beaconMesh.position);
  dishPivot.add(beaconHalo);

  group.add(dishPivot);

  // Sleek side/ventral lattice magnetometer boom
  const magBoom = makeOpenLatticeTruss(THREE, 1.45, 0.11, 0.11, 5, 0.012, 0.008, titaniumMat);
  magBoom.position.set(0.92, -0.58, -0.34);
  magBoom.rotation.set(0.18, 0.36, -0.55);
  group.add(magBoom);

  const magHead = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.16), goldFoilMat);
  magHead.position.set(1.52, -0.96, -0.58);
  group.add(magHead);

  // --- 5. 3-Segment Accordion Solar Wing Arrays ---
  const wingPivots = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.86, 0.0, 0.12);

    // Rotary gimbal collar + X-brace mounting yoke
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.24, 8), slateMat);
    collar.rotation.z = Math.PI / 2;
    pivot.add(collar);

    pivot.add(
      makeTubeBetween(
        THREE,
        new THREE.Vector3(side * 0.08, 0.14, 0.0),
        new THREE.Vector3(side * 0.44, 0.0, 0.36),
        0.018,
        5,
        titaniumMat
      )
    );
    pivot.add(
      makeTubeBetween(
        THREE,
        new THREE.Vector3(side * 0.08, -0.14, 0.0),
        new THREE.Vector3(side * 0.44, 0.0, -0.36),
        0.018,
        5,
        titaniumMat
      )
    );

    const segWidth = 0.90;
    const segGap = 0.09;
    let curX = side * 0.44;

    for (let sIdx = 0; sIdx < 3; sIdx++) {
      const seg = makeSolarSegment(THREE, segWidth, 1.02 - sIdx * 0.06, slateMat, solarCellMat, busbarMat);
      seg.position.x = curX + side * (segWidth * 0.5);
      // Slight accordion dihedral tilt so each segment glints slightly differently
      seg.rotation.z = side * (sIdx === 1 ? -0.045 : 0.035);
      pivot.add(seg);

      curX += side * segWidth;

      if (sIdx < 2) {
        const hingeBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.046, 0.72), titaniumMat);
        hingeBar.position.x = curX + side * (segGap * 0.5);
        pivot.add(hingeBar);
        curX += side * segGap;
      }
    }

    // Port amber / Starboard cyan wingtip nav strobe with soft sprite halo
    const tipColor = side < 0 ? '#ffbe6b' : '#45e3ff';
    const tipLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 8, 6),
      side < 0 ? beaconAmberMat : beaconCyanMat
    );
    tipLight.position.set(curX + side * 0.08, 0.0, 0.0);
    pivot.add(tipLight);

    const { halo: tipHalo } = makeStrobeHalo(THREE, tipColor, 0.34, 0.52);
    tipHalo.position.copy(tipLight.position);
    pivot.add(tipHalo);

    pivot.rotation.x = 0.24;
    wingPivots.push(pivot);
    group.add(pivot);
  }

  // Color endpoints for smooth zero-GC updates
  const cyanCore = new THREE.Color('#65ebff');
  const amberCore = new THREE.Color('#ffc478');
  const blueOuter = new THREE.Color('#1f78c8');
  const amberOuter = new THREE.Color('#eb8238');
  const cyanLight = new THREE.Color('#45e3ff');
  const amberLight = new THREE.Color('#ffbd68');
  const throatBase = new THREE.Color('#d2faff');

  function update(dt, elapsed, thrustVelocity = 0, sunrise = 0) {
    const step = Math.min(Math.max(dt || 0, 0), 0.1);
    const t = elapsed || 0;
    const thrust = clamp01(Math.abs(thrustVelocity || 0));
    const s = clamp01(sunrise || 0);

    // Solar wings gently track the rising sun
    const targetPitch = 0.18 + s * 0.46 + Math.sin(t * 0.24) * 0.06;
    for (let i = 0; i < wingPivots.length; i++) {
      wingPivots[i].rotation.x = targetPitch + (i === 0 ? 0.02 : -0.02) * Math.sin(t * 0.18);
    }

    // Dish subtle tracking sweep
    dishPivot.rotation.y = 0.12 + Math.sin(t * 0.36) * 0.16;

    // Dorsal beacon pulse
    const pulse = 0.55 + 0.45 * Math.sin(t * 3.8);
    beaconHaloMat.opacity = 0.24 + pulse * 0.56;
    beaconHalo.scale.setScalar(beaconBaseSize * (0.78 + pulse * 0.45));

    // Warm Kapton foil glow subtly during sunrise
    goldFoilMat.emissiveIntensity = lerp(0.20, 0.38, s);

    // Main volumetric ion plume + PointLight + radiator heat-pipe warmth
    const flicker = 0.94 + 0.06 * Math.sin(t * 29.0);
    const mainLen = (0.72 + thrust * 2.15) * flicker;
    const mainRad = lerp(0.84, 1.32, thrust);

    mainOuterPlume.scale.set(mainRad, mainRad, mainLen * 1.15);
    mainInnerPlume.scale.set(mainRad * 0.85, mainRad * 0.85, mainLen * 0.78);

    const warmMix = clamp01(thrust * 0.48 + s * 0.26);
    mainOuterUniforms.uTime.value = t;
    mainOuterUniforms.uThrust.value = thrust;
    mainOuterUniforms.uColorCore.value.lerpColors(cyanCore, amberCore, warmMix * 0.65);
    mainOuterUniforms.uColorOuter.value.lerpColors(blueOuter, amberOuter, warmMix);
    mainOuterUniforms.uOpacityScale.value = clamp01((0.32 + thrust * 0.52) * flicker);

    mainInnerUniforms.uTime.value = t;
    mainInnerUniforms.uThrust.value = thrust;
    mainInnerUniforms.uColorOuter.value.lerpColors(cyanCore, amberCore, warmMix * 0.55);
    mainInnerUniforms.uOpacityScale.value = clamp01((0.46 + thrust * 0.48) * flicker);

    throatCoreMat.color.lerpColors(throatBase, amberCore, warmMix * 0.4);
    throatRingMat.color.lerpColors(cyanLight, amberLight, warmMix * 0.6);

    ionLight.color.lerpColors(cyanLight, amberLight, warmMix * 0.72);
    ionLight.intensity = lerp(1.0, 3.6, thrust) * flicker;

    // Radiator fins warm faint amber during thrust
    radPipeColor.setRGB(lerp(0.16, 0.78, thrust), lerp(0.08, 0.32, thrust), lerp(0.04, 0.08, thrust));
    radiatorMat.emissive.copy(radPipeColor);
    radiatorMat.emissiveIntensity = lerp(0.06, 0.46, thrust);

    // Trailing exhaust micro-sparks
    sparkMat.uniforms.uThrust.value = thrust;
    sparkMat.uniforms.uOpacity.value = lerp(0.28, 0.85, thrust);
    sparkMat.uniforms.uSparkColor.value.lerpColors(cyanCore, amberCore, warmMix * 0.6);

    const posArr = sparkGeo.attributes.position.array;
    const lifeArr = sparkGeo.attributes.aLife.array;
    const speedScale = 0.65 + thrust * 2.2;
    for (let i = 0; i < sparkSeeds.length; i++) {
      const sd = sparkSeeds[i];
      sd.life += sd.speed * speedScale * step;
      if (sd.life >= 1.0) sd.life -= Math.floor(sd.life);

      const radial = sd.spread * (0.35 + sd.life * 1.45);
      const twist = sd.angle + sd.life * 1.2;
      posArr[i * 3] = Math.cos(twist) * radial;
      posArr[i * 3 + 1] = Math.sin(twist) * radial;
      posArr[i * 3 + 2] = 1.52 + sd.life * (sd.maxDist * lerp(0.6, 1.35, thrust));
      lifeArr[i] = sd.life;
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.aLife.needsUpdate = true;

    // 4 RCS attitude-control mini-plumes
    for (let i = 0; i < rcsThrusters.length; i++) {
      const rt = rcsThrusters[i];
      const rf = 0.90 + 0.10 * Math.sin(t * 24.0 + rt.phase);
      const len = (0.28 + thrust * 1.25) * rf;
      rt.plume.scale.set(lerp(0.65, 1.15, thrust), lerp(0.65, 1.15, thrust), len);
      rt.pMat.opacity = clamp01((0.18 + thrust * 0.48) * rf);
      rt.pMat.color.lerpColors(cyanLight, amberLight, warmMix * 0.65);
    }
  }

  update(0.016, 0, 0, 0);

  return { group, update };
}

// ---------------------------------------------------------------------------
// Docking Station Overhaul: buildDockingStation
// ---------------------------------------------------------------------------

export function buildDockingStation(THREE) {
  const group = new THREE.Group();
  group.name = 'DockingStation';

  const kaptonTex = getKaptonFoilTextures(THREE);
  const solarTex = getSolarCellTextures(THREE);
  const ceramicTex = getCeramicHullTextures(THREE);

  const hullMat = new THREE.MeshStandardMaterial({
    color: ceramicTex ? '#ffffff' : '#d8dfe8',
    map: ceramicTex?.map ?? null,
    bumpMap: ceramicTex?.bumpMap ?? null,
    bumpScale: 0.018,
    metalness: 0.12,
    roughness: 0.52,
    flatShading: true,
    emissive: '#0f1622',
    emissiveIntensity: 0.12,
  });

  const darkTrussMat = new THREE.MeshStandardMaterial({
    color: '#3f5068',
    metalness: 0.46,
    roughness: 0.44,
    flatShading: true,
    emissive: '#0d1522',
    emissiveIntensity: 0.16,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#8896a8',
    metalness: 0.6,
    roughness: 0.34,
    flatShading: true,
    emissive: '#101824',
    emissiveIntensity: 0.12,
  });

  const goldFoilMat = new THREE.MeshStandardMaterial({
    color: kaptonTex ? '#ffffff' : '#e5b046',
    map: kaptonTex?.map ?? null,
    bumpMap: kaptonTex?.bumpMap ?? null,
    bumpScale: 0.038,
    roughnessMap: kaptonTex?.roughnessMap ?? null,
    roughness: kaptonTex ? 0.92 : 0.38,
    metalness: 0.68,
    flatShading: true,
    emissive: '#382006',
    emissiveIntensity: 0.18,
  });

  const radiatorMat = new THREE.MeshStandardMaterial({
    color: '#e0e6ee',
    metalness: 0.2,
    roughness: 0.4,
    flatShading: true,
    side: THREE.DoubleSide,
    emissive: '#111926',
    emissiveIntensity: 0.1,
  });

  const orangeBandMat = new THREE.MeshStandardMaterial({
    color: '#df8139',
    metalness: 0.16,
    roughness: 0.5,
    flatShading: true,
    emissive: '#221004',
    emissiveIntensity: 0.14,
  });

  const solarCellMat = new THREE.MeshStandardMaterial({
    color: solarTex ? '#ffffff' : '#193562',
    map: solarTex?.map ?? null,
    bumpMap: solarTex?.bumpMap ?? null,
    bumpScale: 0.014,
    roughnessMap: solarTex?.roughnessMap ?? null,
    roughness: solarTex ? 0.9 : 0.28,
    metalness: 0.56,
    emissive: '#0b2042',
    emissiveIntensity: 0.36,
  });

  const busbarMat = new THREE.MeshStandardMaterial({
    color: '#c9a966',
    metalness: 0.56,
    roughness: 0.32,
  });

  const cupolaGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffcf86',
    emissive: '#ffaa44',
    emissiveIntensity: 1.4,
    roughness: 0.18,
    metalness: 0.1,
  });

  const amberStrobeMat = new THREE.MeshBasicMaterial({ color: '#ffbc6b' });
  const tealStrobeMat = new THREE.MeshBasicMaterial({ color: '#45e3ff' });

  // --- 1. True Open-Lattice 3D Truss Spine ---
  const spineTruss = makeOpenLatticeTruss(THREE, 10.6, 0.92, 0.92, 9, 0.052, 0.026, darkTrussMat);
  spineTruss.position.set(-1.1, 0.2, -0.4);
  group.add(spineTruss);

  // --- 2. Pressurized Habitat & Cross-Lab Modules with Bulkhead Rings ---
  const habGeo = new THREE.CylinderGeometry(1.18, 1.18, 4.4, 12, 1);
  habGeo.rotateZ(Math.PI / 2);
  const hab = new THREE.Mesh(habGeo, hullMat);
  hab.position.set(-1.8, 0.2, -0.4);
  group.add(hab);

  for (const bx of [-3.6, -2.1, -0.7, 0.25]) {
    const bulkRing = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.075, 6, 12), darkTrussMat);
    bulkRing.rotation.y = Math.PI / 2;
    bulkRing.position.set(bx, 0.2, -0.4);
    group.add(bulkRing);
  }

  const habBand = new THREE.Mesh(
    new THREE.CylinderGeometry(1.215, 1.215, 0.34, 12, 1).rotateZ(Math.PI / 2),
    orangeBandMat
  );
  habBand.position.set(-0.3, 0.2, -0.4);
  group.add(habBand);

  const westCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 1.18, 0.55, 12, 1).rotateZ(Math.PI / 2),
    darkTrussMat
  );
  westCap.position.set(-4.26, 0.2, -0.4);
  group.add(westCap);

  // Cross lab module extending along Z
  const lab = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 0.92, 5.2, 12, 1).rotateX(Math.PI / 2),
    hullMat
  );
  lab.position.set(-1.9, -0.05, -2.0);
  group.add(lab);

  for (const bz of [-4.2, -2.6, -0.9]) {
    const labRing = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.065, 6, 12), darkTrussMat);
    labRing.position.set(-1.9, -0.05, bz);
    group.add(labRing);
  }

  const labBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.955, 0.955, 0.30, 12, 1).rotateX(Math.PI / 2),
    orangeBandMat
  );
  labBand.position.set(-1.9, -0.05, -3.55);
  group.add(labBand);

  // External spherical propellant tank rack mounted on aft habitat flank
  const tankRack = new THREE.Group();
  tankRack.position.set(-3.1, -0.95, -0.4);
  const rackCage = makeOpenLatticeTruss(THREE, 2.2, 0.85, 0.72, 3, 0.03, 0.016, darkTrussMat);
  tankRack.add(rackCage);
  for (let i = 0; i < 4; i++) {
    const tx = -0.78 + i * 0.52;
    const tSphere = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), hullMat);
    tSphere.position.set(tx, 0, 0);
    tankRack.add(tSphere);
    const tBand = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.022, 5, 12), orangeBandMat);
    tBand.position.set(tx, 0, 0);
    tankRack.add(tBand);
  }
  group.add(tankRack);

  // Docked mini cargo resupply pod attached to lab's -Z node
  const cargoPod = new THREE.Group();
  cargoPod.position.set(-1.9, -0.05, -5.25);
  const podBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 1.15, 8, 1).rotateX(Math.PI / 2),
    goldFoilMat
  );
  cargoPod.add(podBody);
  const podCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.58, 0.32, 8, 1).rotateX(Math.PI / 2),
    darkTrussMat
  );
  podCollar.position.z = 0.68;
  cargoPod.add(podCollar);
  const podDome = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), titaniumMat);
  podDome.position.z = -0.62;
  cargoPod.add(podDome);
  group.add(cargoPod);

  // --- 3. Recessed Cupola Dome & Habitat Viewports with Dark Mullions ---
  const cupolaFrame = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.98, 0.68, 8, 1),
    darkTrussMat
  );
  cupolaFrame.position.set(-1.4, -1.16, -0.2);
  cupolaFrame.rotation.x = Math.PI;
  group.add(cupolaFrame);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const winGroup = new THREE.Group();
    winGroup.position.set(
      -1.4 + Math.cos(a) * 0.72,
      -1.10,
      -0.2 + Math.sin(a) * 0.72
    );
    winGroup.lookAt(-1.4 + Math.cos(a) * 3.0, -1.10, -0.2 + Math.sin(a) * 3.0);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.08), darkTrussMat);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.25, 0.095), cupolaGlowMat);
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.26, 0.11), darkTrussMat);
    winGroup.add(frame, pane, vBar);
    group.add(winGroup);
  }

  for (let i = 0; i < 4; i++) {
    const xPos = -3.1 + i * 0.75;
    const wFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.09), darkTrussMat);
    wFrame.position.set(xPos, 0.36, 0.74);
    const wPane = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.21, 0.105), cupolaGlowMat);
    wPane.position.set(xPos, 0.36, 0.74);
    const wBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.12), darkTrussMat);
    wBar.position.set(xPos, 0.36, 0.74);
    group.add(wFrame, wPane, wBar);
  }

  // --- 4. Detailed Docking Bay Airlock Collar + Capture Petals + Guidance Light Strip ---
  const dockArm = new THREE.Group();
  dockArm.position.set(1.6, -0.25, -1.65);
  dockArm.lookAt(5.5, -1.0, -4.6);

  const tunnel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.78, 3.6, 12, 1).rotateX(Math.PI / 2),
    hullMat
  );
  tunnel.position.z = 1.65;
  dockArm.add(tunnel);

  for (const tz of [0.85, 1.95, 2.95]) {
    const tRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.055, 6, 14), darkTrussMat);
    tRing.position.z = tz;
    dockArm.add(tRing);
  }

  const collarOuter = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.14, 8, 16), darkTrussMat);
  collarOuter.position.z = 3.5;
  dockArm.add(collarOuter);

  const collarRim = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.055, 6, 16), orangeBandMat);
  collarRim.position.z = 3.55;
  dockArm.add(collarRim);

  const darkHatch = new THREE.Mesh(
    new THREE.CircleGeometry(0.66, 12),
    new THREE.MeshBasicMaterial({ color: '#0a0f18' })
  );
  darkHatch.position.z = 3.44;
  dockArm.add(darkHatch);

  // 8 segmented capture petals arrayed radially around airlock rim
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.34), titaniumMat);
    petal.position.set(Math.cos(a) * 0.88, Math.sin(a) * 0.88, 3.74);
    petal.rotation.z = a + Math.PI * 0.5;
    petal.rotation.x = 0.22;
    dockArm.add(petal);
  }

  // Pulsing sequential cyan/amber docking guidance light strip pointing toward probe bay
  const guidePairs = [];
  for (let i = 0; i < 4; i++) {
    const zPos = 1.2 + i * 0.78;
    const colHex = i % 2 === 0 ? '#45e3ff' : '#ffbc6b';
    const gMat = new THREE.MeshBasicMaterial({ color: colHex });
    for (const sY of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.16), gMat);
      lamp.position.set(0.0, sY * 0.80, zPos);
      dockArm.add(lamp);
    }
    guidePairs.push({ mat: gMat, baseCol: new THREE.Color(colHex), idx: i });
  }

  // 4 collar alignment dots
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const guide = new THREE.Mesh(
      new THREE.SphereGeometry(0.064, 8, 6),
      i % 2 === 0 ? amberStrobeMat : tealStrobeMat
    );
    guide.position.set(Math.cos(a) * 0.98, Math.sin(a) * 0.98, 3.66);
    dockArm.add(guide);
  }
  group.add(dockArm);

  // --- 5. Ribbed Thermal Radiators ---
  for (const offset of [-3.4, -0.5]) {
    const radArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, 0.16), darkTrussMat);
    radArm.position.set(offset, 1.15, -1.3);
    group.add(radArm);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.8, 0.055), radiatorMat);
    panel.position.set(offset, 2.6, -1.3);
    panel.rotation.y = 0.22;
    group.add(panel);

    for (let r = -2; r <= 2; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.036, 2.74, 0.08), titaniumMat);
      rib.position.set(offset + r * 0.22 * Math.cos(0.22), 2.6, -1.3 - r * 0.22 * Math.sin(0.22));
      rib.rotation.y = 0.22;
      group.add(rib);
    }
  }

  // --- 6. Paired Photovoltaic Station Solar Arrays ---
  const solarPivots = [];
  for (const side of [-1, 1]) {
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 1.3), darkTrussMat);
    mast.position.set(-5.6, 0.2, -0.4 + side * 0.9);
    group.add(mast);

    const pivot = new THREE.Group();
    pivot.position.set(-5.6, 0.2, -0.4 + side * 1.45);
    const segA = makeSolarSegment(THREE, 1.65, 2.1, darkTrussMat, solarCellMat, busbarMat);
    segA.position.z = side * 1.18;
    const segB = makeSolarSegment(THREE, 1.65, 2.1, darkTrussMat, solarCellMat, busbarMat);
    segB.position.z = side * 3.42;
    pivot.add(segA, segB);
    pivot.rotation.z = 0.36;
    solarPivots.push(pivot);
    group.add(pivot);
  }

  // --- 7. Ribbed Rotating Communications Radar Dish ---
  const radarPivot = new THREE.Group();
  radarPivot.position.set(-1.9, 1.55, -2.6);
  const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.095, 0.98, 6), darkTrussMat);
  radarMast.position.y = -0.35;
  radarPivot.add(radarMast);

  const dishHolder = new THREE.Group();
  dishHolder.rotation.x = Math.PI * 0.35;
  dishHolder.position.y = 0.22;

  const radarDish = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.45, 0.12),
        new THREE.Vector2(0.92, 0.38),
      ],
      18
    ),
    new THREE.MeshStandardMaterial({
      color: '#dce3eb',
      metalness: 0.28,
      roughness: 0.42,
      side: THREE.DoubleSide,
      flatShading: true,
    })
  );
  dishHolder.add(radarDish);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    dishHolder.add(
      makeTubeBetween(
        THREE,
        new THREE.Vector3(0, -0.06, 0),
        new THREE.Vector3(Math.cos(a) * 0.85, 0.31, Math.sin(a) * 0.85),
        0.022,
        4,
        darkTrussMat
      )
    );
  }
  radarPivot.add(dishHolder);
  group.add(radarPivot);

  // --- 8. Soft Sprite Navigation Strobes ---
  const strobes = [];
  const strobeDefs = [
    { pos: [-6.4, 0.55, -0.4], color: '#ffbc6b', phase: 0.0, freq: 2.2 },
    { pos: [4.2, 0.55, -0.4], color: '#45e3ff', phase: 1.4, freq: 2.5 },
    { pos: [-1.9, 0.85, -4.6], color: '#ffbc6b', phase: 2.8, freq: 1.9 },
    { pos: [-1.9, 4.05, -1.3], color: '#45e3ff', phase: 0.7, freq: 3.1 },
  ];

  for (const def of strobeDefs) {
    const sMat = new THREE.MeshBasicMaterial({ color: def.color });
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), sMat);
    dot.position.set(def.pos[0], def.pos[1], def.pos[2]);
    const { halo, haloMat: hMat, baseSize } = makeStrobeHalo(THREE, def.color, 0.46, 0.45);
    halo.position.copy(dot.position);
    group.add(dot, halo);
    strobes.push({ hMat, halo, baseSize, phase: def.phase, freq: def.freq });
  }

  function update(elapsed, sunrise = 0) {
    const t = elapsed || 0;
    const s = clamp01(sunrise || 0);

    radarPivot.rotation.y = t * 0.42;

    for (let i = 0; i < solarPivots.length; i++) {
      solarPivots[i].rotation.z = 0.28 + s * 0.42 + Math.sin(t * 0.14 + i) * 0.04;
    }

    cupolaGlowMat.emissiveIntensity = lerp(1.55, 0.95, s);

    // Sequential chasing docking guidance light strip
    for (let i = 0; i < guidePairs.length; i++) {
      const gp = guidePairs[i];
      const wave = Math.sin(t * 4.2 - gp.idx * 1.15) * 0.5 + 0.5;
      const gain = 0.35 + wave * 0.95;
      gp.mat.color.copy(gp.baseCol).multiplyScalar(gain);
    }

    for (let i = 0; i < strobes.length; i++) {
      const st = strobes[i];
      const blink = Math.pow(Math.max(Math.sin(t * st.freq + st.phase), 0.0), 4.0);
      st.hMat.opacity = 0.1 + blink * 0.58;
      st.halo.scale.setScalar(st.baseSize * (0.65 + blink * 0.55));
    }
  }

  update(0, 0);

  return { group, update };
}

// ---------------------------------------------------------------------------
// Detailed Relay Satellites: buildRelayCorridor
// ---------------------------------------------------------------------------

export function buildRelayCorridor(THREE) {
  const group = new THREE.Group();
  group.name = 'RelayCorridor';

  const kaptonTex = getKaptonFoilTextures(THREE);
  const solarTex = getSolarCellTextures(THREE);

  const goldMat = new THREE.MeshStandardMaterial({
    color: kaptonTex ? '#ffffff' : '#e0ab44',
    map: kaptonTex?.map ?? null,
    bumpMap: kaptonTex?.bumpMap ?? null,
    bumpScale: 0.035,
    roughnessMap: kaptonTex?.roughnessMap ?? null,
    roughness: kaptonTex ? 0.92 : 0.38,
    metalness: 0.68,
    flatShading: true,
    emissive: '#382208',
    emissiveIntensity: 0.22,
  });

  const slateMat = new THREE.MeshStandardMaterial({
    color: '#3d4c62',
    metalness: 0.45,
    roughness: 0.44,
    flatShading: true,
    emissive: '#0c1420',
    emissiveIntensity: 0.16,
  });

  const dishMat = new THREE.MeshStandardMaterial({
    color: '#dce2e8',
    metalness: 0.24,
    roughness: 0.44,
    side: THREE.DoubleSide,
    flatShading: true,
  });

  const solarMat = new THREE.MeshStandardMaterial({
    color: solarTex ? '#ffffff' : '#193768',
    map: solarTex?.map ?? null,
    bumpMap: solarTex?.bumpMap ?? null,
    bumpScale: 0.012,
    roughnessMap: solarTex?.roughnessMap ?? null,
    roughness: solarTex ? 0.9 : 0.28,
    metalness: 0.56,
    emissive: '#0b2042',
    emissiveIntensity: 0.38,
  });

  const barMat = new THREE.MeshStandardMaterial({
    color: '#c2a464',
    metalness: 0.56,
    roughness: 0.34,
  });

  const rng = mulberry32(4219);
  const buoys = [];

  // 10 flanking relay telemetry satellites across z in [-5, -58], strictly lateral |x| >= 15.8 center
  const zPositions = [-7, -14, -20, -27, -34, -40, -47, -53, -57, -11];
  for (let i = 0; i < zPositions.length; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = zPositions[i];
    const xAbs = 15.8 + rng() * 8.2;
    const x = side * xAbs;
    const y = (rng() - 0.5) * 10.5;

    const sat = new THREE.Group();
    sat.position.set(x, y, z);

    // Octagonal satellite chassis + structural collars
    const chassis = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.58, 1.18, 8, 1),
      i % 3 === 0 ? slateMat : goldMat
    );
    sat.add(chassis);

    for (const cy of [-0.52, 0.52]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 8, 1), slateMat);
      collar.position.y = cy;
      sat.add(collar);
    }

    // Mini parabolic telemetry dish angled toward the flight lane
    const miniDish = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.24, 0.06),
          new THREE.Vector2(0.46, 0.22),
        ],
        12
      ),
      dishMat
    );
    miniDish.position.set(-side * 0.56, 0.12, 0.22);
    miniDish.rotation.z = side * Math.PI * 0.45;
    sat.add(miniDish);

    // Dipole antenna mast
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.036, 1.75, 5), slateMat);
    antenna.position.y = 1.28;
    sat.add(antenna);

    const dipole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 4), barMat);
    dipole.rotation.z = Math.PI / 2;
    dipole.position.y = 1.68;
    sat.add(dipole);

    // Twin photovoltaic solar wings
    for (const ws of [-1, 1]) {
      const wing = makeSolarSegment(THREE, 1.26, 0.64, slateMat, solarMat, barMat);
      wing.position.x = ws * 1.18;
      wing.rotation.x = side * 0.36;
      sat.add(wing);
    }

    const isAmber = i % 2 === 0;
    const strobeColor = isAmber ? '#ffbc6b' : '#45e3ff';
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.076, 10, 8),
      new THREE.MeshBasicMaterial({ color: strobeColor })
    );
    dot.position.y = 2.18;
    sat.add(dot);

    const { halo, haloMat, baseSize } = makeStrobeHalo(THREE, strobeColor, 0.58, 0.48);
    halo.position.copy(dot.position);
    sat.add(halo);

    const baseRot = new THREE.Euler(
      (rng() - 0.5) * 0.32,
      (rng() - 0.5) * 0.55 + (side < 0 ? 0.32 : -0.32),
      (rng() - 0.5) * 0.24
    );
    sat.rotation.copy(baseRot);
    group.add(sat);

    buoys.push({
      mesh: sat,
      baseY: y,
      baseRot,
      haloMat,
      halo,
      baseSize,
      phase: rng() * Math.PI * 2,
      freq: 1.6 + rng() * 1.4,
      driftAmp: 0.16 + rng() * 0.2,
    });
  }

  function update(elapsed, sunrise = 0) {
    const t = elapsed || 0;
    const s = clamp01(sunrise || 0);

    for (let i = 0; i < buoys.length; i++) {
      const b = buoys[i];
      b.mesh.position.y = b.baseY + Math.sin(t * 0.55 + b.phase) * b.driftAmp;
      b.mesh.rotation.x = b.baseRot.x + Math.sin(t * 0.28 + b.phase) * 0.08;
      b.mesh.rotation.y = b.baseRot.y + Math.cos(t * 0.22 + b.phase) * 0.11;
      b.mesh.rotation.z = b.baseRot.z + Math.sin(t * 0.19 + b.phase) * 0.07;

      const blink = Math.pow(Math.max(Math.sin(t * b.freq + b.phase), 0.0), 3.6);
      b.haloMat.opacity = (0.12 + blink * 0.62) * lerp(1.0, 0.78, s);
      b.halo.scale.setScalar(b.baseSize * (0.68 + blink * 0.55));
    }
  }

  update(0, 0);

  return { group, update };
}

// ---------------------------------------------------------------------------
// 3-Variant Sculpted Cratered Vertex-Colored Asteroids
// ---------------------------------------------------------------------------

function makeAsteroidVariantGeometry(THREE, variantIndex) {
  const detail = variantIndex === 0 ? 2 : 1;
  const base = new THREE.IcosahedronGeometry(1.0, detail);
  const nonIndexed = base.index ? base.toNonIndexed() : base;
  if (nonIndexed !== base) base.dispose();

  const rng = mulberry32(1010 + variantIndex * 777);
  const craters = [];
  const craterCount = variantIndex === 0 ? 5 : 3;
  for (let c = 0; c < craterCount; c++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    craters.push({
      dir: new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta)
      ),
      rad: 0.34 + rng() * 0.24,
      depth: 0.14 + rng() * 0.12,
    });
  }

  const pos = nonIndexed.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const vDir = new THREE.Vector3();

  // Variant aspect ratios & base rock palettes
  const aspect =
    variantIndex === 0
      ? [1.08, 0.88, 1.0]
      : variantIndex === 1
      ? [1.42, 0.68, 0.84]
      : [0.96, 1.06, 1.12];

  const baseTone =
    variantIndex === 0
      ? [0.46, 0.51, 0.58] // Cratered basalt
      : variantIndex === 1
      ? [0.56, 0.50, 0.45] // Iron-nickel shard
      : [0.52, 0.60, 0.68]; // Ice-veined boulder

  const ridgeTone =
    variantIndex === 0
      ? [0.76, 0.80, 0.86]
      : variantIndex === 1
      ? [0.84, 0.72, 0.60]
      : [0.86, 0.94, 1.0];

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    vDir.set(vx, vy, vz).normalize();

    // Shared-position deterministic displacement keeps faces watertight
    const k1 = Math.sin(vDir.x * 4.2 + vDir.y * 3.1 - vDir.z * 2.9 + variantIndex * 1.4);
    const k2 = Math.cos(vDir.z * 5.6 + vDir.x * 2.3 + vDir.y * 4.7 - variantIndex * 0.8);
    const k3 = Math.sin(vDir.y * 8.1 - vDir.z * 4.1 + vDir.x * 2.2);
    let disp = 0.84 + 0.19 * (k1 * 0.48 + k2 * 0.34 + k3 * 0.18);

    // Crater bowl indentation + subtle raised rim lip
    let craterAO = 0.0;
    let rimBoost = 0.0;
    for (let c = 0; c < craters.length; c++) {
      const cr = craters[c];
      const angDist = vDir.distanceTo(cr.dir);
      if (angDist < cr.rad * 1.25) {
        const u = angDist / cr.rad;
        if (u < 1.0) {
          const bowl = (1.0 - u * u);
          disp -= bowl * cr.depth;
          craterAO = Math.max(craterAO, bowl * 0.62);
        } else {
          const lip = 1.0 - smoothstep(1.0, 1.25, u);
          disp += lip * cr.depth * 0.28;
          rimBoost = Math.max(rimBoost, lip * 0.35);
        }
      }
    }

    pos.setXYZ(i, vDir.x * disp * aspect[0], vDir.y * disp * aspect[1], vDir.z * disp * aspect[2]);

    // Bake subtle crevice darkening & ridge/frost highlights into vertex colors
    const ridgeMix = clamp01(smoothstep(0.92, 1.06, disp) * 0.72 + rimBoost);
    const ao = clamp01(1.0 - craterAO * 0.72 - smoothstep(0.84, 0.68, disp) * 0.32);

    colors[i * 3] = lerp(baseTone[0], ridgeTone[0], ridgeMix) * ao;
    colors[i * 3 + 1] = lerp(baseTone[1], ridgeTone[1], ridgeMix) * ao;
    colors[i * 3 + 2] = lerp(baseTone[2], ridgeTone[2], ridgeMix) * ao;
  }

  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

export function buildInstancedAsteroids(THREE, { mobile = false } = {}) {
  const group = new THREE.Group();
  group.name = 'AsteroidBelt';

  const totalCount = mobile ? 72 : 150;
  const perVariant = Math.floor(totalCount / 3);
  const rng = mulberry32(90210);

  // Sample exact flight & camera splines so asteroids NEVER violate clear safe corridor radius >= 12
  const probeCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(1.6, -0.3, 47.0),
      new THREE.Vector3(-3.5, 1.4, -22.0),
      new THREE.Vector3(5.0, -1.8, -112.0),
      new THREE.Vector3(-8.0, 4.5, -206.0),
    ],
    false,
    'centripetal'
  );
  const camCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.0, 2.2, 59.5),
      new THREE.Vector3(-1.2, 3.0, -9.5),
      new THREE.Vector3(7.2, -0.2, -98.5),
      new THREE.Vector3(-11.5, 5.5, -192.0),
    ],
    false,
    'centripetal'
  );

  const probeSamples = probeCurve.getPoints(80);
  const camSamples = camCurve.getPoints(80);

  function minDistToSamples(p, samples) {
    let minSq = Infinity;
    for (let i = 0; i < samples.length; i++) {
      const d2 = p.distanceToSquared(samples[i]);
      if (d2 < minSq) minSq = d2;
    }
    return Math.sqrt(minSq);
  }

  const meshes = [];
  const buckets = [];
  const dummy = new THREE.Object3D();
  const candidate = new THREE.Vector3();

  const variantTints = [
    new THREE.Color('#d2dae4'),
    new THREE.Color('#e2d2c4'),
    new THREE.Color('#c8dce8'),
  ];

  for (let v = 0; v < 3; v++) {
    const count = v === 2 ? totalCount - perVariant * 2 : perVariant;
    const geo = makeAsteroidVariantGeometry(THREE, v);
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: v === 1 ? 0.56 : 0.82,
      metalness: v === 1 ? 0.36 : 0.1,
      flatShading: true,
      emissive: '#0c1320',
      emissiveIntensity: 0.2,
    });

    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    mesh.name = `InstancedAsteroids_v${v}`;
    const items = [];

    for (let i = 0; i < count; i++) {
      let placed = false;
      let scaleBase = 0.65 + Math.pow(rng(), 2.15) * 3.35;
      if (i % 16 === 0) scaleBase = 2.8 + rng() * 2.5;
      const maxRadius = scaleBase * 1.48;

      for (let attempt = 0; attempt < 48; attempt++) {
        const z = lerp(-68, -165, rng());
        const spreadX = lerp(34, 72, rng());
        const x = (rng() < 0.5 ? -1 : 1) * (10 + rng() * spreadX);
        const y = (rng() - 0.5) * 62;
        candidate.set(x, y, z);

        const dProbe = minDistToSamples(candidate, probeSamples);
        const dCam = minDistToSamples(candidate, camSamples);
        if (dProbe >= 12.0 + maxRadius && dCam >= 12.0 + maxRadius) {
          placed = true;
          break;
        }
      }

      if (!placed) {
        const side = i % 2 === 0 ? -1 : 1;
        candidate.set(side * (28 + rng() * 30), (rng() - 0.5) * 36, lerp(-72, -162, rng()));
      }

      const sx = scaleBase * (0.86 + rng() * 0.36);
      const sy = scaleBase * (0.80 + rng() * 0.36);
      const sz = scaleBase * (0.86 + rng() * 0.36);
      const rx = rng() * Math.PI * 2;
      const ry = rng() * Math.PI * 2;
      const rz = rng() * Math.PI * 2;
      const vx = (rng() - 0.5) * 0.32;
      const vy = (rng() - 0.5) * 0.36;
      const vz = (rng() - 0.5) * 0.26;

      items.push({
        x: candidate.x,
        y: candidate.y,
        z: candidate.z,
        sx,
        sy,
        sz,
        rx,
        ry,
        rz,
        vx,
        vy,
        vz,
        phase: rng() * Math.PI * 2,
        bob: 0.12 + rng() * 0.32,
      });

      dummy.position.copy(candidate);
      dummy.rotation.set(rx, ry, rz);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      const tint = variantTints[v].clone().multiplyScalar(0.84 + rng() * 0.32);
      mesh.setColorAt(i, tint);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    meshes.push(mesh);
    buckets.push(items);
  }

  function update(dt, elapsed) {
    const step = dt || 0;
    const t = elapsed || 0;

    for (let v = 0; v < meshes.length; v++) {
      const mesh = meshes[v];
      const items = buckets[v];
      for (let i = 0; i < items.length; i++) {
        const a = items[i];
        a.rx += a.vx * step;
        a.ry += a.vy * step;
        a.rz += a.vz * step;

        dummy.position.set(a.x, a.y + Math.sin(t * 0.26 + a.phase) * a.bob, a.z);
        dummy.rotation.set(a.rx, a.ry, a.rz);
        dummy.scale.set(a.sx, a.sy, a.sz);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  return { group, update };
}

// ---------------------------------------------------------------------------
// Ringed Planet Assembly
// ---------------------------------------------------------------------------

export function buildRingedPlanet(THREE, sharedUniforms, planetMaterials) {
  const planetRadius = 195;
  const innerRingRadius = 248;
  const outerRingRadius = 395;
  const planetCenter = new THREE.Vector3(92, -62, -490);

  const group = new THREE.Group();
  group.name = 'RingedPlanet';
  group.position.copy(planetCenter);

  if (planetMaterials.ringMat?.uniforms) {
    planetMaterials.ringMat.uniforms.uPlanetCenter.value.copy(planetCenter);
    planetMaterials.ringMat.uniforms.uPlanetRadius.value = planetRadius;
    planetMaterials.ringMat.uniforms.uInnerRadius.value = innerRingRadius;
    planetMaterials.ringMat.uniforms.uOuterRadius.value = outerRingRadius;
  }

  const planetGeo = new THREE.SphereGeometry(planetRadius, 64, 48);
  const planetMesh = new THREE.Mesh(planetGeo, planetMaterials.surfaceMat);
  planetMesh.name = 'PlanetBody';
  planetMesh.renderOrder = 0;
  group.add(planetMesh);

  const atmoGeo = new THREE.SphereGeometry(planetRadius * 1.065, 56, 40);
  const atmoMesh = new THREE.Mesh(atmoGeo, planetMaterials.atmosphereMat);
  atmoMesh.name = 'PlanetAtmosphere';
  atmoMesh.renderOrder = 2;
  group.add(atmoMesh);

  const ringGeo = new THREE.RingGeometry(innerRingRadius, outerRingRadius, 128, 1);
  const posAttr = ringGeo.attributes.position;
  const uvAttr = ringGeo.attributes.uv;
  const span = outerRingRadius - innerRingRadius;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const dist = Math.sqrt(px * px + py * py);
    const u = clamp01((dist - innerRingRadius) / span);
    const v = Math.atan2(py, px) / (Math.PI * 2) + 0.5;
    uvAttr.setXY(i, u, v);
  }
  uvAttr.needsUpdate = true;

  const ringPivot = new THREE.Group();
  ringPivot.rotation.z = 0.28;

  const ringMesh = new THREE.Mesh(ringGeo, planetMaterials.ringMat);
  ringMesh.rotation.x = -1.26;
  ringMesh.name = 'PlanetRings';
  ringMesh.renderOrder = 1;

  ringPivot.add(ringMesh);
  group.add(ringPivot);

  function update(dt, elapsed, sunrise = 0) {
    const step = dt || 0;
    planetMesh.rotation.y += step * 0.014;
    ringMesh.rotation.z += step * 0.004;
    void elapsed;
    void sunrise;
    void sharedUniforms;
  }

  return { group, planetCenter, planetRadius, update };
}

// ---------------------------------------------------------------------------
// Starfield + Near/Mid 3D Orbital Dust Parallax Layer
// ---------------------------------------------------------------------------

const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vColor = aColor;
    vTwinkle = 0.78 + 0.22 * sin(uTime * (0.9 + aPhase * 0.5) + aPhase * 17.3);

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float size = aSize * uPixelRatio * (0.9 + 0.15 * vTwinkle);
    gl_PointSize = clamp(size, 1.0, 6.0);
  }
`;

const STAR_FRAGMENT_SHADER = /* glsl */ `
  uniform float uSunriseDim;
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    if (d > 0.5) discard;

    float core = exp(-d * d * 24.0);
    float halo = pow(max(1.0 - d * 2.0, 1e-5), 2.5) * 0.45;
    float alpha = (core + halo) * vTwinkle * uSunriseDim;

    gl_FragColor = vec4(vColor * (0.95 + core * 0.65), alpha);
  }
`;

const DUST_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    p.x += sin(uTime * 0.18 + aPhase * 6.283) * 0.65;
    p.y += cos(uTime * 0.14 + aPhase * 4.712) * 0.45;

    vColor = aColor;
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float dist = max(-mvPos.z, 1.0);
    // Fade dust softly near camera lens & distant horizon so it never pops
    float nearFade = smoothstep(3.5, 16.0, dist);
    float farFade = 1.0 - smoothstep(140.0, 260.0, dist);
    vAlpha = nearFade * farFade * (0.65 + 0.35 * sin(uTime * 0.8 + aPhase * 13.1));

    gl_PointSize = clamp(aSize * uPixelRatio * (48.0 / dist), 1.0, 5.5);
  }
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
  uniform float uDustOpacity;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    if (d > 0.5) discard;

    float soft = pow(max(1.0 - d * 2.0, 1e-5), 2.2);
    gl_FragColor = vec4(vColor, soft * vAlpha * uDustOpacity);
  }
`;

export function buildStarfield(THREE, { mobile = false } = {}) {
  const group = new THREE.Group();
  group.name = 'Starfield';

  const count = mobile ? 900 : 1800;
  const rng = mulberry32(1337);

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  const swatches = [
    new THREE.Color('#f4f8ff'),
    new THREE.Color('#d8eaff'),
    new THREE.Color('#fff0cf'),
    new THREE.Color('#b6e4ff'),
    new THREE.Color('#ffdcb0'),
  ];

  for (let i = 0; i < count; i++) {
    const u = rng();
    const v = rng();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const radius = lerp(420, 1280, Math.pow(rng(), 0.72));

    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi);
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

    const baseCol = swatches[Math.floor(rng() * swatches.length)];
    const brightness = 0.62 + rng() * 0.38;
    colors[i * 3] = baseCol.r * brightness;
    colors[i * 3 + 1] = baseCol.g * brightness;
    colors[i * 3 + 2] = baseCol.b * brightness;

    const isBright = rng() > 0.92;
    sizes[i] = isBright ? 2.6 + rng() * 1.9 : 1.0 + rng() * 1.6;
    phases[i] = rng() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 2) : 1;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uSunriseDim: { value: 1.0 },
    },
    vertexShader: STAR_VERTEX_SHADER,
    fragmentShader: STAR_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  group.add(points);

  // Subtle near/mid-range 3D orbital dust / ice-motes for parallax flight depth
  const dustCount = mobile ? 160 : 340;
  const dRng = mulberry32(6049);
  const dPos = new Float32Array(dustCount * 3);
  const dCol = new Float32Array(dustCount * 3);
  const dSize = new Float32Array(dustCount);
  const dPhase = new Float32Array(dustCount);
  const dustSwatches = [
    new THREE.Color('#9be8ff'),
    new THREE.Color('#cbe2f2'),
    new THREE.Color('#ffdca8'),
  ];

  for (let i = 0; i < dustCount; i++) {
    dPos[i * 3] = (dRng() - 0.5) * 76;
    dPos[i * 3 + 1] = (dRng() - 0.5) * 42;
    dPos[i * 3 + 2] = lerp(-240, 65, dRng());

    const dc = dustSwatches[Math.floor(dRng() * dustSwatches.length)];
    dCol[i * 3] = dc.r;
    dCol[i * 3 + 1] = dc.g;
    dCol[i * 3 + 2] = dc.b;

    dSize[i] = 1.1 + dRng() * 1.9;
    dPhase[i] = dRng();
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dustGeo.setAttribute('aColor', new THREE.BufferAttribute(dCol, 3));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dSize, 1));
  dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dPhase, 1));

  const dustMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uDustOpacity: { value: 0.34 },
    },
    vertexShader: DUST_VERTEX_SHADER,
    fragmentShader: DUST_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });

  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.name = 'OrbitalDustParallax';
  dustPoints.frustumCulled = false;
  group.add(dustPoints);

  function update(elapsed, sunrise = 0) {
    const t = elapsed || 0;
    const s = clamp01(sunrise || 0);
    mat.uniforms.uTime.value = t;
    mat.uniforms.uSunriseDim.value = lerp(1.0, 0.56, s);
    dustMat.uniforms.uTime.value = t;
    dustMat.uniforms.uDustOpacity.value = lerp(0.32, 0.42, s);
  }

  return { group, update };
}
