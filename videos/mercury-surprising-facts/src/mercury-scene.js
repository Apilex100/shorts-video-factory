/**
 * Deterministic Three.js Mercury Explainer Scene (1080x1920 vertical 9:16).
 *
 * Pure function of timeline time `t` and exact beat boundaries:
 *   1. Hook: 3D cratered Mercury zoom-in + north-pole cyan ping
 *   2. Temp Swing: Snappy orbital pan from solar-orange day across sharp terminator to cryo-cyan night
 *   3. Polar Ice: Tilt up and zoom to north pole crater ice glints
 *   4. Double Sunrise: Steady low-angle procedural jagged horizon view with giant Sun
 *      climbing high, pausing dead, plunging backward behind the ridge, and rising a second time
 *   5. Core Cutaway: Front-right 90° rocky shell wedge slides cleanly aside exposing the
 *      unobstructed, gleaming brushed metallic 85% iron cannonball core
 *   6. Outro: Wedge closes smoothly into dramatic half-orange / half-cyan rim-lit silhouette
 *
 * Strictly zero requestAnimationFrame, Date.now(), THREE.Clock, or Math.random().
 */
import * as THREE from "three";
import { clamp01, createSeededRandom, easeInOutCubic, easeOutCubic, lerp } from "./clock.js";
import {
  createIronCoreTextures,
  createLensFlareStreakTexture,
  createMercuryTextures,
  createRadialGlowTexture,
  createSolarTexture,
} from "./textures.js";

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / Math.max(edge1 - edge0, 1e-6));
  return t * t * (3 - 2 * t);
}

/**
 * Builds an annular flat cap mesh connecting innerR to outerR along a meridian plane
 * matching Three.js SphereGeometry azimuth convention:
 *   x = -r * cos(phi) * sin(theta), y = r * cos(theta), z = r * sin(phi) * sin(theta)
 */
function createShellCutCap(innerR, outerR, phi, material, radialSegments = 64) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= radialSegments; i += 1) {
    const t = i / radialSegments;
    const theta = t * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);

    const ix = -innerR * Math.cos(phi) * sinT;
    const iy = innerR * cosT;
    const iz = innerR * Math.sin(phi) * sinT;

    const ox = -outerR * Math.cos(phi) * sinT;
    const oy = outerR * cosT;
    const oz = outerR * Math.sin(phi) * sinT;

    positions.push(ix, iy, iz, ox, oy, oz);
    uvs.push(0, t, 1, t);
  }

  for (let i = 0; i < radialSegments; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

/**
 * Glowing curved thermal seam rib at radius r along meridian `phi`.
 */
function createThermalSeamArc(r, phi, colorHex, thickness = 0.024, segments = 64) {
  const pts = [];
  for (let i = 0; i <= segments; i += 1) {
    const theta = (i / segments) * Math.PI;
    const sinT = Math.sin(theta);
    pts.push(new THREE.Vector3(-r * Math.cos(phi) * sinT, r * Math.cos(theta), r * Math.sin(phi) * sinT));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, segments, thickness, 8, false);
  const mat = new THREE.MeshBasicMaterial({ color: colorHex });
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds a thick curved rocky outer shell sector with inner wall and flat cross-section caps.
 */
function createRockyShellSector(innerR, outerR, phiStart, phiLength, outerMat, innerMat, capMat) {
  const group = new THREE.Group();
  const wSegs = Math.max(20, Math.round((phiLength / (Math.PI * 2)) * 96));
  const hSegs = 64;

  const outerGeo = new THREE.SphereGeometry(outerR, wSegs, hSegs, phiStart, phiLength, 0, Math.PI);
  group.add(new THREE.Mesh(outerGeo, outerMat));

  const innerGeo = new THREE.SphereGeometry(innerR, wSegs, hSegs, phiStart, phiLength, 0, Math.PI);
  group.add(new THREE.Mesh(innerGeo, innerMat));

  group.add(createShellCutCap(innerR, outerR, phiStart, capMat, hSegs));
  group.add(createShellCutCap(innerR, outerR, phiStart + phiLength, capMat, hSegs));

  const seamA = createThermalSeamArc(innerR + 0.01, phiStart, 0xff5a1f, 0.024, hSegs);
  const seamB = createThermalSeamArc(innerR + 0.01, phiStart + phiLength, 0xff5a1f, 0.024, hSegs);
  const rimA = createThermalSeamArc(outerR + 0.006, phiStart, 0xf8fafc, 0.012, hSegs);
  const rimB = createThermalSeamArc(outerR + 0.006, phiStart + phiLength, 0xf8fafc, 0.012, hSegs);
  rimA.material.transparent = true;
  rimA.material.opacity = 0.65;
  rimB.material.transparent = true;
  rimB.material.opacity = 0.65;
  group.add(seamA, seamB, rimA, rimB);

  return group;
}

/**
 * Generates deterministic starfield points across the deep-space background.
 */
function createStarfield(seed, count = 760, spread = 46, zBack = -15) {
  const rand = createSeededRandom(seed);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const palette = [
    new THREE.Color(0xf8fafc),
    new THREE.Color(0xe2e8f0),
    new THREE.Color(0xbae6fd),
    new THREE.Color(0xfde68a),
  ];

  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (rand() - 0.5) * spread;
    positions[i * 3 + 1] = (rand() - 0.5) * spread * 1.6;
    positions[i * 3 + 2] = zBack - rand() * 28;

    const c = palette[Math.floor(rand() * palette.length)];
    const bright = 0.45 + rand() * 0.55;
    colors[i * 3] = c.r * bright;
    colors[i * 3 + 1] = c.g * bright;
    colors[i * 3 + 2] = c.b * bright;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.14,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    sizeAttenuation: true,
  });

  return new THREE.Points(geo, mat);
}

/**
 * Builds the procedural sweeping cratered horizon plain & crisp distant jagged ridge for Beat 4.
 * Designed so the lower-middle foreground frames captions cleanly and the central saddle dips
 * low enough for the massive Sun to rise HIGH into black sky, plunge BEHIND the ridge, and rise again.
 */
function createHorizonTerrain(seed, mercuryTextures) {
  const rand = createSeededRandom(seed);
  const group = new THREE.Group();

  // Sweeping foreground cratered basin (low & wide so no mound ever clips across the Sun)
  const segX = 128;
  const segZ = 72;
  const width = 28;
  const depth = 17;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const craters = [];
  for (let i = 0; i < 20; i += 1) {
    craters.push({
      x: (rand() - 0.5) * 18,
      z: -2.0 - rand() * 13.5,
      r: 0.65 + rand() * 1.8,
      d: 0.16 + rand() * 0.28,
    });
  }

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const zLocal = pos.getZ(i);
    const z = zLocal - 9.0; // spans roughly -17.5 .. -0.5
    pos.setZ(i, z);

    const micro =
      Math.sin(x * 0.72 + z * 0.35) * 0.14 +
      Math.cos(x * 1.75 - z * 0.85) * 0.09 +
      Math.sin(x * 3.8 + z * 1.9) * 0.04;

    // Gentle upward slope only far back & toward left/right valley walls
    const edgeLift = smoothstep(2.2, 8.5, Math.abs(x)) * 0.75;
    let y = -2.35 + edgeLift * smoothstep(-3.0, -14.0, z) + micro;

    // Stamp realistic shallow basins
    for (let k = 0; k < craters.length; k += 1) {
      const c = craters[k];
      const dx = x - c.x;
      const dz = z - c.z;
      const dist = Math.sqrt(dx * dx + dz * dz) / c.r;
      if (dist < 0.82) {
        y -= c.d * (1 - (dist / 0.82) * (dist / 0.82));
      } else if (dist < 1.2) {
        y += c.d * 0.38 * Math.sin(((dist - 0.82) / 0.38) * Math.PI);
      }
    }

    // Taper smoothly down at far edge behind the mountain skyline so there is zero flat horizon line
    if (z < -15.5) {
      y -= smoothstep(-15.5, -17.5, z) * 1.1;
    }

    pos.setY(i, y);
  }
  geo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: mercuryTextures.albedoMap,
    bumpMap: mercuryTextures.bumpMap,
    bumpScale: 0.12,
    roughness: 0.94,
    metalness: 0.08,
    color: 0x3b4252,
  });
  group.add(new THREE.Mesh(geo, terrainMat));

  // High-resolution jagged distant crater skyline ridge at z = -18.5
  const rimPts = 160;
  const rimShape = new THREE.Shape();
  rimShape.moveTo(-18, -8);
  for (let i = 0; i <= rimPts; i += 1) {
    const t = i / rimPts;
    const x = -18 + t * 36;
    const saddle = smoothstep(0.8, 5.2, Math.abs(x)) * 2.15;
    const crags =
      Math.abs(Math.sin(x * 0.78 + 0.35)) * 0.36 +
      Math.sin(x * 1.9 - 0.4) * 0.22 +
      Math.cos(x * 4.3 + 0.9) * 0.11 +
      Math.sin(x * 8.9 - 0.7) * 0.05;
    const y = -0.95 + saddle + crags * (0.55 + 0.45 * Math.min(1, Math.abs(x) / 6));
    rimShape.lineTo(x, y);
  }
  rimShape.lineTo(18, -8);
  rimShape.closePath();

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x090c14,
    roughness: 0.98,
    metalness: 0.05,
    emissive: 0x1a0c06,
    emissiveIntensity: 0.22,
  });
  const rimMesh = new THREE.Mesh(new THREE.ShapeGeometry(rimShape), rimMat);
  rimMesh.position.set(0, -0.72, -18.5);
  group.add(rimMesh);

  // Subtle rim-lit midground crater silhouettes for depth layering
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x2b3240,
    bumpMap: mercuryTextures.bumpMap,
    bumpScale: 0.08,
    roughness: 0.94,
    metalness: 0.08,
    flatShading: true,
  });
  for (let b = 0; b < 12; b += 1) {
    const rockR = 0.16 + rand() * 0.32;
    const rockGeo = new THREE.DodecahedronGeometry(rockR, 1);
    const rPos = rockGeo.attributes.position;
    for (let v = 0; v < rPos.count; v += 1) {
      const s = 0.75 + rand() * 0.42;
      rPos.setXYZ(v, rPos.getX(v) * s, rPos.getY(v) * s * 0.6, rPos.getZ(v) * s);
    }
    rockGeo.computeVertexNormals();
    const rock = new THREE.Mesh(rockGeo, rockMat);
    const side = b % 2 === 0 ? -1 : 1;
    rock.position.set(side * (1.5 + rand() * 3.8), -2.32 + rand() * 0.18, -4.0 - rand() * 7.5);
    rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    group.add(rock);
  }

  return group;
}

/**
 * Dual-tone atmospheric Fresnel rim shell (solar orange on day side, cryo cyan on shadow side).
 */
function createThermalRimShell(radius) {
  const geo = new THREE.SphereGeometry(radius, 72, 48);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(-1, 0.25, 0.35).normalize() },
      uHotColor: { value: new THREE.Color(0xff5a1f) },
      uColdColor: { value: new THREE.Color(0x22d3ee) },
      uIntensity: { value: 0.85 },
      uHotBias: { value: 0.5 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vViewDirWorld;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDirWorld = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uHotColor;
      uniform vec3 uColdColor;
      uniform float uIntensity;
      uniform float uHotBias;
      varying vec3 vNormalWorld;
      varying vec3 vViewDirWorld;
      void main() {
        float ndv = clamp(dot(normalize(vNormalWorld), normalize(vViewDirWorld)), 0.0, 1.0);
        float rim = pow(max(1.0 - ndv, 0.0), 2.55);
        float sunSide = clamp(dot(normalize(vNormalWorld), normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0);
        float mixAmt = smoothstep(0.32, 0.68, sunSide + (uHotBias - 0.5) * 0.6);
        vec3 col = mix(uColdColor, uHotColor, mixAmt);
        gl_FragColor = vec4(col * rim * uIntensity, rim * uIntensity * 0.9);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Subtle thermal surface wash across the day/night terminator.
 */
function createThermalWashShell(radius) {
  const geo = new THREE.SphereGeometry(radius, 72, 48);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(-1, 0.15, 0.25).normalize() },
      uHotColor: { value: new THREE.Color(0xff5a1f) },
      uColdColor: { value: new THREE.Color(0x22d3ee) },
      uOpacity: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      void main() {
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uHotColor;
      uniform vec3 uColdColor;
      uniform float uOpacity;
      varying vec3 vNormalWorld;
      void main() {
        float d = dot(normalize(vNormalWorld), normalize(uSunDir));
        float hotMask = smoothstep(-0.08, 0.45, d);
        float coldMask = smoothstep(0.08, -0.45, d);
        vec3 col = uHotColor * hotMask * 0.8 + uColdColor * coldMask * 0.68;
        float alpha = uOpacity * clamp(hotMask + coldMask, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

export function createMercuryScene(canvas, { width = 1080, height = 1920, seed = 2026 } = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x05070b, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070b);

  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 120);

  // Offline procedural textures
  const mercuryTex = createMercuryTextures(1024, 512, seed + 17);
  const ironTex = createIronCoreTextures(512, seed + 109);
  const solarTex = createSolarTexture(512, seed + 777);
  const orangeGlowTex = createRadialGlowTexture(512, "#FF5A1F", "#FF8A3D99");
  const whiteSunGlowTex = createRadialGlowTexture(512, "#FFF7ED", "#FFB830AA");
  const cyanGlowTex = createRadialGlowTexture(256, "#22D3EE", "#22D3EE88");
  const flareStreakTex = createLensFlareStreakTexture(512, 128, "#FF8A3D");

  const stars = createStarfield(seed + 55, 760, 46, -15);
  scene.add(stars);

  // =========================================================
  // GROUP A: ORBITAL HERO MERCURY (Beats 1, 2, 3, 5, 6)
  // =========================================================
  const orbitGroup = new THREE.Group();
  scene.add(orbitGroup);

  const orbitAmbient = new THREE.AmbientLight(0x1e293b, 0.62);
  orbitGroup.add(orbitAmbient);

  const solarLight = new THREE.DirectionalLight(0xff8447, 3.8);
  solarLight.position.set(-7, 2.2, 4.5);
  orbitGroup.add(solarLight);

  const cryoLight = new THREE.DirectionalLight(0x22d3ee, 2.25);
  cryoLight.position.set(7.5, 0.8, 1.5);
  orbitGroup.add(cryoLight);

  const topRimLight = new THREE.DirectionalLight(0xf8fafc, 1.35);
  topRimLight.position.set(1.2, 6.5, 6.0);
  orbitGroup.add(topRimLight);

  // Dedicated front metallic studio key light for the exposed iron core cannonball in Beat 5
  const coreKeyLight = new THREE.PointLight(0xf8fafc, 0, 18, 1.2);
  coreKeyLight.position.set(2.4, 2.2, 5.2);
  orbitGroup.add(coreKeyLight);

  const R = 1.56;
  const CORE_R = R * 0.85; // Exact 85% radius!

  const planetPivot = new THREE.Group();
  orbitGroup.add(planetPivot);

  const mercuryMat = new THREE.MeshStandardMaterial({
    map: mercuryTex.albedoMap,
    bumpMap: mercuryTex.bumpMap,
    bumpScale: 0.11,
    roughnessMap: mercuryTex.roughnessMap,
    roughness: 0.92,
    metalness: 0.08,
  });

  const wholeSphere = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), mercuryMat);
  planetPivot.add(wholeSphere);

  // Cutaway assembly (Beat 5):
  //   Front-right 90° cavity spans phi = 0.50π (+Z front) -> 1.00π (+X right).
  //   So mainShell (270°) covers back/left/front-left, showing flat cut edges cleanly
  //   right at phi = 0.50π (front) and phi = 1.00π (+X right equator!).
  const cutawayGroup = new THREE.Group();
  cutawayGroup.visible = false;
  planetPivot.add(cutawayGroup);

  const ironCoreMat = new THREE.MeshStandardMaterial({
    map: ironTex.albedoMap,
    color: 0xdbe4ee,
    roughness: 0.36,
    metalness: 0.72,
    emissive: 0x334155,
    emissiveIntensity: 0.42,
  });
  const ironCoreMesh = new THREE.Mesh(new THREE.SphereGeometry(CORE_R, 72, 56), ironCoreMat);
  cutawayGroup.add(ironCoreMesh);

  // Crisp subtle brushed-iron meridian/equator highlights so spherical volume pops on mobile
  const coreEqBand = new THREE.Mesh(
    new THREE.TorusGeometry(CORE_R + 0.008, 0.015, 12, 96),
    new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.36 }),
  );
  coreEqBand.rotation.x = Math.PI / 2;
  cutawayGroup.add(coreEqBand);

  const shellInnerMat = new THREE.MeshStandardMaterial({
    color: 0x451f12,
    emissive: 0xff5a1f,
    emissiveIntensity: 0.48,
    roughness: 0.85,
    metalness: 0.15,
    side: THREE.BackSide,
  });
  const shellCapMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    emissive: 0x1e293b,
    emissiveIntensity: 0.45,
    roughness: 0.75,
    metalness: 0.25,
    side: THREE.DoubleSide,
  });

  // Cutout is front-right quadrant: phi = 0.48π (+Z) .. 1.00π (+X)
  const WEDGE_START = Math.PI * 0.48;
  const WEDGE_LEN = Math.PI * 0.52;
  const mainShell = createRockyShellSector(
    CORE_R + 0.018,
    R,
    WEDGE_START + WEDGE_LEN,
    Math.PI * 2 - WEDGE_LEN,
    mercuryMat,
    shellInnerMat,
    shellCapMat,
  );
  cutawayGroup.add(mainShell);

  const wedgeShell = createRockyShellSector(
    CORE_R + 0.018,
    R,
    WEDGE_START,
    WEDGE_LEN,
    mercuryMat,
    shellInnerMat,
    shellCapMat,
  );
  cutawayGroup.add(wedgeShell);

  // Thermal Fresnel rim & subtle day/night wash shells
  const rimShell = createThermalRimShell(R * 1.036);
  orbitGroup.add(rimShell);

  const thermalWash = createThermalWashShell(R * 1.012);
  orbitGroup.add(thermalWash);

  const heroOrangeHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: orangeGlowTex,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  heroOrangeHalo.position.set(-1.45, 0.15, -2.5);
  heroOrangeHalo.scale.set(6.2, 6.2, 1);
  orbitGroup.add(heroOrangeHalo);

  const heroCyanHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: cyanGlowTex,
      transparent: true,
      opacity: 0.40,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  heroCyanHalo.position.set(1.45, 0.2, -2.5);
  heroCyanHalo.scale.set(5.6, 5.6, 1);
  orbitGroup.add(heroCyanHalo);

  // North-pole frozen water-ice glow beacon + subtle expanding cyan ping rings
  const poleIceGroup = new THREE.Group();
  poleIceGroup.position.set(0, R + 0.025, 0);
  orbitGroup.add(poleIceGroup);

  const poleGlowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: cyanGlowTex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  poleGlowSprite.scale.set(0.95, 0.65, 1);
  poleIceGroup.add(poleGlowSprite);

  const poleDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xa5f3fc, transparent: true }),
  );
  poleIceGroup.add(poleDot);

  const pingRings = [];
  for (let i = 0; i < 2; i += 1) {
    const pr = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.20, 48),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    pr.rotation.x = -Math.PI / 2;
    poleIceGroup.add(pr);
    pingRings.push(pr);
  }

  // Subtle glowing ice glints tucked right inside north polar crater shadows (no cartoon ovals!)
  const polarIceSpecs = [
    { ang: 0.4, r: 0.24, s: 0.22 },
    { ang: 1.9, r: 0.20, s: 0.18 },
    { ang: 3.3, r: 0.26, s: 0.20 },
    { ang: 4.8, r: 0.22, s: 0.17 },
  ];
  const polarPatches = new THREE.Group();
  for (let i = 0; i < polarIceSpecs.length; i += 1) {
    const sp = polarIceSpecs[i];
    const glint = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: cyanGlowTex,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glint.position.set(Math.cos(sp.ang) * sp.r, R - 0.01, Math.sin(sp.ang) * sp.r);
    glint.scale.set(sp.s * 2.1, sp.s * 1.15, 1);
    polarPatches.add(glint);
  }
  orbitGroup.add(polarPatches);

  // =========================================================
  // GROUP B: DOUBLE SUNRISE HORIZON VIEW (Beat 4)
  // =========================================================
  const horizonGroup = new THREE.Group();
  horizonGroup.visible = false;
  scene.add(horizonGroup);

  const horizonTerrain = createHorizonTerrain(seed + 404, mercuryTex);
  horizonGroup.add(horizonTerrain);

  const horizonSunLight = new THREE.DirectionalLight(0xff6b2b, 3.8);
  horizonSunLight.position.set(0, 2.5, -14);
  horizonGroup.add(horizonSunLight);

  const horizonFill = new THREE.AmbientLight(0x0f172a, 0.48);
  horizonGroup.add(horizonFill);

  const horizonRimBack = new THREE.PointLight(0xff5a1f, 38, 34, 1.4);
  horizonRimBack.position.set(0, 0.6, -15);
  horizonGroup.add(horizonRimBack);

  const sunGroup = new THREE.Group();
  horizonGroup.add(sunGroup);

  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.15, 64, 48),
    new THREE.MeshBasicMaterial({ map: solarTex, color: 0xffffff }),
  );
  sunGroup.add(sunMesh);

  const sunOuterCorona = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: orangeGlowTex,
      transparent: true,
      opacity: 0.90,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  sunOuterCorona.scale.set(10.8, 10.8, 1);
  sunOuterCorona.position.z = -2.4;
  sunGroup.add(sunOuterCorona);

  const sunInnerCorona = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: whiteSunGlowTex,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  sunInnerCorona.scale.set(6.2, 6.2, 1);
  sunInnerCorona.position.z = 2.45;
  sunGroup.add(sunInnerCorona);

  const lensFlareStreak = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: flareStreakTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  lensFlareStreak.scale.set(13.5, 1.45, 1);
  lensFlareStreak.position.z = 2.65;
  sunGroup.add(lensFlareStreak);

  const tmpVec = new THREE.Vector3();
  function projectToPx(worldVec) {
    tmpVec.copy(worldVec).project(camera);
    return {
      x: (tmpVec.x * 0.5 + 0.5) * width,
      y: (-tmpVec.y * 0.5 + 0.5) * height,
    };
  }

  /**
   * Dramatic Double Sunrise motion curve:
   *   - Idle glow peeking below the ridge during oval-orbit explanation
   *   - Climb #1 (↑): clears the jagged ridge high into pitch-black sky
   *   - Pause: stops dead in the sky
   *   - Reverse (↓): plunges cleanly back down behind the jagged ridge!
   *   - Climb #2 (↑): rises higher and blazing with soft lens flare!
   */
  function evalDoubleSunrise(t, b4) {
    const tOrbitStart = b4.start;
    const tClimb1 = b4.climbStart;
    const tPauseStart = b4.pauseStart;
    const tReverseStart = b4.reverseStart;
    const tClimb2 = b4.climb2Start;
    const tPeak2 = b4.peak2;

    if (t < tClimb1) {
      const p = clamp01((t - tOrbitStart) / Math.max(tClimb1 - tOrbitStart, 0.5));
      return { y: lerp(-3.1, -2.0, smoothstep(0, 1, p)), x: -0.25, dirState: "idle", flare: 0.14 + 0.2 * p };
    }
    if (t < tPauseStart) {
      const p = easeOutCubic(clamp01((t - tClimb1) / Math.max(tPauseStart - tClimb1, 0.4)));
      const y = lerp(-1.85, 2.95, p);
      const flare = Math.sin(clamp01((y + 1.4) / 2.2) * Math.PI) * 0.72 + 0.22;
      return { y, x: lerp(-0.25, -0.05, p), dirState: "up1", flare };
    }
    if (t < tReverseStart) {
      const p = clamp01((t - tPauseStart) / Math.max(tReverseStart - tPauseStart, 0.3));
      const tremor = Math.sin(p * Math.PI * 2) * 0.03;
      return { y: 2.95 + tremor, x: -0.05, dirState: "pause", flare: 0.38 + 0.14 * Math.sin(p * Math.PI) };
    }
    if (t < tClimb2) {
      const p = easeInOutCubic(clamp01((t - tReverseStart) / Math.max(tClimb2 - tReverseStart, 0.4)));
      const y = lerp(2.95, -2.2, p);
      const flare = Math.sin(clamp01((y + 1.4) / 2.2) * Math.PI) * 0.62 + 0.14;
      return { y, x: lerp(-0.05, 0.12, p), dirState: "down", flare };
    }
    if (t < tPeak2) {
      const p = easeOutCubic(clamp01((t - tClimb2) / Math.max(tPeak2 - tClimb2, 0.5)));
      const y = lerp(-2.2, 3.65, p);
      const flare = Math.sin(clamp01((y + 1.4) / 2.8) * Math.PI) * 0.85 + 0.3;
      return { y, x: lerp(0.12, 0.0, p), dirState: "up2", flare };
    }
    return { y: 3.65 + Math.sin((t - tPeak2) * 0.9) * 0.07, x: 0.0, dirState: "hold", flare: 0.52 };
  }

  function render(state, beats) {
    const t = state.time;
    const isHorizon = t >= beats.b4.start && t < beats.b5.start;

    orbitGroup.visible = !isHorizon;
    horizonGroup.visible = isHorizon;
    stars.rotation.z = t * 0.004;

    let sunMeta = { dirState: "idle", y: -3 };
    let cutawayOpen = 0;

    if (isHorizon) {
      camera.fov = 40;
      camera.updateProjectionMatrix();
      camera.position.set(0, -0.25, 6.2);
      camera.lookAt(0, 1.32, -18);

      sunMeta = evalDoubleSunrise(t, beats.b4);
      sunGroup.position.set(sunMeta.x, sunMeta.y, -24.0);
      solarTex.offset.x = (t * 0.022) % 1;
      solarTex.offset.y = 0;
      sunMesh.rotation.y = t * 0.09;

      const visLift = smoothstep(-2.8, 2.5, sunMeta.y);
      sunOuterCorona.scale.setScalar(9.8 + visLift * 2.8 + Math.sin(t * 2.2) * 0.32);
      sunOuterCorona.material.opacity = 0.45 + visLift * 0.42;
      sunInnerCorona.scale.setScalar(5.8 + visLift * 1.4);
      lensFlareStreak.material.opacity = clamp01(sunMeta.flare * 0.72);
      lensFlareStreak.scale.set(11.5 + visLift * 5.0, 1.15 + visLift * 0.5, 1);

      horizonSunLight.position.set(sunMeta.x * 0.5, Math.max(sunMeta.y, -0.6), -18);
      horizonSunLight.intensity = 1.2 + visLift * 3.8;
      horizonRimBack.position.set(sunMeta.x * 0.4, Math.max(sunMeta.y + 0.5, -0.8), -14);
      horizonRimBack.intensity = 16 + visLift * 46;
      horizonFill.intensity = 0.30 + visLift * 0.25;
    } else {
      camera.fov = 38;
      camera.updateProjectionMatrix();

      let camDist = 12.2;
      let lookY = -1.1;
      let lookX = 0.14;
      let camTheta = 0;
      let camPitch = 0.06;
      let planetRotY = t * 0.11;
      let hotBias = 0.5;
      let thermalOpacity = 0.16;
      let rimIntensity = 0.9;
      let polePingVis = 0;
      let polarPatchOpacity = 0;
      let sunDirX = -1.0;
      let sunDirZ = 0.25;
      let orangeHaloOp = 0.36;
      let cyanHaloOp = 0.38;

      if (t < beats.b2.start) {
        // BEAT 1: Hook snap zoom-in + crisp gap under top badge pill!
        const hookSnap = easeOutCubic(clamp01(t / 0.68));
        camDist = lerp(15.2, 12.25, hookSnap);
        lookY = lerp(-0.9, -1.02, hookSnap);
        camPitch = 0.12;
        planetRotY = 0.4 + t * 0.12;
        thermalOpacity = t < 1.5 ? lerp(0.55, 0.22, t / 1.5) : 0.20;
        rimIntensity = 1.1;
        polePingVis = smoothstep(0.9, 1.8, t);
        polarPatchOpacity = polePingVis * 0.65;
        orangeHaloOp = 0.44;
        cyanHaloOp = 0.46;
      } else if (t < beats.b3.start) {
        // BEAT 2: Clean breathing gap between 610°C SWING bar above and thermal bar below
        const p = clamp01((t - beats.b2.start) / Math.max(beats.b3.start - beats.b2.start, 1));
        camDist = 13.7;
        lookY = -0.34;

        if (p < 0.36) {
          const u = easeInOutCubic(p / 0.36);
          camTheta = lerp(-0.85, -0.35, u);
          hotBias = 0.78;
        } else if (p < 0.72) {
          const u = easeInOutCubic((p - 0.36) / 0.36);
          camTheta = lerp(-0.35, 0.85, u);
          hotBias = lerp(0.78, 0.22, u);
        } else {
          const u = easeInOutCubic((p - 0.72) / 0.28);
          camTheta = lerp(0.85, 0.0, u);
          hotBias = lerp(0.22, 0.5, u);
        }
        camPitch = 0.06;
        thermalOpacity = 0.30;
        rimIntensity = 1.15;
        sunDirX = -1.0;
        sunDirZ = 0.12;
        orangeHaloOp = 0.48;
        cyanHaloOp = 0.50;
      } else if (t < beats.b4.start) {
        // BEAT 3: North-pole tilt & zoom with subtle crater ice glints
        const p = clamp01((t - beats.b3.start) / Math.max(beats.b4.start - beats.b3.start, 1));
        const tiltIn = easeOutCubic(clamp01(p / 0.26));
        camDist = lerp(12.8, 10.6, tiltIn);
        camPitch = lerp(0.12, 0.72, tiltIn);
        lookY = lerp(-1.05, -0.82, tiltIn);
        planetRotY = 0.8 + t * 0.09;
        polePingVis = 0.88;
        polarPatchOpacity = 0.90;
        thermalOpacity = 0.10;
        rimIntensity = 0.88;
        hotBias = 0.32;
        orangeHaloOp = 0.26;
        cyanHaloOp = 0.58;
      } else if (t < beats.b6.start) {
        // BEAT 5: 90° rocky wedge swings cleanly OPEN to the right, exposing gleaming 85% iron cannonball core!
        const localT = t - beats.b5.start;
        const dur = Math.max(beats.b6.start - beats.b5.start, 1);
        const snap = easeOutCubic(clamp01(localT / 0.55));
        camDist = lerp(15.0, 14.3, snap);
        lookY = -1.04;
        lookX = 0.52;
        camTheta = lerp(-0.1, 0.02, smoothstep(0.0, 0.85, localT / dur));
        camPitch = 0.18;

        planetRotY = 0.0;
        const openStart = beats.b5.openStart ?? (beats.b5.start + 0.55);
        cutawayOpen = easeOutCubic(clamp01((t - openStart) / 1.25));
        thermalOpacity = 0.0;
        rimIntensity = 0.0;
        orangeHaloOp = 0.22;
        cyanHaloOp = 0.24;
      } else {
        // BEAT 6: Cutaway closes smoothly -> dramatic half-orange / half-cyan rim-lit silhouette with clear gap below prompt!
        const localT = t - beats.b6.start;
        const closeP = easeInOutCubic(clamp01(localT / 0.9));
        cutawayOpen = 1 - closeP;
        camDist = lerp(13.6, 13.3, closeP);
        lookY = lerp(-1.08, -0.32, closeP);
        lookX = lerp(0.42, 0.14, closeP);
        camTheta = 0.0;
        camPitch = lerp(0.18, 0.05, closeP);
        planetRotY = localT * 0.14;
        thermalOpacity = lerp(0.0, 0.26, closeP);
        rimIntensity = lerp(0.0, 1.48, closeP);
        hotBias = 0.5;
        orangeHaloOp = 0.52;
        cyanHaloOp = 0.54;
      }

      const cx = Math.sin(camTheta) * Math.cos(camPitch) * camDist;
      const cy = Math.sin(camPitch) * camDist;
      const cz = Math.cos(camTheta) * Math.cos(camPitch) * camDist;
      camera.position.set(cx, cy, cz);
      camera.lookAt(lookX, lookY, 0);

      const sunVec = new THREE.Vector3(sunDirX, 0.18, sunDirZ).normalize();
      solarLight.position.copy(sunVec).multiplyScalar(10);
      solarLight.intensity = t >= beats.b6.start ? 2.5 : (t >= beats.b5.start ? 2.8 : 4.0);
      cryoLight.intensity = t >= beats.b6.start ? 2.9 : (t >= beats.b5.start ? 2.1 : 2.3);
      orbitAmbient.intensity = t >= beats.b5.start && t < beats.b6.start ? 1.1 : 0.58;
      topRimLight.intensity = t >= beats.b5.start && t < beats.b6.start ? 2.6 : 1.25;
      coreKeyLight.intensity = t >= beats.b5.start && t < beats.b6.start ? 36 * cutawayOpen : 0;

      planetPivot.rotation.y = planetRotY;
      const showCutaway = cutawayOpen > 0.002;
      wholeSphere.visible = !showCutaway;
      cutawayGroup.visible = showCutaway;
      if (showCutaway) {
        // Swing the front-right rocky slice cleanly OPEN away to the right (+X)
        // exposing the entire gleaming 85% iron cannonball core and flat +X rock edge!
        wedgeShell.position.set(cutawayOpen * 1.56, cutawayOpen * 0.12, -cutawayOpen * 0.48);
        wedgeShell.rotation.y = cutawayOpen * 0.56;
        wedgeShell.rotation.z = -cutawayOpen * 0.08;
      }

      rimShell.visible = !showCutaway && rimIntensity > 0.01;
      rimShell.material.uniforms.uSunDir.value.copy(sunVec);
      rimShell.material.uniforms.uIntensity.value = rimIntensity;
      rimShell.material.uniforms.uHotBias.value = hotBias;

      thermalWash.material.uniforms.uSunDir.value.copy(sunVec);
      thermalWash.material.uniforms.uOpacity.value = thermalOpacity;
      thermalWash.visible = !showCutaway && thermalOpacity > 0.01;

      heroOrangeHalo.material.opacity = orangeHaloOp;
      heroCyanHalo.material.opacity = cyanHaloOp;

      poleIceGroup.visible = polePingVis > 0.01 && !showCutaway;
      if (poleIceGroup.visible) {
        const pulse = 0.78 + 0.22 * Math.sin(t * 4.5);
        poleGlowSprite.material.opacity = polePingVis * (0.65 + 0.28 * pulse);
        poleGlowSprite.scale.set(0.95 * (0.9 + 0.18 * pulse), 0.62 * (0.9 + 0.18 * pulse), 1);
        poleDot.material.opacity = polePingVis;

        for (let i = 0; i < pingRings.length; i += 1) {
          const cycle = ((t * 0.85 + i * 0.5) % 1);
          const sc = 0.65 + easeOutCubic(cycle) * 2.4;
          pingRings[i].scale.setScalar(sc);
          pingRings[i].material.opacity = polePingVis * (1 - cycle) * 0.68;
        }
      }

      polarPatches.visible = polarPatchOpacity > 0.01 && !showCutaway;
      polarPatches.children.forEach((m) => {
        m.material.opacity = polarPatchOpacity * 0.72;
      });
    }

    renderer.render(scene, camera);

    const centerPx = projectToPx(new THREE.Vector3(0, 0, 0));
    const northPx = projectToPx(new THREE.Vector3(0, R, 0));
    const southPx = projectToPx(new THREE.Vector3(0, -R, 0));
    const leftPx = projectToPx(new THREE.Vector3(-R, 0, 0));
    const rightPx = projectToPx(new THREE.Vector3(R, 0, 0));
    const coreLeftPx = projectToPx(new THREE.Vector3(-CORE_R, 0, 0));
    const coreRightPx = projectToPx(new THREE.Vector3(CORE_R, 0, 0));

    return {
      isHorizon,
      sunMeta,
      cutawayOpen,
      proj: {
        center: centerPx,
        north: northPx,
        south: southPx,
        left: leftPx,
        right: rightPx,
        coreLeft: coreLeftPx,
        coreRight: coreRightPx,
        radiusPx: Math.max(Math.abs(southPx.y - northPx.y) * 0.5, 40),
      },
    };
  }

  return {
    render,
    dispose() {
      mercuryTex.albedoMap.dispose();
      mercuryTex.bumpMap.dispose();
      mercuryTex.roughnessMap.dispose();
      ironTex.albedoMap.dispose();
      ironTex.bumpMap.dispose();
      solarTex.dispose();
      orangeGlowTex.dispose();
      whiteSunGlowTex.dispose();
      cyanGlowTex.dispose();
      flareStreakTex.dispose();
      renderer.dispose();
    },
  };
}
