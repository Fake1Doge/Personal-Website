/**
 * Procedural low-poly cassette-futurism / retro-NASA 3D assets
 * for "Orbital Drift → Planetary Sunrise" (Three.js r170+).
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

const glowTexCache = new WeakMap();

function getSoftGlowTexture(THREE) {
  if (glowTexCache.has(THREE)) return glowTexCache.get(THREE);
  if (typeof document === 'undefined') return null;

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.62)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  glowTexCache.set(THREE, tex);
  return tex;
}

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

function makeSolarWing(THREE, width, height, frameMat, cellMat, barMat) {
  const wing = new THREE.Group();

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.14, 0.055, height + 0.12),
    frameMat
  );
  wing.add(frame);

  const cellGeo = new THREE.BoxGeometry(width * 0.94, 0.068, height * 0.9);
  const cells = new THREE.Mesh(cellGeo, cellMat);
  wing.add(cells);

  // Crisp gold/silver busbar grid lines across top & bottom
  const ribCount = 3;
  for (let i = 1; i <= ribCount; i++) {
    const t = i / (ribCount + 1) - 0.5;
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.078, height * 0.94),
      barMat
    );
    rib.position.x = t * width;
    wing.add(rib);
  }

  const spine = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.24, 0.082, 0.04),
    frameMat
  );
  wing.add(spine);

  return wing;
}

export function buildOrbitalProbe(THREE) {
  const group = new THREE.Group();
  group.name = 'OrbitalProbe';

  // Materials (retro-NASA palette: balanced metalness so shadows retain facet detail without an envMap)
  const goldFoilMat = new THREE.MeshStandardMaterial({
    color: '#e5b046',
    metalness: 0.48,
    roughness: 0.38,
    flatShading: true,
    emissive: '#472a08',
    emissiveIntensity: 0.28,
  });

  const slateMat = new THREE.MeshStandardMaterial({
    color: '#3d4c62',
    metalness: 0.38,
    roughness: 0.46,
    flatShading: true,
    emissive: '#0c1420',
    emissiveIntensity: 0.16,
  });

  const hullWhiteMat = new THREE.MeshStandardMaterial({
    color: '#dde3ea',
    metalness: 0.1,
    roughness: 0.56,
    flatShading: true,
    emissive: '#0f1622',
    emissiveIntensity: 0.12,
  });

  const orangeStripeMat = new THREE.MeshStandardMaterial({
    color: '#df8139',
    metalness: 0.16,
    roughness: 0.5,
    flatShading: true,
    emissive: '#221004',
    emissiveIntensity: 0.14,
  });

  const solarCellMat = new THREE.MeshStandardMaterial({
    color: '#193768',
    metalness: 0.46,
    roughness: 0.28,
    emissive: '#0c244a',
    emissiveIntensity: 0.42,
  });

  const busbarMat = new THREE.MeshStandardMaterial({
    color: '#d2b068',
    metalness: 0.5,
    roughness: 0.34,
  });

  const opticMat = new THREE.MeshStandardMaterial({
    color: '#162c46',
    metalness: 0.6,
    roughness: 0.16,
    emissive: '#1e5e80',
    emissiveIntensity: 0.45,
  });

  const beaconMat = new THREE.MeshBasicMaterial({
    color: '#45e3ff',
  });

  const amberNavMat = new THREE.MeshBasicMaterial({
    color: '#ffbe6b',
  });

  // Main faceted Kapton octagonal bus (aligned along Z; nose faces -Z)
  const busGeo = new THREE.CylinderGeometry(0.76, 0.82, 1.48, 8, 1);
  busGeo.rotateX(Math.PI / 2);
  const bus = new THREE.Mesh(busGeo, goldFoilMat);
  bus.position.z = 0.08;
  group.add(bus);

  // Structural dark slate collar rings (fore & aft)
  const collarGeo = new THREE.CylinderGeometry(0.84, 0.84, 0.2, 8, 1);
  collarGeo.rotateX(Math.PI / 2);
  const foreCollar = new THREE.Mesh(collarGeo, slateMat);
  foreCollar.position.z = -0.62;
  const aftCollar = new THREE.Mesh(collarGeo, slateMat);
  aftCollar.position.z = 0.78;
  group.add(foreCollar, aftCollar);

  // Accent retro-NASA mission stripe around forward module
  const fairingGeo = new THREE.CylinderGeometry(0.56, 0.76, 0.56, 8, 1);
  fairingGeo.rotateX(Math.PI / 2);
  const fairing = new THREE.Mesh(fairingGeo, hullWhiteMat);
  fairing.position.z = -0.98;
  group.add(fairing);

  const stripeGeo = new THREE.CylinderGeometry(0.64, 0.69, 0.12, 8, 1);
  stripeGeo.rotateX(Math.PI / 2);
  const stripe = new THREE.Mesh(stripeGeo, orangeStripeMat);
  stripe.position.z = -0.95;
  group.add(stripe);

  // Nose instrument dome & optical star-tracker ring pointing -Z
  const noseCapGeo = new THREE.CylinderGeometry(0.28, 0.48, 0.28, 8, 1);
  noseCapGeo.rotateX(Math.PI / 2);
  const noseCap = new THREE.Mesh(noseCapGeo, slateMat);
  noseCap.position.z = -1.36;
  group.add(noseCap);

  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), opticMat);
  lens.position.z = -1.48;
  group.add(lens);

  // Nose sensor probe needle (off-center retro telemetry mast)
  const noseBoom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.032, 0.75, 6),
    slateMat
  );
  noseBoom.rotation.x = Math.PI / 2;
  noseBoom.position.set(-0.34, -0.26, -1.38);
  group.add(noseBoom);

  const noseTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), amberNavMat);
  noseTip.position.set(-0.34, -0.26, -1.78);
  group.add(noseTip);

  // Dorsal parabolic high-gain dish antenna (angled slightly forward-up)
  const dishPivot = new THREE.Group();
  dishPivot.position.set(0.0, 0.88, -0.05);
  dishPivot.rotation.set(-0.35, 0.12, 0.0);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.34, 6), slateMat);
  mast.position.y = -0.14;
  dishPivot.add(mast);

  const dishPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.2, 0.03),
    new THREE.Vector2(0.42, 0.11),
    new THREE.Vector2(0.6, 0.25),
    new THREE.Vector2(0.68, 0.32),
  ];
  const dishGeo = new THREE.LatheGeometry(dishPoints, 16);
  const dish = new THREE.Mesh(
    dishGeo,
    new THREE.MeshStandardMaterial({
      color: '#dce2e8',
      metalness: 0.22,
      roughness: 0.45,
      side: THREE.DoubleSide,
      flatShading: true,
    })
  );
  dishPivot.add(dish);

  // Feed horn tripod (exact vector-aligned struts from dish rim to feed horn)
  const upVec = new THREE.Vector3(0, 1, 0);
  const hornTarget = new THREE.Vector3(0, 0.54, 0);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const basePt = new THREE.Vector3(Math.cos(a) * 0.52, 0.18, Math.sin(a) * 0.52);
    const delta = new THREE.Vector3().subVectors(hornTarget, basePt);
    const strut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, delta.length(), 5),
      slateMat
    );
    strut.position.addVectors(basePt, hornTarget).multiplyScalar(0.5);
    strut.quaternion.setFromUnitVectors(upVec, delta.normalize());
    dishPivot.add(strut);
  }
  const feedHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.14, 6), goldFoilMat);
  feedHorn.position.y = 0.54;
  dishPivot.add(feedHorn);

  // Pulsing teal telemetry beacon on dish mast edge
  const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), beaconMat);
  beaconMesh.position.set(0.0, 0.65, 0.0);
  dishPivot.add(beaconMesh);

  const { halo: beaconHalo, haloMat: beaconHaloMat, baseSize: beaconBaseSize } = makeStrobeHalo(
    THREE,
    '#45e3ff',
    0.42,
    0.55
  );
  beaconHalo.position.copy(beaconMesh.position);
  dishPivot.add(beaconHalo);

  group.add(dishPivot);

  // Twin hinged solar wing assemblies (slowly track light)
  const wingPivots = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.86, 0.0, 0.12);

    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.32, 6), slateMat);
    hinge.rotation.z = Math.PI / 2;
    pivot.add(hinge);

    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.055, 0.1), slateMat);
    boom.position.x = side * 0.24;
    pivot.add(boom);

    const wingInner = makeSolarWing(THREE, 1.35, 0.96, slateMat, solarCellMat, busbarMat);
    wingInner.position.x = side * 1.16;
    pivot.add(wingInner);

    const wingOuter = makeSolarWing(THREE, 1.18, 0.88, slateMat, solarCellMat, busbarMat);
    wingOuter.position.x = side * 2.52;
    pivot.add(wingOuter);

    const tipLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 8, 6),
      side < 0 ? amberNavMat : beaconMat
    );
    tipLight.position.set(side * 3.16, 0.0, 0.0);
    pivot.add(tipLight);

    // Subtle hinge connector bar
    const joint = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.38), slateMat);
    joint.position.x = side * 1.88;
    pivot.add(joint);

    pivot.rotation.x = 0.24;
    wingPivots.push(pivot);
    group.add(pivot);
  }

  // Aft bulkhead & central core thruster block
  const aftCapGeo = new THREE.CylinderGeometry(0.68, 0.78, 0.24, 8, 1);
  aftCapGeo.rotateX(Math.PI / 2);
  const aftCap = new THREE.Mesh(aftCapGeo, slateMat);
  aftCap.position.z = 0.96;
  group.add(aftCap);

  // Subtle central docking port ring on belly
  const bellyDock = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 6, 12), hullWhiteMat);
  bellyDock.rotation.x = Math.PI / 2;
  bellyDock.position.set(0, -0.78, 0.12);
  group.add(bellyDock);

  // 4 rear RCS thruster nozzles with velocity-driven glowing micro-jet plumes (+Z exhaust)
  const thrusters = [];
  const nozzleOffsets = [
    [-0.44, 0.44],
    [0.44, 0.44],
    [-0.44, -0.44],
    [0.44, -0.44],
  ];

  const nozzleBellGeo = new THREE.CylinderGeometry(0.075, 0.155, 0.26, 8, 1, true);
  nozzleBellGeo.rotateX(Math.PI / 2);

  // Cone points toward +Z aft exhaust direction
  const innerPlumeGeo = new THREE.ConeGeometry(0.095, 1.0, 8, 1, true);
  innerPlumeGeo.rotateX(Math.PI / 2);
  innerPlumeGeo.translate(0, 0, 0.5);

  const outerPlumeGeo = new THREE.ConeGeometry(0.175, 1.0, 10, 1, true);
  outerPlumeGeo.rotateX(Math.PI / 2);
  outerPlumeGeo.translate(0, 0, 0.5);

  const cyanOuterColor = new THREE.Color('#45e3ff');
  const amberOuterColor = new THREE.Color('#ffbc6b');

  for (let i = 0; i < nozzleOffsets.length; i++) {
    const [nx, ny] = nozzleOffsets[i];
    const nozzleGroup = new THREE.Group();
    nozzleGroup.position.set(nx, ny, 1.12);
    // Slight cant outward for authentic retro-NASA RCS geometry
    nozzleGroup.rotation.set(-ny * 0.14, nx * 0.14, 0);

    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.16), slateMat);
    mount.position.z = -0.1;
    nozzleGroup.add(mount);

    const bellMat = new THREE.MeshStandardMaterial({
      color: '#66758a',
      metalness: 0.5,
      roughness: 0.38,
      side: THREE.DoubleSide,
      flatShading: true,
      emissive: '#101824',
      emissiveIntensity: 0.15,
    });
    const bell = new THREE.Mesh(nozzleBellGeo, bellMat);
    nozzleGroup.add(bell);

    const innerMat = new THREE.MeshBasicMaterial({
      color: '#e8fbff',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const outerMat = new THREE.MeshBasicMaterial({
      color: '#45e3ff',
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const innerPlume = new THREE.Mesh(innerPlumeGeo, innerMat);
    innerPlume.position.z = 0.1;
    const outerPlume = new THREE.Mesh(outerPlumeGeo, outerMat);
    outerPlume.position.z = 0.08;

    nozzleGroup.add(outerPlume, innerPlume);
    group.add(nozzleGroup);

    thrusters.push({ innerPlume, outerPlume, innerMat, outerMat, phase: i * 1.57 });
  }

  function update(dt, elapsed, thrustVelocity = 0, sunrise = 0) {
    const t = elapsed || 0;
    const rawThrust = Math.abs(thrustVelocity || 0);
    const thrust = clamp01(rawThrust);
    const s = clamp01(sunrise || 0);

    // Solar wings gently track the rising sun with subtle orbital glint
    const targetPitch = 0.18 + s * 0.48 + Math.sin(t * 0.25) * 0.06;
    for (let i = 0; i < wingPivots.length; i++) {
      wingPivots[i].rotation.x = targetPitch + (i === 0 ? 0.02 : -0.02) * Math.sin(t * 0.18);
    }

    // Gentle high-gain dish micro-sweep
    dishPivot.rotation.y = 0.12 + Math.sin(t * 0.38) * 0.16;

    // Pulsing teal dorsal beacon
    const pulse = 0.55 + 0.45 * Math.sin(t * 3.8);
    beaconHaloMat.opacity = 0.24 + pulse * 0.56;
    beaconHalo.scale.setScalar(beaconBaseSize * (0.78 + pulse * 0.45));

    // Warm up gold foil subtly during planetary sunrise
    goldFoilMat.emissiveIntensity = lerp(0.26, 0.46, s);

    // Velocity-driven RCS plumes + subtle idle breathing flicker
    for (let i = 0; i < thrusters.length; i++) {
      const th = thrusters[i];
      const flicker = 0.92 + 0.08 * Math.sin(t * 28.0 + th.phase);
      const idle = 0.22 + 0.07 * Math.sin(t * 6.5 + th.phase);
      const len = (idle + thrust * 1.55) * flicker;
      const rad = lerp(0.62, 1.32, thrust);

      th.innerPlume.scale.set(rad * 0.85, rad * 0.85, Math.max(0.08, len * 0.78));
      th.outerPlume.scale.set(rad, rad, Math.max(0.12, len * 1.18));

      th.innerMat.opacity = clamp01((0.32 + thrust * 0.62) * flicker);
      th.outerMat.opacity = clamp01((0.18 + thrust * 0.54) * flicker);
      th.outerMat.color.lerpColors(cyanOuterColor, amberOuterColor, clamp01(thrust * 0.58 + s * 0.32));
    }

    // Keep parameter unused warning free
    void dt;
  }

  update(0, 0, 0, 0);

  return { group, update };
}

export function buildDockingStation(THREE) {
  const group = new THREE.Group();
  group.name = 'DockingStation';

  const hullMat = new THREE.MeshStandardMaterial({
    color: '#d8dfe8',
    metalness: 0.1,
    roughness: 0.52,
    flatShading: true,
    emissive: '#0f1622',
    emissiveIntensity: 0.12,
  });

  const darkTrussMat = new THREE.MeshStandardMaterial({
    color: '#3f4f66',
    metalness: 0.36,
    roughness: 0.46,
    flatShading: true,
    emissive: '#0d1522',
    emissiveIntensity: 0.18,
  });

  const radiatorMat = new THREE.MeshStandardMaterial({
    color: '#e0e6ee',
    metalness: 0.18,
    roughness: 0.4,
    flatShading: true,
    side: THREE.DoubleSide,
    emissive: '#111926',
    emissiveIntensity: 0.1,
  });

  const orangeBandMat = new THREE.MeshStandardMaterial({
    color: '#df8139',
    metalness: 0.15,
    roughness: 0.52,
    flatShading: true,
    emissive: '#221004',
    emissiveIntensity: 0.14,
  });

  const solarCellMat = new THREE.MeshStandardMaterial({
    color: '#193562',
    metalness: 0.46,
    roughness: 0.3,
    emissive: '#0b2042',
    emissiveIntensity: 0.4,
  });

  const busbarMat = new THREE.MeshStandardMaterial({
    color: '#c9a966',
    metalness: 0.5,
    roughness: 0.34,
  });

  const cupolaGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffcf86',
    emissive: '#ffaa44',
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.1,
  });

  const amberStrobeMat = new THREE.MeshBasicMaterial({ color: '#ffbc6b' });
  const tealStrobeMat = new THREE.MeshBasicMaterial({ color: '#45e3ff' });

  // Central hexagonal truss backbone along X axis
  const trussCore = new THREE.Mesh(
    new THREE.BoxGeometry(10.6, 0.55, 0.55),
    darkTrussMat
  );
  trussCore.position.set(-1.1, 0.2, -0.4);
  group.add(trussCore);

  // Truss cross-bracing ribs
  for (let x = -5.8; x <= 3.6; x += 1.35) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 1.05), darkTrussMat);
    rib.position.set(x, 0.2, -0.4);
    group.add(rib);
  }

  // Primary pressurized habitat cylinder module
  const habGeo = new THREE.CylinderGeometry(1.18, 1.18, 4.4, 10, 1);
  habGeo.rotateZ(Math.PI / 2);
  const hab = new THREE.Mesh(habGeo, hullMat);
  hab.position.set(-1.8, 0.2, -0.4);
  group.add(hab);

  const habBand = new THREE.Mesh(
    new THREE.CylinderGeometry(1.21, 1.21, 0.36, 10, 1).rotateZ(Math.PI / 2),
    orangeBandMat
  );
  habBand.position.set(-0.3, 0.2, -0.4);
  group.add(habBand);

  // End caps on habitat (big radius 1.18 faces +X into habitat, tapers outward to -X)
  const capGeo = new THREE.CylinderGeometry(0.65, 1.18, 0.55, 10, 1).rotateZ(Math.PI / 2);
  const westCap = new THREE.Mesh(capGeo, darkTrussMat);
  westCap.position.set(-4.26, 0.2, -0.4);
  group.add(westCap);

  // Cross lab module extending forward/back along Z
  const lab = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 0.92, 5.2, 10, 1).rotateX(Math.PI / 2),
    hullMat
  );
  lab.position.set(-1.9, -0.05, -2.0);
  group.add(lab);

  const labBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 0.32, 10, 1).rotateX(Math.PI / 2),
    orangeBandMat
  );
  labBand.position.set(-1.9, -0.05, -3.55);
  group.add(labBand);

  // Warm amber lit cupola observation bay facing camera-side (+Z / +Y)
  const cupolaFrame = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.96, 0.65, 8, 1),
    darkTrussMat
  );
  cupolaFrame.position.set(-1.4, -1.15, -0.2);
  cupolaFrame.rotation.x = Math.PI;
  group.add(cupolaFrame);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.08), cupolaGlowMat);
    win.position.set(
      -1.4 + Math.cos(a) * 0.72,
      -1.08,
      -0.2 + Math.sin(a) * 0.72
    );
    win.lookAt(-1.4 + Math.cos(a) * 3.0, -1.08, -0.2 + Math.sin(a) * 3.0);
    group.add(win);
  }

  // Side pressurized viewport windows along habitat facing +Z
  for (let i = 0; i < 4; i++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.08), cupolaGlowMat);
    win.position.set(-3.1 + i * 0.75, 0.36, 0.76);
    group.add(win);
  }

  // Docking collar arm & illuminated ring extending toward the probe bay (+X, slightly -Y/-Z)
  // Matches station center (-7.5, 1.2, 56) -> bay near (-2.0, 0.2, 51)
  const dockArm = new THREE.Group();
  dockArm.position.set(1.6, -0.25, -1.65);
  dockArm.lookAt(5.5, -1.0, -4.6);

  const tunnel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.78, 3.6, 10, 1).rotateX(Math.PI / 2),
    hullMat
  );
  tunnel.position.z = 1.65;
  dockArm.add(tunnel);

  const collarOuter = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.14, 8, 16),
    darkTrussMat
  );
  collarOuter.position.z = 3.5;
  dockArm.add(collarOuter);

  const collarRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.74, 0.055, 6, 16),
    orangeBandMat
  );
  collarRim.position.z = 3.55;
  dockArm.add(collarRim);

  const darkHatch = new THREE.Mesh(
    new THREE.CircleGeometry(0.66, 12),
    new THREE.MeshBasicMaterial({ color: '#0b1019' })
  );
  darkHatch.position.z = 3.44;
  dockArm.add(darkHatch);

  // 4 alignment guide beacons around docking collar
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const guide = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 8, 6),
      i % 2 === 0 ? amberStrobeMat : tealStrobeMat
    );
    guide.position.set(Math.cos(a) * 0.96, Math.sin(a) * 0.96, 3.64);
    dockArm.add(guide);
  }
  group.add(dockArm);

  // Thermal radiator fins extending below/behind truss
  for (const offset of [-3.4, -0.5]) {
    const radArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, 0.16), darkTrussMat);
    radArm.position.set(offset, 1.15, -1.3);
    group.add(radArm);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.8, 0.055), radiatorMat);
    panel.position.set(offset, 2.6, -1.3);
    panel.rotation.y = 0.22;
    group.add(panel);
  }

  // Paired station solar arrays on outboard truss mast
  const solarPivots = [];
  for (const side of [-1, 1]) {
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 1.3), darkTrussMat);
    mast.position.set(-5.6, 0.2, -0.4 + side * 0.9);
    group.add(mast);

    const pivot = new THREE.Group();
    pivot.position.set(-5.6, 0.2, -0.4 + side * 1.45);
    const wing = makeSolarWing(THREE, 1.65, 4.4, darkTrussMat, solarCellMat, busbarMat);
    wing.position.z = side * 2.25;
    pivot.add(wing);
    pivot.rotation.z = 0.36;
    solarPivots.push(pivot);
    group.add(pivot);
  }

  // Slowly rotating dorsal radar / communications dish
  const radarPivot = new THREE.Group();
  radarPivot.position.set(-1.9, 1.55, -2.6);
  const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.95, 6), darkTrussMat);
  radarMast.position.y = -0.35;
  radarPivot.add(radarMast);

  const radarDish = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.45, 0.12),
        new THREE.Vector2(0.88, 0.36),
      ],
      14
    ),
    new THREE.MeshStandardMaterial({
      color: '#d4dce4',
      metalness: 0.25,
      roughness: 0.45,
      side: THREE.DoubleSide,
      flatShading: true,
    })
  );
  radarDish.rotation.x = Math.PI * 0.35;
  radarDish.position.y = 0.22;
  radarPivot.add(radarDish);
  group.add(radarPivot);

  // Blinking navigation strobes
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

export function buildRelayCorridor(THREE) {
  const group = new THREE.Group();
  group.name = 'RelayCorridor';

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e0ab44',
    metalness: 0.48,
    roughness: 0.38,
    flatShading: true,
    emissive: '#382208',
    emissiveIntensity: 0.22,
  });

  const slateMat = new THREE.MeshStandardMaterial({
    color: '#3d4c62',
    metalness: 0.36,
    roughness: 0.46,
    flatShading: true,
    emissive: '#0c1420',
    emissiveIntensity: 0.16,
  });

  const solarMat = new THREE.MeshStandardMaterial({
    color: '#193768',
    metalness: 0.46,
    roughness: 0.28,
    emissive: '#0b2042',
    emissiveIntensity: 0.38,
  });

  const barMat = new THREE.MeshStandardMaterial({
    color: '#c2a464',
    metalness: 0.5,
    roughness: 0.36,
  });

  const rng = mulberry32(4219);
  const buoys = [];

  // 10 flanking relay beacons across z in [-5, -58], strictly lateral |x| >= 13 (centers >= 15.8)
  const zPositions = [-7, -14, -20, -27, -34, -40, -47, -53, -57, -11];
  for (let i = 0; i < zPositions.length; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = zPositions[i];
    // Guarantee clearance even across solar wing span (~1.7m half-width)
    const xAbs = 15.8 + rng() * 8.2;
    const x = side * xAbs;
    const y = (rng() - 0.5) * 10.5;

    const buoy = new THREE.Group();
    buoy.position.set(x, y, z);

    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.95, 1.1),
      i % 3 === 0 ? slateMat : goldMat
    );
    buoy.add(chassis);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 1.2), slateMat);
    buoy.add(frame);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 1.8, 5), slateMat);
    antenna.position.y = 1.25;
    buoy.add(antenna);

    // Compact twin solar wings
    for (const ws of [-1, 1]) {
      const wing = makeSolarWing(THREE, 1.25, 0.62, slateMat, solarMat, barMat);
      wing.position.x = ws * 1.18;
      wing.rotation.x = side * 0.38;
      buoy.add(wing);
    }

    const isAmber = i % 2 === 0;
    const strobeColor = isAmber ? '#ffbc6b' : '#45e3ff';
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 10, 8),
      new THREE.MeshBasicMaterial({ color: strobeColor })
    );
    dot.position.y = 2.18;
    buoy.add(dot);

    const { halo, haloMat, baseSize } = makeStrobeHalo(THREE, strobeColor, 0.58, 0.48);
    halo.position.copy(dot.position);
    buoy.add(halo);

    const baseRot = new THREE.Euler(
      (rng() - 0.5) * 0.35,
      (rng() - 0.5) * 0.6 + (side < 0 ? 0.3 : -0.3),
      (rng() - 0.5) * 0.28
    );
    buoy.rotation.copy(baseRot);
    group.add(buoy);

    buoys.push({
      mesh: buoy,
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
      b.mesh.rotation.x = b.baseRot.x + Math.sin(t * 0.28 + b.phase) * 0.09;
      b.mesh.rotation.y = b.baseRot.y + Math.cos(t * 0.22 + b.phase) * 0.12;
      b.mesh.rotation.z = b.baseRot.z + Math.sin(t * 0.19 + b.phase) * 0.08;

      const blink = Math.pow(Math.max(Math.sin(t * b.freq + b.phase), 0.0), 3.6);
      b.haloMat.opacity = (0.12 + blink * 0.62) * lerp(1.0, 0.78, s);
      b.halo.scale.setScalar(b.baseSize * (0.68 + blink * 0.55));
    }
  }

  update(0, 0);

  return { group, update };
}

function makeAsteroidGeometry(THREE) {
  const base = new THREE.IcosahedronGeometry(1.0, 1);
  const nonIndexed = base.index ? base.toNonIndexed() : base;
  if (nonIndexed !== base) base.dispose();

  const pos = nonIndexed.attributes.position;
  // Deterministic shared-position hash so non-indexed faces remain watertight
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    const k1 = Math.sin(vx * 4.3 + vy * 3.1 - vz * 2.7);
    const k2 = Math.cos(vz * 5.2 + vx * 2.1 + vy * 4.6);
    const k3 = Math.sin(vy * 7.5 - vz * 3.8 + vx * 1.9);
    const disp = 0.78 + 0.24 * (k1 * 0.5 + k2 * 0.35 + k3 * 0.15);

    // Slight triaxial potato aspect
    pos.setXYZ(i, vx * disp * 1.12, vy * disp * 0.86, vz * disp * 0.98);
  }

  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

export function buildInstancedAsteroids(THREE, { mobile = false } = {}) {
  const group = new THREE.Group();
  group.name = 'AsteroidBelt';

  const count = mobile ? 70 : 140;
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

  const geo = makeAsteroidGeometry(THREE);
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.84,
    metalness: 0.08,
    flatShading: true,
    emissive: '#0c1320',
    emissiveIntensity: 0.22,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.name = 'InstancedAsteroids';

  const palette = [
    new THREE.Color('#6c7a8d'),
    new THREE.Color('#5d6a7c'),
    new THREE.Color('#827466'),
    new THREE.Color('#98a4b5'),
    new THREE.Color('#768294'),
  ];

  const items = [];
  const dummy = new THREE.Object3D();
  const candidate = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    let placed = false;
    let scaleBase = 0.65 + Math.pow(rng(), 2.2) * 3.4;
    if (i % 19 === 0) scaleBase = 2.8 + rng() * 2.6;
    const maxRadius = scaleBase * 1.2;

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

    const sx = scaleBase * (0.82 + rng() * 0.42);
    const sy = scaleBase * (0.76 + rng() * 0.42);
    const sz = scaleBase * (0.82 + rng() * 0.42);
    const rx = rng() * Math.PI * 2;
    const ry = rng() * Math.PI * 2;
    const rz = rng() * Math.PI * 2;
    const vx = (rng() - 0.5) * 0.34;
    const vy = (rng() - 0.5) * 0.38;
    const vz = (rng() - 0.5) * 0.28;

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
      bob: 0.12 + rng() * 0.35,
    });

    dummy.position.copy(candidate);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    const col = palette[Math.floor(rng() * palette.length)];
    mesh.setColorAt(i, col);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  group.add(mesh);

  function update(dt, elapsed) {
    const step = dt || 0;
    const t = elapsed || 0;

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

  return { group, update };
}

export function buildRingedPlanet(THREE, sharedUniforms, planetMaterials) {
  const planetRadius = 195;
  const innerRingRadius = 248;
  const outerRingRadius = 395;
  const planetCenter = new THREE.Vector3(92, -62, -490);

  const group = new THREE.Group();
  group.name = 'RingedPlanet';
  group.position.copy(planetCenter);

  // Sync ring shadow eclipse uniforms with exact world center & dimensions
  if (planetMaterials.ringMat?.uniforms) {
    planetMaterials.ringMat.uniforms.uPlanetCenter.value.copy(planetCenter);
    planetMaterials.ringMat.uniforms.uPlanetRadius.value = planetRadius;
    planetMaterials.ringMat.uniforms.uInnerRadius.value = innerRingRadius;
    planetMaterials.ringMat.uniforms.uOuterRadius.value = outerRingRadius;
  }

  // Smooth horizon sphere with stylized faceted shading inside fragment shader
  const planetGeo = new THREE.SphereGeometry(planetRadius, 64, 48);
  const planetMesh = new THREE.Mesh(planetGeo, planetMaterials.surfaceMat);
  planetMesh.name = 'PlanetBody';
  planetMesh.renderOrder = 0;
  group.add(planetMesh);

  // Outer additive Fresnel atmosphere shell (1.065 * R)
  const atmoGeo = new THREE.SphereGeometry(planetRadius * 1.065, 56, 40);
  const atmoMesh = new THREE.Mesh(atmoGeo, planetMaterials.atmosphereMat);
  atmoMesh.name = 'PlanetAtmosphere';
  atmoMesh.renderOrder = 2;
  group.add(atmoMesh);

  // Tilted concentric ring with proper radial UV remapping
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

  function update(elapsed, sunrise = 0) {
    mat.uniforms.uTime.value = elapsed || 0;
    mat.uniforms.uSunriseDim.value = lerp(1.0, 0.56, clamp01(sunrise || 0));
  }

  return { group, update };
}
