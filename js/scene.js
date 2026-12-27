import {
  createOrbitAtmosphere,
  buildSkyDome,
  buildRisingSun,
  createPlanetMaterials,
} from "./orbit-atmosphere.js";
import {
  clamp01,
  lerp,
  smoothstep,
  buildOrbitalProbe,
  buildDockingStation,
  buildRelayCorridor,
  buildInstancedAsteroids,
  buildRingedPlanet,
  buildStarfield,
} from "./orbit-assets.js";
import { createVisorPass } from "./visor-shader.js";

const WAYPOINT_KNOTS = [0.0, 0.31, 0.64, 0.97];
const YAW_SHIFT_DEG = [-10.5, -14.5, -17.0, 0.0];
const PITCH_SHIFT_DEG = [4.0, 4.0, 3.5, 0.0];

const STATION_POSITION = [-7.5, 1.2, 56.0];
const PLANET_CENTER_COORDS = [92.0, -62.0, -490.0];
const SUN_START_COORDS = [18.0, 86.0, -720.0];
const SUN_END_COORDS = [-36.0, 206.0, -720.0];

const PROBE_WAYPOINTS = [
  [1.6, -0.3, 47.0],
  [-3.5, 1.4, -22.0],
  [5.0, -1.8, -112.0],
  [-8.0, 4.5, -206.0],
];

const CAMERA_WAYPOINTS = [
  [1.4, 3.2, 70.5],
  [-0.9, 3.2, -7.8],
  [7.4, 0.2, -96.8],
  [-11.5, 5.5, -192.0],
];

const DEG2RAD = Math.PI / 180;

/**
 * Maps timeline progress onto the 4-point CatmullRomCurve3 parameter space [0, 1]
 * so the curve hits each waypoint coordinate exactly at 0.00, 0.31, 0.64, 0.97.
 */
function progressToSplineU(progress) {
  const p = clamp01(progress);
  if (p <= WAYPOINT_KNOTS[0]) return 0;
  const lastIdx = WAYPOINT_KNOTS.length - 1;
  if (p >= WAYPOINT_KNOTS[lastIdx]) return 1;

  for (let i = 0; i < lastIdx; i++) {
    const k0 = WAYPOINT_KNOTS[i];
    const k1 = WAYPOINT_KNOTS[i + 1];
    if (p >= k0 && p <= k1) {
      const local = (p - k0) / (k1 - k0);
      return (i + local) / lastIdx;
    }
  }
  return 1;
}

function computeResponsiveFov(aspect) {
  if (aspect >= 1.2) return 50;
  const t = smoothstep(1.2, 0.45, aspect);
  return lerp(50, 76, t);
}

function smootherstep(edge0, edge1, x) {
  const denom = edge1 - edge0;
  if (Math.abs(denom) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / denom);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * C1-continuous 1D Catmull-Rom spline evaluator across WAYPOINT_KNOTS
 * (Hermite form with finite-difference slopes for exact knot interpolation).
 */
function sampleCatmullRom1D(values, progress) {
  const p = clamp01(progress);
  const lastIdx = WAYPOINT_KNOTS.length - 1;
  if (p <= WAYPOINT_KNOTS[0]) return values[0];
  if (p >= WAYPOINT_KNOTS[lastIdx]) return values[lastIdx];

  for (let i = 0; i < lastIdx; i++) {
    const k0 = WAYPOINT_KNOTS[i];
    const k1 = WAYPOINT_KNOTS[i + 1];
    if (p >= k0 && p <= k1) {
      const h = k1 - k0;
      const t = (p - k0) / h;
      const t2 = t * t;
      const t3 = t2 * t;

      const m0 =
        i === 0
          ? (values[1] - values[0]) / (WAYPOINT_KNOTS[1] - WAYPOINT_KNOTS[0])
          : (values[i + 1] - values[i - 1]) / (WAYPOINT_KNOTS[i + 1] - WAYPOINT_KNOTS[i - 1]);
      const m1 =
        i + 1 === lastIdx
          ? (values[lastIdx] - values[lastIdx - 1]) /
            (WAYPOINT_KNOTS[lastIdx] - WAYPOINT_KNOTS[lastIdx - 1])
          : (values[i + 2] - values[i]) / (WAYPOINT_KNOTS[i + 2] - WAYPOINT_KNOTS[i]);

      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      return h00 * values[i] + h10 * (m0 * h) + h01 * values[i + 1] + h11 * (m1 * h);
    }
  }
  return values[lastIdx];
}

function directionToYawPitch(dir) {
  const yaw = Math.atan2(dir.x, -dir.z);
  const horiz = Math.max(1e-5, Math.hypot(dir.x, dir.z));
  const pitch = Math.atan2(dir.y, horiz);
  return { yaw, pitch };
}

/**
 * Builds a lightweight procedural orbital environment map via PMREMGenerator
 * (deep midnight zenith, cyan-teal planet earthshine horizon, star glints, warm sunrise hotspot).
 */
function buildOrbitalEnvironment(THREE, renderer) {
  if (
    typeof document === "undefined" ||
    typeof THREE.PMREMGenerator !== "function"
  ) {
    return null;
  }

  let envCanvasTex = null;
  let pmremGenerator = null;
  let envRT = null;

  try {
    const w = 256;
    const h = 128;
    const envCanvas = document.createElement("canvas");
    envCanvas.width = w;
    envCanvas.height = h;
    const ctx = envCanvas.getContext("2d");
    if (!ctx) return null;

    // Deep midnight zenith → cyan-teal earthshine horizon → oceanic nadir
    const vGrad = ctx.createLinearGradient(0, 0, 0, h);
    vGrad.addColorStop(0.0, "#03060f");
    vGrad.addColorStop(0.28, "#081226");
    vGrad.addColorStop(0.46, "#164d68");
    vGrad.addColorStop(0.55, "#34b6cf");
    vGrad.addColorStop(0.64, "#154963");
    vGrad.addColorStop(0.82, "#0b1a30");
    vGrad.addColorStop(1.0, "#060d1b");
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, w, h);

    // Secondary cool planet-bounce lobe on opposite azimuth
    const bounceGrad = ctx.createRadialGradient(
      w * 0.72,
      h * 0.6,
      2,
      w * 0.72,
      h * 0.6,
      w * 0.24
    );
    bounceGrad.addColorStop(0.0, "rgba(96, 224, 245, 0.78)");
    bounceGrad.addColorStop(0.45, "rgba(44, 152, 186, 0.34)");
    bounceGrad.addColorStop(1.0, "rgba(18, 60, 88, 0.0)");
    ctx.fillStyle = bounceGrad;
    ctx.fillRect(0, 0, w, h);

    // Warm amber planetary sunrise hotspot for crisp Kapton gold & titanium glints
    const sunGrad = ctx.createRadialGradient(
      w * 0.28,
      h * 0.35,
      1,
      w * 0.28,
      h * 0.35,
      w * 0.22
    );
    sunGrad.addColorStop(0.0, "rgba(255, 245, 214, 0.96)");
    sunGrad.addColorStop(0.22, "rgba(255, 194, 102, 0.72)");
    sunGrad.addColorStop(0.55, "rgba(255, 134, 62, 0.24)");
    sunGrad.addColorStop(1.0, "rgba(255, 100, 40, 0.0)");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle deterministic star glints across upper hemisphere for foil micro-sparkles
    let seed = 13379;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 64; i++) {
      const sx = rand() * w;
      const sy = rand() * h * 0.5;
      const sr = rand() > 0.85 ? 1.35 : 0.8;
      const alpha = 0.28 + rand() * 0.58;
      ctx.fillStyle =
        rand() > 0.75
          ? `rgba(255, 224, 178, ${alpha.toFixed(2)})`
          : `rgba(218, 242, 255, ${alpha.toFixed(2)})`;
      ctx.fillRect(sx, sy, sr, sr);
    }

    envCanvasTex = new THREE.CanvasTexture(envCanvas);
    envCanvasTex.mapping = THREE.EquirectangularReflectionMapping;
    if ("SRGBColorSpace" in THREE) {
      envCanvasTex.colorSpace = THREE.SRGBColorSpace;
    }
    envCanvasTex.needsUpdate = true;

    pmremGenerator = new THREE.PMREMGenerator(renderer);
    if (typeof pmremGenerator.compileEquirectangularShader === "function") {
      pmremGenerator.compileEquirectangularShader();
    }
    envRT = pmremGenerator.fromEquirectangular(envCanvasTex);

    return { envRT, envCanvasTex, pmremGenerator };
  } catch {
    try {
      envRT?.dispose?.();
      envCanvasTex?.dispose?.();
      pmremGenerator?.dispose?.();
    } catch {
      // Ignore partial PMREM teardown errors
    }
    return null;
  }
}

function disposeObjectTree(root) {
  const disposedGeometries = new Set();
  const disposedMaterials = new Set();
  const disposedTextures = new Set();

  root.traverse((obj) => {
    if (!obj || obj.isLight) return;

    if (
      obj.geometry &&
      !disposedGeometries.has(obj.geometry) &&
      typeof obj.geometry.dispose === "function"
    ) {
      disposedGeometries.add(obj.geometry);
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material)
      ? obj.material
      : obj.material
        ? [obj.material]
        : [];
    for (const mat of mats) {
      if (!mat || disposedMaterials.has(mat)) continue;
      disposedMaterials.add(mat);
      for (const value of Object.values(mat)) {
        if (
          value &&
          value.isTexture &&
          !disposedTextures.has(value) &&
          typeof value.dispose === "function"
        ) {
          disposedTextures.add(value);
          value.dispose();
        }
      }
      if (mat.uniforms) {
        for (const uniform of Object.values(mat.uniforms)) {
          const val = uniform && uniform.value;
          if (
            val &&
            val.isTexture &&
            !disposedTextures.has(val) &&
            typeof val.dispose === "function"
          ) {
            disposedTextures.add(val);
            val.dispose();
          }
        }
      }
      if (typeof mat.dispose === "function") {
        mat.dispose();
      }
    }
  });
}

function addMediaListener(mql, fn) {
  if (!mql) return;
  if (typeof mql.addEventListener === "function") {
    mql.addEventListener("change", fn);
  } else if (typeof mql.addListener === "function") {
    mql.addListener(fn);
  }
}

function removeMediaListener(mql, fn) {
  if (!mql) return;
  if (typeof mql.removeEventListener === "function") {
    mql.removeEventListener("change", fn);
  } else if (typeof mql.removeListener === "function") {
    mql.removeListener(fn);
  }
}

/**
 * Initializes the Three.js orbital scene controller and visor post-processing pass.
 */
export async function initOrbitalScene(
  canvas,
  timeline,
  { onReady, onError, onAtmosphere } = {}
) {
  if (!canvas) {
    onError?.(new Error("WebGL canvas element is missing."));
    return null;
  }

  let THREE;
  let renderer;
  let visorPass;
  let scene;
  let envHandle = null;

  const disposeEnv = () => {
    if (scene) {
      scene.environment = null;
    }
    if (!envHandle) return;
    const handle = envHandle;
    envHandle = null;
    try {
      handle.envRT?.dispose?.();
    } catch {
      // Ignore PMREM teardown errors
    }
    try {
      handle.envCanvasTex?.dispose?.();
    } catch {
      // Ignore canvas texture teardown errors
    }
    try {
      handle.pmremGenerator?.dispose?.();
    } catch {
      // Ignore generator teardown errors
    }
  };

  try {
    THREE = await import("three");

    const coarseQuery = window.matchMedia?.("(pointer: coarse)");
    const reducedMotionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");

    let isCoarse = Boolean(coarseQuery?.matches);
    let reducedMotion = Boolean(reducedMotionQuery?.matches);
    const isMobileInit = isCoarse || window.innerWidth <= 900;

    const getViewportSize = () => ({
      width: Math.max(1, canvas.clientWidth || window.innerWidth || 1280),
      height: Math.max(1, canvas.clientHeight || window.innerHeight || 800),
    });

    const getDpr = (mobile) =>
      Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 2);

    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isMobileInit,
      alpha: false,
      powerPreference: isMobileInit ? "default" : "high-performance",
    });

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(0x050912, 1);

    const isWebGL2 = Boolean(renderer.capabilities?.isWebGL2);
    const initSize = getViewportSize();
    const initDpr = getDpr(isMobileInit);
    renderer.setPixelRatio(initDpr);
    renderer.setSize(initSize.width, initSize.height, false);

    scene = new THREE.Scene();

    envHandle = buildOrbitalEnvironment(THREE, renderer);
    if (envHandle?.envRT?.texture) {
      scene.environment = envHandle.envRT.texture;
      if ("environmentIntensity" in scene) {
        scene.environmentIntensity = 0.85;
      }
    }

    const initAspect = initSize.width / initSize.height;
    const camera = new THREE.PerspectiveCamera(
      computeResponsiveFov(initAspect),
      initAspect,
      0.2,
      2400
    );

    // Build atmosphere & procedural world modules
    const atmosphere = createOrbitAtmosphere(THREE, timeline);
    const planetMaterials = createPlanetMaterials(THREE, atmosphere.sharedUniforms);
    const skyDome = buildSkyDome(THREE, atmosphere.sharedUniforms);
    const starfield = buildStarfield(THREE, { mobile: isMobileInit });
    const risingSun = buildRisingSun(THREE, atmosphere.sharedUniforms);
    const ringedPlanet = buildRingedPlanet(
      THREE,
      atmosphere.sharedUniforms,
      planetMaterials
    );
    const dockingStation = buildDockingStation(THREE);
    const relayCorridor = buildRelayCorridor(THREE);
    const asteroids = buildInstancedAsteroids(THREE, { mobile: isMobileInit });
    const probe = buildOrbitalProbe(THREE);

    // Exact shared spatial placement
    dockingStation.group.position.set(
      STATION_POSITION[0],
      STATION_POSITION[1],
      STATION_POSITION[2]
    );
    // Subtle angle toward the opening probe corridor lane
    dockingStation.group.rotation.y = 0.24;

    const planetCenter =
      ringedPlanet.planetCenter instanceof THREE.Vector3
        ? ringedPlanet.planetCenter
        : new THREE.Vector3(
            PLANET_CENTER_COORDS[0],
            PLANET_CENTER_COORDS[1],
            PLANET_CENTER_COORDS[2]
          );

    scene.add(
      skyDome.mesh,
      starfield.group,
      risingSun.group,
      ringedPlanet.group,
      dockingStation.group,
      relayCorridor.group,
      asteroids.group,
      probe.group
    );

    // Subtle atmospheric fog for distant foreground/midground depth separation
    const fog = new THREE.FogExp2(0x050912, 0.00075);
    scene.fog = fog;
    scene.background = new THREE.Color(0x050912);

    // Lighting rig synchronized with atmosphere state
    const sunLight = new THREE.DirectionalLight(0xffd08a, 1.0);
    const hemiLight = new THREE.HemisphereLight(0x3a5d80, 0x0d1522, 0.55);
    const fillLight = new THREE.DirectionalLight(0x4b7ea8, 0.5);
    const rimLight = new THREE.DirectionalLight(0x4fd1c5, 0.7);
    scene.add(sunLight, hemiLight, fillLight, rimLight, sunLight.target, fillLight.target, rimLight.target);

    // Centripetal Catmull-Rom flight splines
    const probeCurve = new THREE.CatmullRomCurve3(
      PROBE_WAYPOINTS.map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2])),
      false,
      "centripetal",
      0.5
    );
    const cameraCurve = new THREE.CatmullRomCurve3(
      CAMERA_WAYPOINTS.map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2])),
      false,
      "centripetal",
      0.5
    );

    // Visor post-processing pass (handles ACES tone mapping + sRGB encode to screen)
    const drawingBuf = new THREE.Vector2();
    renderer.getDrawingBufferSize(drawingBuf);
    const passW = Math.max(1, drawingBuf.x || Math.round(initSize.width * initDpr));
    const passH = Math.max(1, drawingBuf.y || Math.round(initSize.height * initDpr));
    visorPass = createVisorPass(THREE, passW, passH, {
      mobile: isMobileInit,
      isWebGL2,
    });

    // Runtime state
    const sunriseStart = Number.isFinite(timeline?.sunriseStart)
      ? timeline.sunriseStart
      : 0.66;
    const sunriseEnd = Number.isFinite(timeline?.sunriseEnd)
      ? timeline.sunriseEnd
      : 1.0;

    let disposed = false;
    let contextLost = false;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    let scrollProgress = 0;
    let prevProgress = 0;
    let thrustVelocity = 0;

    let visorTarget = 1;
    let visorCurrent = 1;

    // Damped mouse parallax (disabled on coarse pointer / reduced motion)
    let pointerTargetX = 0;
    let pointerTargetY = 0;
    let pointerX = 0;
    let pointerY = 0;

    // Reusable math temporaries (zero per-frame allocations)
    const sunStart = new THREE.Vector3(
      SUN_START_COORDS[0],
      SUN_START_COORDS[1],
      SUN_START_COORDS[2]
    );
    const sunEnd = new THREE.Vector3(
      SUN_END_COORDS[0],
      SUN_END_COORDS[1],
      SUN_END_COORDS[2]
    );
    const sunWorldPos = new THREE.Vector3();
    const sunDirFromPlanet = new THREE.Vector3();

    const probePos = new THREE.Vector3();
    const probeTangent = new THREE.Vector3();
    const prevTangent = new THREE.Vector3();
    const nextTangent = new THREE.Vector3();
    const turnCross = new THREE.Vector3();
    const probeBackTarget = new THREE.Vector3();

    const camBasePos = new THREE.Vector3();
    const camRight = new THREE.Vector3();
    const camUp = new THREE.Vector3();
    const camForward = new THREE.Vector3();
    const worldUp = new THREE.Vector3(0, 1, 0);

    const toProbe = new THREE.Vector3();
    const toPlanet = new THREE.Vector3();
    const toSun = new THREE.Vector3();
    const lookDir = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();

    const lastEmit = { progress: -1, sunrise: -1 };
    const tmpSize = new THREE.Vector2();
    const earthshineColor = new THREE.Color("#7ab8dc");

    function syncSize() {
      if (disposed || !renderer || !visorPass) return;
      const { width, height } = getViewportSize();
      const mobileNow = isCoarse || width <= 900;
      const dpr = getDpr(mobileNow);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);

      const aspect = width / height;
      camera.aspect = aspect;
      camera.fov = computeResponsiveFov(aspect);
      camera.updateProjectionMatrix();

      renderer.getDrawingBufferSize(tmpSize);
      const pw = Math.max(1, tmpSize.x || Math.round(width * dpr));
      const ph = Math.max(1, tmpSize.y || Math.round(height * dpr));
      visorPass.setSize(pw, ph);
    }

    function updateAndRender(dt) {
      if (disposed || contextLost) return;

      const safeDt = Math.min(Math.max(dt, 0), 0.05);
      elapsed += reducedMotion ? safeDt * 0.25 : safeDt;

      // Compute velocity-driven RCS thrust impulse from scroll delta
      if (elapsed === 0 && safeDt === 0) {
        prevProgress = scrollProgress;
      }
      const rawScrollVel =
        safeDt > 1e-4 ? Math.abs(scrollProgress - prevProgress) / safeDt : 0;
      prevProgress = scrollProgress;
      const targetThrust = clamp01(rawScrollVel * 3.8);
      const thrustRate = targetThrust > thrustVelocity ? 8.5 : 3.2;
      const thrustAlpha = 1 - Math.exp(-Math.max(safeDt, 1e-3) * thrustRate);
      thrustVelocity = lerp(thrustVelocity, targetThrust, thrustAlpha);

      // Update atmosphere timeline
      const atm = atmosphere.update(scrollProgress, elapsed) || atmosphere.state;
      const computedSunrise = smoothstep(sunriseStart, sunriseEnd, scrollProgress);
      const sunrise = Number.isFinite(atm?.sunrise) ? atm.sunrise : computedSunrise;

      // Position rising sun behind planet upper-left limb
      sunWorldPos.lerpVectors(sunStart, sunEnd, clamp01(sunrise));
      risingSun.group.position.copy(sunWorldPos);

      // Keep shared sun direction synced cleanly with actual rising sun position
      sunDirFromPlanet.subVectors(sunWorldPos, planetCenter).normalize();
      if (atmosphere.state?.sunDir?.isVector3) {
        atmosphere.state.sunDir.copy(sunDirFromPlanet);
      }
      if (atmosphere.sharedUniforms?.uSunDir?.value?.isVector3) {
        atmosphere.sharedUniforms.uSunDir.value.copy(sunDirFromPlanet);
      }

      // Flight spline sample (hits every waypoint coordinate accurately)
      const splineU = progressToSplineU(scrollProgress);
      probeCurve.getPoint(splineU, probePos);
      probeCurve.getTangent(splineU, probeTangent).normalize();

      // Estimate gentle curve bank from adjacent tangents
      probeCurve.getTangent(Math.max(0, splineU - 0.03), prevTangent).normalize();
      probeCurve.getTangent(Math.min(1, splineU + 0.03), nextTangent).normalize();
      turnCross.crossVectors(prevTangent, nextTangent);
      const curveBank = reducedMotion ? 0 : Math.max(-0.26, Math.min(0.26, turnCross.y * 1.9));

      // Subtle zero-G probe bob & attitude drift
      const bobY = reducedMotion ? 0 : Math.sin(elapsed * 1.05) * 0.14;
      const bobX = reducedMotion ? 0 : Math.cos(elapsed * 0.72) * 0.07;
      probe.group.position.set(probePos.x + bobX, probePos.y + bobY, probePos.z);

      // Probe nose points along -Z, so orient +Z opposite the forward tangent
      probeBackTarget.copy(probe.group.position).sub(probeTangent);
      probe.group.lookAt(probeBackTarget);
      if (!reducedMotion) {
        probe.group.rotateZ(curveBank + Math.sin(elapsed * 0.6) * 0.025);
        probe.group.rotateX(Math.sin(elapsed * 0.85) * 0.018);
      }

      // Camera base position along spline
      cameraCurve.getPoint(splineU, camBasePos);

      // Damped mouse parallax (disabled on touch/coarse pointer & reduced motion)
      const parallaxActive = !isCoarse && !reducedMotion;
      const pTargetX = parallaxActive ? pointerTargetX : 0;
      const pTargetY = parallaxActive ? pointerTargetY : 0;
      const pAlpha = 1 - Math.exp(-Math.max(safeDt, 1e-3) * 5.0);
      pointerX = lerp(pointerX, pTargetX, pAlpha);
      pointerY = lerp(pointerY, pTargetY, pAlpha);

      camera.position.copy(camBasePos);
      if (parallaxActive) {
        camera.position.x += pointerX * 0.95;
        camera.position.y += pointerY * 0.55;
      }

      // Compute clean look direction:
      // - 0.00 Opening vista: station bay framed left, probe slightly right-below, planet looming behind.
      // - 0.31 Identity (left card desktop): camera turns gently left so probe sits in right third.
      // - 0.64 Repos (wide left card desktop): stronger left shift so probe & planet limb sit cleanly right.
      // - 0.97 Comms (right card desktop): shifts smoothly toward planet limb & rising sun on the left.
      const aspect = camera.aspect || 1.6;
      const desktopWeight = smoothstep(0.75, 1.15, aspect);

      toProbe.subVectors(probe.group.position, camera.position).normalize();
      toPlanet.subVectors(planetCenter, camera.position).normalize();
      toSun.subVectors(sunWorldPos, camera.position).normalize();

      const probeAngles = directionToYawPitch(toProbe);
      const sunAngles = directionToYawPitch(toSun);

      // Negative yaw shifts camera left, pushing probe right (clear of left-anchored HUD cards)
      const yawShiftDeg = sampleCatmullRom1D(YAW_SHIFT_DEG, scrollProgress);
      const pitchShiftDeg = sampleCatmullRom1D(PITCH_SHIFT_DEG, scrollProgress);

      const corridorYaw = probeAngles.yaw + yawShiftDeg * DEG2RAD * desktopWeight;
      const corridorPitch = probeAngles.pitch + pitchShiftDeg * DEG2RAD;

      // Finale framing blends between rising sun & probe so right-side Comms card never obscures either
      const finaleBlend = smootherstep(0.72, 0.97, scrollProgress);
      const finaleTargetYaw = lerp(
        (sunAngles.yaw + probeAngles.yaw) * 0.5,
        probeAngles.yaw + 5.5 * DEG2RAD,
        desktopWeight
      );
      const finaleTargetPitch = lerp(5.8 * DEG2RAD, 5.2 * DEG2RAD, desktopWeight);

      const finalYaw = lerp(corridorYaw, finaleTargetYaw, finaleBlend);
      const finalPitch = lerp(corridorPitch, finaleTargetPitch, finaleBlend);

      const cosPitch = Math.cos(finalPitch);
      lookDir.set(
        Math.sin(finalYaw) * cosPitch,
        Math.sin(finalPitch),
        -Math.cos(finalYaw) * cosPitch
      );

      // Subtle parallax look nudge
      camForward.copy(lookDir).normalize();
      camRight.crossVectors(camForward, worldUp).normalize();
      camUp.crossVectors(camRight, camForward).normalize();

      lookTarget.copy(camera.position).addScaledVector(camForward, 60);
      if (parallaxActive) {
        lookTarget.addScaledVector(camRight, pointerX * 1.4);
        lookTarget.addScaledVector(camUp, pointerY * 0.9);
      }

      camera.lookAt(lookTarget);

      // Tiny zero-G bank roll on turns
      if (!reducedMotion) {
        const rollAmount = curveBank * 0.14 + Math.sin(elapsed * 0.45) * 0.008;
        camera.rotateZ(rollAmount);
      }

      // Billboard rising sun cleanly toward camera every frame
      risingSun.group.lookAt(camera.position);

      // Update lighting rig from atmosphere state
      if (atm?.sunColor) sunLight.color.copy(atm.sunColor);
      sunLight.intensity = Number.isFinite(atm?.sunIntensity)
        ? atm.sunIntensity
        : lerp(0.85, 2.8, sunrise);
      sunLight.position.copy(probe.group.position).addScaledVector(sunDirFromPlanet, 240);
      sunLight.target.position.copy(probe.group.position);

      if (atm?.hemiSky) hemiLight.color.copy(atm.hemiSky);
      if (atm?.hemiGround) hemiLight.groundColor.copy(atm.hemiGround);
      hemiLight.intensity = Math.max(
        Number.isFinite(atm?.hemiIntensity) ? atm.hemiIntensity : 0.65,
        lerp(0.85, 1.05, sunrise)
      );

      // Camera-side cool earthshine fill so aft probe facets, docking station, and asteroids read crisply
      if (atm?.fillColor) {
        fillLight.color.copy(earthshineColor).lerp(atm.fillColor, 0.35 + sunrise * 0.25);
      } else {
        fillLight.color.copy(earthshineColor);
      }
      fillLight.intensity = lerp(1.28, 1.08, sunrise);
      fillLight.position
        .copy(probe.group.position)
        .addScaledVector(camForward, -110)
        .addScaledVector(camRight, 65)
        .addScaledVector(camUp, 55);
      fillLight.target.position.copy(probe.group.position);

      if (atm?.rimColor) rimLight.color.copy(atm.rimColor);
      rimLight.intensity = lerp(0.95, 1.65, sunrise);
      rimLight.position.copy(sunWorldPos);
      rimLight.target.position.copy(probe.group.position);

      if (atm?.fogColor) {
        fog.color.copy(atm.fogColor);
        scene.background.copy(atm.fogColor);
      }
      fog.density = lerp(0.0008, 0.00055, sunrise);
      if (envHandle?.envRT && "environmentIntensity" in scene) {
        scene.environmentIntensity = lerp(0.85, 1.25, sunrise);
      }

      // Update procedural scene modules
      skyDome.update(elapsed);
      starfield.update(elapsed, sunrise);
      risingSun.update(elapsed, sunrise);
      ringedPlanet.update(safeDt, elapsed, sunrise);
      dockingStation.update(elapsed, sunrise);
      relayCorridor.update(elapsed, sunrise);
      asteroids.update(safeDt, elapsed);
      probe.update(safeDt, elapsed, thrustVelocity, sunrise);

      // Smooth visor shader toggle & sunrise tint sync
      if (reducedMotion) {
        visorCurrent = visorTarget;
      } else {
        const visorAlpha = 1 - Math.exp(-Math.max(safeDt, 1e-3) * 9.0);
        visorCurrent = lerp(visorCurrent, visorTarget, visorAlpha);
        if (Math.abs(visorCurrent - visorTarget) < 0.001) {
          visorCurrent = visorTarget;
        }
      }

      if (visorPass.uniforms?.uTime) {
        visorPass.uniforms.uTime.value = elapsed;
      }
      if (visorPass.uniforms?.uEnabled) {
        visorPass.uniforms.uEnabled.value = visorCurrent;
      }
      if (visorPass.uniforms?.uSunrise) {
        visorPass.uniforms.uSunrise.value = sunrise;
      }

      visorPass.render(renderer, scene, camera);

      if (
        onAtmosphere &&
        (Math.abs(scrollProgress - lastEmit.progress) > 0.0001 ||
          Math.abs(sunrise - lastEmit.sunrise) > 0.0001)
      ) {
        lastEmit.progress = scrollProgress;
        lastEmit.sunrise = sunrise;
        onAtmosphere({ progress: scrollProgress, sunrise });
      }
    }

    function animate(now) {
      if (disposed || contextLost || document.hidden) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(animate);
      const dt = (now - lastTime) * 0.001;
      lastTime = now;
      updateAndRender(dt);
    }

    function startLoop() {
      if (disposed || contextLost || document.hidden || rafId) return;
      lastTime = performance.now();
      rafId = requestAnimationFrame(animate);
    }

    function stopLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    const onResize = () => {
      syncSize();
      if (!document.hidden && !contextLost && !disposed) {
        updateAndRender(0);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        lastTime = performance.now();
        startLoop();
      }
    };

    const onPointerMove = (e) => {
      if (isCoarse || reducedMotion) return;
      const w = Math.max(1, window.innerWidth || 1);
      const h = Math.max(1, window.innerHeight || 1);
      pointerTargetX = clamp01(e.clientX / w) * 2 - 1;
      pointerTargetY = -(clamp01(e.clientY / h) * 2 - 1);
    };

    const onPointerLeave = () => {
      pointerTargetX = 0;
      pointerTargetY = 0;
    };

    const onContextLost = (e) => {
      e.preventDefault();
      contextLost = true;
      stopLoop();
      onError?.(new Error("WebGL context lost."));
    };

    const onContextRestored = () => {
      contextLost = false;
      syncSize();
      lastTime = performance.now();
      updateAndRender(0);
      onReady?.();
      startLoop();
    };

    const onCoarseChange = (e) => {
      isCoarse = Boolean(e.matches);
      if (isCoarse) {
        pointerTargetX = 0;
        pointerTargetY = 0;
      }
      syncSize();
    };

    const onReducedMotionChange = (e) => {
      reducedMotion = Boolean(e.matches);
      if (reducedMotion) {
        pointerTargetX = 0;
        pointerTargetY = 0;
        pointerX = 0;
        pointerY = 0;
      }
    };

    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave, { passive: true });
    canvas.addEventListener("webglcontextlost", onContextLost, false);
    canvas.addEventListener("webglcontextrestored", onContextRestored, false);
    addMediaListener(coarseQuery, onCoarseChange);
    addMediaListener(reducedMotionQuery, onReducedMotionChange);

    // Render initial opening frame before signaling ready
    updateAndRender(0);
    onReady?.();
    startLoop();

    return {
      setProgress(p) {
        if (Number.isFinite(p)) {
          scrollProgress = clamp01(p);
        }
      },
      setVisorEnabled(enabled) {
        visorTarget = enabled ? 1 : 0;
        if (reducedMotion) {
          visorCurrent = visorTarget;
          if (visorPass?.uniforms?.uEnabled) {
            visorPass.uniforms.uEnabled.value = visorCurrent;
          }
        }
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        stopLoop();

        window.removeEventListener("resize", onResize);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        window.removeEventListener("pointermove", onPointerMove);
        document.removeEventListener("pointerleave", onPointerLeave);
        canvas.removeEventListener("webglcontextlost", onContextLost, false);
        canvas.removeEventListener("webglcontextrestored", onContextRestored, false);
        removeMediaListener(coarseQuery, onCoarseChange);
        removeMediaListener(reducedMotionQuery, onReducedMotionChange);

        try {
          visorPass?.dispose?.();
        } catch {
          // Ignore teardown errors on lost contexts
        }
        disposeEnv();
        try {
          if (scene) disposeObjectTree(scene);
        } catch {
          // Ignore teardown errors on lost contexts
        }
        try {
          renderer?.dispose?.();
        } catch {
          // Ignore teardown errors on lost contexts
        }
      },
    };
  } catch (err) {
    try {
      visorPass?.dispose?.();
      disposeEnv();
      if (scene) disposeObjectTree(scene);
      renderer?.dispose?.();
    } catch {
      // Ignore partial-init teardown errors
    }
    onError?.(err);
    return null;
  }
}
