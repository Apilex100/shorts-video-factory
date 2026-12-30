/**
 * Deterministic Stylized Cartoon-3D / Kurzgesagt-Inspired Three.js Mercury Scene (1080x1920).
 *
 * Pure function of timeline time `t` and beat timestamps:
 *   1. Hook: Bouncy toon-3D Mercury pop-in, tangerine/mint split lighting, cartoon wobble on "glitch",
 *      and sparkling north-pole ice crystal anchor projection
 *   2. Temp Swing: Upbeat spin from sunny tangerine day side across terminator to icy mint-cyan night side
 *   3. Polar Ice: Playful tilt-up and zoom into north pole cyan crater ice glints
 *   4. Double Sunrise: Steady low-angle stylized bumpy cartoon crater horizon view where a huge
 *      cheerful concentric Sun climbs high, freezes with a cartoon bounce, slides backward below
 *      the ridge, and pops right back up a second time
 *   5. Core Cutaway: Clean 90° front-right wedge slides out with spring overshoot revealing the
 *      bright stylized metallic silver/blue-gray 85% iron cannonball core + white cartoon shine
 *   6. Outro: Wedge snaps shut smoothly with a playful bounce & dual tangerine/cyan rim glow
 *
 * Strictly zero requestAnimationFrame, Date.now(), THREE.Clock, or Math.random().
 */
import * as THREE from "three";
import {
  clamp01,
  createSeededRandom,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  lerp,
  smoothstep,
} from "./clock.js";
import {
  createCartoonSunTexture,
  createRadialGlowTexture,
  createShellCapTexture,
  createSparkleTexture,
  createToonGradientMap,
  createToonIronCoreTexture,
  createToonMercuryTexture,
} from "./textures.js";

/**
 * Helper to create a spherical coordinate vector matching Three.js SphereGeometry azimuth:
 *   x = -r * cos(phi) * sin(theta), y = r * cos(theta), z = r * sin(phi) * sin(theta)
 */
function spherePoint(r, phi, theta) {
  const sinT = Math.sin(theta);
  return new THREE.Vector3(-r * Math.cos(phi) * sinT, r * Math.cos(theta), r * Math.sin(phi) * sinT);
}

/**
 * Creates a thick cartoon inverted-hull outline mesh in deep cosmic indigo.
 */
function createInkOutline(geometry, colorHex = 0x16133a, scaleFactor = 1.045) {
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.BackSide,
  });
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.scale.setScalar(scaleFactor);
  return mesh;
}

/**
 * Builds an annular flat cap mesh connecting innerR to outerR along meridian `phi`.
 */
function createShellCutCap(innerR, outerR, phi, material, radialSegments = 48) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= radialSegments; i += 1) {
    const t = i / radialSegments;
    const theta = t * Math.PI;
    const pIn = spherePoint(innerR, phi, theta);
    const pOut = spherePoint(outerR, phi, theta);

    positions.push(pIn.x, pIn.y, pIn.z, pOut.x, pOut.y, pOut.z);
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
 * Thick graphic cream/indigo outline seam arc along meridian `phi`.
 */
function createSeamArc(r, phi, colorHex, thickness = 0.022, segments = 48) {
  const pts = [];
  for (let i = 0; i <= segments; i += 1) {
    pts.push(spherePoint(r, phi, (i / segments) * Math.PI));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, segments, thickness, 8, false);
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colorHex }));
}

/**
 * Creates a sculpted chunky 3D crater collar mesh oriented radially at (phi, theta).
 */
function create3DCraterCollar(surfaceR, phi, theta, radius, tube, mat, outlineMat) {
  const group = new THREE.Group();
  const pos = spherePoint(surfaceR - tube * 0.28, phi, theta);
  const normal = pos.clone().normalize();
  group.position.copy(pos);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);

  const torusGeo = new THREE.TorusGeometry(radius, tube, 10, 22);
  torusGeo.scale(1, 1, 0.72);
  const collar = new THREE.Mesh(torusGeo, mat);
  group.add(collar);

  const outGeo = new THREE.TorusGeometry(radius, tube * 1.38, 8, 22);
  outGeo.scale(1, 1, 0.65);
  const out = new THREE.Mesh(outGeo, outlineMat);
  out.position.z = -tube * 0.15;
  group.add(out);

  return group;
}

/**
 * Builds a thick curved rocky shell sector with colorful cartoon cross-section caps.
 */
function createRockyShellSector(innerR, outerR, phiStart, phiLength, outerMat, innerMat, capMat) {
  const group = new THREE.Group();
  const wSegs = Math.max(20, Math.round((phiLength / (Math.PI * 2)) * 84));
  const hSegs = 52;

  const outerGeo = new THREE.SphereGeometry(outerR, wSegs, hSegs, phiStart, phiLength, 0, Math.PI);
  group.add(new THREE.Mesh(outerGeo, outerMat));

  // Chunky indigo cartoon silhouette outline on outer shell sector
  const outlineGeo = new THREE.SphereGeometry(outerR * 1.042, wSegs, hSegs, phiStart, phiLength, 0, Math.PI);
  const outlineMat = new THREE.MeshBasicMaterial({ color: 0x16133a, side: THREE.BackSide });
  group.add(new THREE.Mesh(outlineGeo, outlineMat));

  const innerGeo = new THREE.SphereGeometry(innerR, wSegs, hSegs, phiStart, phiLength, 0, Math.PI);
  group.add(new THREE.Mesh(innerGeo, innerMat));

  group.add(createShellCutCap(innerR, outerR, phiStart, capMat, hSegs));
  group.add(createShellCutCap(innerR, outerR, phiStart + phiLength, capMat, hSegs));

  // Bright playful coral-yellow inner rim & warm cream outer rim along cut edges
  group.add(createSeamArc(innerR + 0.012, phiStart, 0xffd60a, 0.022, hSegs));
  group.add(createSeamArc(innerR + 0.012, phiStart + phiLength, 0xffd60a, 0.022, hSegs));
  group.add(createSeamArc(outerR + 0.008, phiStart, 0xfffdf7, 0.022, hSegs));
  group.add(createSeamArc(outerR + 0.008, phiStart + phiLength, 0xfffdf7, 0.022, hSegs));

  return group;
}

/**
 * Generates deterministic twinkling 4-point cartoon sparkles and pastel star dots.
 */
function createCartoonStarfield(seed, sparkleTexList) {
  const rand = createSeededRandom(seed);
  const group = new THREE.Group();

  // Soft round pastel bokeh star dots
  const dotCount = 190;
  const dotPos = new Float32Array(dotCount * 3);
  const dotCol = new Float32Array(dotCount * 3);
  const palette = [
    new THREE.Color(0xfffdf7),
    new THREE.Color(0xffd60a),
    new THREE.Color(0x00f5d4),
    new THREE.Color(0xc4b5fd),
    new THREE.Color(0xff9eb5),
  ];

  for (let i = 0; i < dotCount; i += 1) {
    dotPos[i * 3] = (rand() - 0.5) * 18;
    dotPos[i * 3 + 1] = (rand() - 0.5) * 26;
    dotPos[i * 3 + 2] = -7 - rand() * 18;
    const c = palette[Math.floor(rand() * palette.length)];
    dotCol[i * 3] = c.r;
    dotCol[i * 3 + 1] = c.g;
    dotCol[i * 3 + 2] = c.b;
  }
  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute("position", new THREE.BufferAttribute(dotPos, 3));
  dotGeo.setAttribute("color", new THREE.BufferAttribute(dotCol, 3));
  const dotMat = new THREE.PointsMaterial({
    size: 0.14,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    sizeAttenuation: true,
  });
  group.add(new THREE.Points(dotGeo, dotMat));

  // Hero twinkling 4-point sparkle sprites
  const sparkles = [];
  for (let i = 0; i < 34; i += 1) {
    const tex = sparkleTexList[i % sparkleTexList.length];
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    const x = (rand() - 0.5) * 11.5;
    const y = (rand() - 0.5) * 17.5;
    const z = -6.0 - rand() * 10.0;
    sp.position.set(x, y, z);
    const baseScale = 0.22 + rand() * 0.34;
    sp.scale.setScalar(baseScale);
    group.add(sp);
    sparkles.push({
      sprite: sp,
      baseScale,
      speed: 1.4 + rand() * 2.2,
      phase: rand() * Math.PI * 2,
      driftY: y,
      driftAmp: 0.08 + rand() * 0.14,
    });
  }

  // Tiny floating decorative space rings
  const ringColors = [0x00f5d4, 0xffd60a, 0xff4d6d, 0xa78bfa];
  const floatRings = [];
  for (let i = 0; i < 8; i += 1) {
    const rg = new THREE.Mesh(
      new THREE.TorusGeometry(0.16 + rand() * 0.12, 0.032, 8, 24),
      new THREE.MeshBasicMaterial({
        color: ringColors[i % ringColors.length],
        transparent: true,
        opacity: 0.55,
      }),
    );
    const rx = (i % 2 === 0 ? -1 : 1) * (2.3 + rand() * 2.0);
    const ry = -4.2 + rand() * 8.6;
    const rz = -5.5 - rand() * 5.0;
    rg.position.set(rx, ry, rz);
    group.add(rg);
    floatRings.push({
      mesh: rg,
      baseY: ry,
      phase: rand() * Math.PI * 2,
      rotSpeed: (rand() > 0.5 ? 1 : -1) * (0.4 + rand() * 0.5),
    });
  }

  return { group, sparkles, floatRings };
}

/**
 * Creates a stylized thermal split Fresnel rim shell (tangerine left, electric mint-cyan right).
 */
function createCartoonRimShell(radius) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uIntensity: { value: 0.8 },
      uWipeSplit: { value: 0.5 },
      uWarmColor: { value: new THREE.Color(0xff7a00) },
      uCoolColor: { value: new THREE.Color(0x00f5d4) },
    },
    vertexShader: `
      varying vec3 vNormalWorld;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = normalize(position);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormalWorld = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      uniform float uWipeSplit;
      uniform vec3 uWarmColor;
      uniform vec3 uCoolColor;
      varying vec3 vNormalWorld;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        float fres = 1.0 - max(0.0, dot(normalize(vNormalWorld), normalize(vViewPos)));
        float rim = smoothstep(0.45, 0.85, fres);
        float sideMix = smoothstep(-0.22, 0.22, vNormalWorld.x + (0.5 - uWipeSplit) * 1.4);
        vec3 col = mix(uWarmColor, uCoolColor, sideMix);
        gl_FragColor = vec4(col, rim * uIntensity);
      }
    `,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), mat);
}

/**
 * Builds the vibrant stylized cartoon-3D crater horizon landscape for Beat 4 (Double Sunrise).
 */
function createCartoonHorizonTerrain(seed, gradientMap) {
  const rand = createSeededRandom(seed);
  const group = new THREE.Group();

  // Foreground smooth rounded indigo-plum crater basin
  const fgGeo = new THREE.PlaneGeometry(30, 16, 72, 42);
  fgGeo.rotateX(-Math.PI / 2);

  const craters = [
    { x: -2.4, z: -5.2, r: 1.5, d: 0.34 },
    { x: 1.8, z: -6.8, r: 1.8, d: 0.40 },
    { x: -0.6, z: -9.5, r: 1.2, d: 0.24 },
    { x: -4.2, z: -10.5, r: 2.1, d: 0.45 },
    { x: 3.6, z: -11.0, r: 1.9, d: 0.38 },
  ];

  const pos = fgGeo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i) - 8.5;
    pos.setZ(i, z);

    const hills =
      Math.sin(x * 0.42 + z * 0.22) * 0.28 +
      Math.cos(x * 0.9 - z * 0.35) * 0.14;
    const edgeLift = smoothstep(2.0, 9.5, Math.abs(x)) * 1.15;
    let y = -2.25 + edgeLift * smoothstep(-2.0, -13.0, z) + hills;

    for (let k = 0; k < craters.length; k += 1) {
      const c = craters[k];
      const dist = Math.hypot(x - c.x, z - c.z) / c.r;
      if (dist < 0.8) {
        y -= c.d * (1 - (dist / 0.8) * (dist / 0.8));
      } else if (dist < 1.22) {
        y += c.d * 0.48 * Math.sin(((dist - 0.8) / 0.42) * Math.PI);
      }
    }
    if (z < -14.8) {
      y -= smoothstep(-14.8, -16.5, z) * 1.2;
    }
    pos.setY(i, y);
  }
  fgGeo.computeVertexNormals();

  const fgMat = new THREE.MeshToonMaterial({
    color: 0x5c4b8a,
    gradientMap,
  });
  group.add(new THREE.Mesh(fgGeo, fgMat));

  // Decorative chunky rounded cartoon boulders on left & right foreground ridges
  const rockMat = new THREE.MeshToonMaterial({ color: 0x7a65ad, gradientMap });
  const rockOutMat = new THREE.MeshBasicMaterial({ color: 0x16133a, side: THREE.BackSide });
  const boulders = [
    { x: -3.2, y: -2.05, z: -6.8, s: 0.48 },
    { x: -2.55, y: -2.18, z: -6.3, s: 0.28 },
    { x: 2.65, y: -2.05, z: -7.5, s: 0.56 },
    { x: 3.35, y: -2.15, z: -8.2, s: 0.34 },
    { x: -1.8, y: -2.28, z: -4.8, s: 0.22 },
  ];
  for (let i = 0; i < boulders.length; i += 1) {
    const b = boulders[i];
    const geo = new THREE.DodecahedronGeometry(b.s, 1);
    geo.scale(1.18, 0.72, 0.95);
    const mesh = new THREE.Mesh(geo, rockMat);
    mesh.position.set(b.x, b.y, b.z);
    mesh.rotation.set(rand() * 0.5, rand() * Math.PI, rand() * 0.4);
    const out = new THREE.Mesh(geo, rockOutMat);
    out.scale.setScalar(1.09);
    mesh.add(out);
    group.add(mesh);
  }

  // Midground scalloped cartoon mountain ridge with crisp sunny tangerine top rim
  const midPts = 96;
  const midShape = new THREE.Shape();
  midShape.moveTo(-16, -7);
  for (let i = 0; i <= midPts; i += 1) {
    const x = -16 + (i / midPts) * 32;
    const saddle = smoothstep(0.9, 5.8, Math.abs(x)) * 2.05;
    const bumps =
      Math.abs(Math.sin(x * 0.62 + 0.5)) * 0.42 +
      Math.sin(x * 1.45 - 0.3) * 0.18 +
      Math.cos(x * 2.6 + 0.8) * 0.08;
    const y = -1.65 + saddle + bumps;
    midShape.lineTo(x, y);
  }
  midShape.lineTo(16, -7);
  midShape.closePath();

  const midGeo = new THREE.ShapeGeometry(midShape);
  const midMesh = new THREE.Mesh(midGeo, new THREE.MeshBasicMaterial({ color: 0x3b2f6c }));
  midMesh.position.set(0, 0, -15.5);
  group.add(midMesh);

  // Far silhouette ridge dipping cleanly in center so Sun hides completely behind it!
  const farPts = 110;
  const farShape = new THREE.Shape();
  farShape.moveTo(-18, -8);
  const rimPts3D = [];
  for (let i = 0; i <= farPts; i += 1) {
    const x = -18 + (i / farPts) * 36;
    const saddle = smoothstep(1.1, 6.2, Math.abs(x)) * 2.35;
    const bumps =
      Math.abs(Math.sin(x * 0.72 + 0.2)) * 0.34 +
      Math.sin(x * 1.7 - 0.6) * 0.16;
    const y = -0.82 + saddle + bumps;
    farShape.lineTo(x, y);
    rimPts3D.push(new THREE.Vector3(x, y + 0.03, -17.3));
  }
  farShape.lineTo(18, -8);
  farShape.closePath();

  const farMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(farShape),
    new THREE.MeshBasicMaterial({ color: 0x2a2155 }),
  );
  farMesh.position.set(0, 0, -17.4);
  group.add(farMesh);

  // Crisp glowing tangerine-yellow horizon rim outline tracing the crater ridge
  const rimCurve = new THREE.CatmullRomCurve3(rimPts3D);
  const rimTube = new THREE.Mesh(
    new THREE.TubeGeometry(rimCurve, 100, 0.075, 6, false),
    new THREE.MeshBasicMaterial({ color: 0xffa94d }),
  );
  group.add(rimTube);

  return group;
}

export function createMercuryScene(canvas, { width = 1080, height = 1920, seed = 2026 } = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
  // Shift viewport right by +40px so world origin projects dead-center inside 9:16 safe zone (x=500px)!
  camera.setViewOffset(width, height, 40, 0, width, height);
  camera.position.set(0, 0, 8.8);
  camera.lookAt(0, 0, 0);

  // Procedural offline assets
  const toonGrad4 = createToonGradientMap([84, 152, 212, 255]);
  const toonGrad3 = createToonGradientMap([96, 178, 255]);
  const mercuryTex = createToonMercuryTexture(seed);
  const ironTex = createToonIronCoreTexture(seed + 77);
  const shellCapTex = createShellCapTexture();
  const sunTex = createCartoonSunTexture();

  const orangeGlowTex = createRadialGlowTexture(
    "rgba(255, 169, 77, 0.92)",
    "rgba(255, 122, 0, 0.42)",
    "rgba(255, 122, 0, 0)",
  );
  const cyanGlowTex = createRadialGlowTexture(
    "rgba(167, 243, 236, 0.95)",
    "rgba(0, 245, 212, 0.44)",
    "rgba(0, 245, 212, 0)",
  );
  const yellowGlowTex = createRadialGlowTexture(
    "rgba(255, 243, 176, 0.95)",
    "rgba(255, 214, 10, 0.45)",
    "rgba(255, 122, 0, 0)",
  );

  const sparkleTextures = [
    createSparkleTexture("#FFFDF7"),
    createSparkleTexture("#FFD60A"),
    createSparkleTexture("#00F5D4"),
    createSparkleTexture("#FF4D6D"),
  ];

  // Twinkling cosmic starfield + floating pastel rings
  const starfield = createCartoonStarfield(seed + 101, sparkleTextures);
  scene.add(starfield.group);

  // =========================================================
  // GROUP A: ORBIT / HERO TOON-3D MERCURY (Beats 1, 2, 3, 5, 6)
  // =========================================================
  const orbitGroup = new THREE.Group();
  scene.add(orbitGroup);

  const ambientLight = new THREE.AmbientLight(0xd8ccf5, 1.05);
  orbitGroup.add(ambientLight);

  const solarLight = new THREE.DirectionalLight(0xffb36b, 2.25);
  solarLight.position.set(-7.5, 2.8, 5.2);
  orbitGroup.add(solarLight);

  const cryoLight = new THREE.DirectionalLight(0x5efce8, 1.65);
  cryoLight.position.set(7.5, 1.0, 2.8);
  orbitGroup.add(cryoLight);

  const topKeyLight = new THREE.DirectionalLight(0xfffdf7, 0.85);
  topKeyLight.position.set(0.5, 6.5, 6.5);
  orbitGroup.add(topKeyLight);

  const R = 1.62;
  const CORE_R = R * 0.85; // Exact 85% radius!

  const planetPivot = new THREE.Group();
  orbitGroup.add(planetPivot);

  const mercuryToonMat = new THREE.MeshToonMaterial({
    map: mercuryTex,
    gradientMap: toonGrad4,
  });

  // Whole hero sphere + crisp indigo ink outline
  const wholeGroup = new THREE.Group();
  const wholeSphereGeo = new THREE.SphereGeometry(R, 72, 54);
  wholeGroup.add(new THREE.Mesh(wholeSphereGeo, mercuryToonMat));
  wholeGroup.add(createInkOutline(wholeSphereGeo, 0x16133a, 1.044));

  planetPivot.add(wholeGroup);

  // =========================================================
  // CUTAWAY ASSEMBLY (Beat 5: 85% Iron Cannonball + 400 km Shell)
  // Front-right 90° cavity spans phi = 0.48π (+Z front) .. 1.00π (+X right).
  // =========================================================
  const cutawayGroup = new THREE.Group();
  cutawayGroup.visible = false;
  planetPivot.add(cutawayGroup);

  const ironCoreGeo = new THREE.SphereGeometry(CORE_R, 64, 48);
  const ironCoreMat = new THREE.MeshToonMaterial({
    map: ironTex,
    gradientMap: toonGrad4,
  });
  const ironCoreMesh = new THREE.Mesh(ironCoreGeo, ironCoreMat);
  cutawayGroup.add(ironCoreMesh);
  cutawayGroup.add(createInkOutline(ironCoreGeo, 0x16133a, 1.036));

  // Playful white cartoon shiny crescent specular highlight on the exposed cannonball core!
  const shineCurve = new THREE.Mesh(
    new THREE.SphereGeometry(CORE_R + 0.014, 24, 16, Math.PI * 0.62, Math.PI * 0.16, Math.PI * 0.24, Math.PI * 0.14),
    new THREE.MeshBasicMaterial({ color: 0xfffdf7, transparent: true, opacity: 0.90 }),
  );
  cutawayGroup.add(shineCurve);

  const shineDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfffdf7, transparent: true, opacity: 0.92 }),
  );
  shineDot.position.copy(spherePoint(CORE_R + 0.01, Math.PI * 0.66, Math.PI * 0.44));
  shineDot.scale.set(1.0, 1.0, 0.35);
  shineDot.lookAt(0, 0, 0);
  cutawayGroup.add(shineDot);

  // Thin equator graphic belt ring on core for immediate spherical scale read
  const coreEqBand = new THREE.Mesh(
    new THREE.TorusGeometry(CORE_R + 0.008, 0.018, 8, 72),
    new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.45 }),
  );
  coreEqBand.rotation.x = Math.PI / 2;
  cutawayGroup.add(coreEqBand);

  const shellInnerMat = new THREE.MeshBasicMaterial({
    color: 0xff4d6d,
    side: THREE.BackSide,
  });
  const shellCapMat = new THREE.MeshBasicMaterial({
    map: shellCapTex,
    side: THREE.DoubleSide,
  });

  const WEDGE_START = Math.PI * 0.48;
  const WEDGE_LEN = Math.PI * 0.52;
  const mainShell = createRockyShellSector(
    CORE_R + 0.02,
    R,
    WEDGE_START + WEDGE_LEN,
    Math.PI * 2 - WEDGE_LEN,
    mercuryToonMat,
    shellInnerMat,
    shellCapMat,
  );
  const wedgeShell = createRockyShellSector(
    CORE_R + 0.02,
    R,
    WEDGE_START,
    WEDGE_LEN,
    mercuryToonMat,
    shellInnerMat,
    shellCapMat,
  );

  cutawayGroup.add(mainShell);
  cutawayGroup.add(wedgeShell);

  // Stylized dual-color rim halo & floating back glows
  const rimShell = createCartoonRimShell(R * 1.07);
  orbitGroup.add(rimShell);

  const heroOrangeHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: orangeGlowTex,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  heroOrangeHalo.position.set(-1.55, 0.15, -2.5);
  heroOrangeHalo.scale.set(6.4, 6.4, 1);
  orbitGroup.add(heroOrangeHalo);

  const heroCyanHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: cyanGlowTex,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  heroCyanHalo.position.set(1.55, 0.25, -2.5);
  heroCyanHalo.scale.set(5.8, 5.8, 1);
  orbitGroup.add(heroCyanHalo);

  // North-pole glowing icy mint sparkle glints (visible on tilt-up & Beat 1)
  const poleIceGroup = new THREE.Group();
  poleIceGroup.position.set(0, R + 0.04, 0);
  orbitGroup.add(poleIceGroup);

  const poleGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: cyanGlowTex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  poleGlow.scale.set(1.3, 0.9, 1);
  poleIceGroup.add(poleGlow);

  const poleRing = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.25, 36),
    new THREE.MeshBasicMaterial({
      color: 0x00f5d4,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  poleRing.rotation.x = -Math.PI / 2;
  poleIceGroup.add(poleRing);

  // =========================================================
  // GROUP B: DOUBLE SUNRISE HORIZON VIEW (Beat 4)
  // =========================================================
  const horizonGroup = new THREE.Group();
  horizonGroup.visible = false;
  scene.add(horizonGroup);

  const horizonTerrain = createCartoonHorizonTerrain(seed + 404, toonGrad3);
  horizonGroup.add(horizonTerrain);

  const horizonAmbient = new THREE.AmbientLight(0xb8a8ea, 1.05);
  horizonGroup.add(horizonAmbient);

  const horizonSunDir = new THREE.DirectionalLight(0xffa94d, 2.2);
  horizonSunDir.position.set(0, 2.8, -12);
  horizonGroup.add(horizonSunDir);

  // Cheerful giant stylized cartoon Sun behind the jagged ridge (z = -21)
  const sunGroup = new THREE.Group();
  horizonGroup.add(sunGroup);

  const sunDisc = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: sunTex,
      transparent: true,
      depthWrite: false,
    }),
  );
  sunDisc.scale.set(4.5, 4.5, 1);
  sunGroup.add(sunDisc);

  const sunAura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: yellowGlowTex,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  sunAura.position.z = -0.3;
  sunAura.scale.set(11.5, 11.5, 1);
  sunGroup.add(sunAura);

  // Stylized concentric animated light rings radiating from the cartoon Sun!
  const sunRings = [];
  const sunRingSpecs = [
    { inner: 2.38, outer: 2.52, color: 0xffd60a, opacity: 0.55 },
    { inner: 2.95, outer: 3.12, color: 0xff7a00, opacity: 0.40 },
    { inner: 3.60, outer: 3.74, color: 0xffd60a, opacity: 0.26 },
  ];
  for (let i = 0; i < sunRingSpecs.length; i += 1) {
    const sr = sunRingSpecs[i];
    const m = new THREE.Mesh(
      new THREE.RingGeometry(sr.inner, sr.outer, 64),
      new THREE.MeshBasicMaterial({
        color: sr.color,
        transparent: true,
        opacity: sr.opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    m.position.z = -0.15;
    sunGroup.add(m);
    sunRings.push({ mesh: m, baseOpacity: sr.opacity, phase: i * 1.15 });
  }

  // Reusable projection helper
  const tmpVec = new THREE.Vector3();
  function projectToScreen(v) {
    tmpVec.copy(v).project(camera);
    return {
      x: (tmpVec.x * 0.5 + 0.5) * width,
      y: (-tmpVec.y * 0.5 + 0.5) * height,
    };
  }

  /**
   * Computes exact Double Sunrise vertical path synced to the narration beats:
   *   climb1 -> stops dead (bounce!) -> slides backward below ridge -> climbs 2nd time!
   */
  function evaluateDoubleSunrise(t, b4) {
    const hiddenY = -6.4;
    const peakY = 1.80;
    const dipY = -3.35;

    let y = hiddenY;
    let squashX = 1.0;
    let squashY = 1.0;
    let dirState = "idle";

    if (t < b4.sunActionStart) {
      y = hiddenY;
    } else if (t < b4.climb1Start) {
      // Gentle warm horizon peek during "Stand in the right spot..."
      const p = smoothstep(b4.sunActionStart, b4.climb1Start, t);
      y = lerp(hiddenY, -1.65, p);
      dirState = "up1";
    } else if (t < b4.climb1End) {
      // First big rise: "The Sun climbs up,"
      const p = easeOutBack(clamp01((t - b4.climb1Start) / (b4.climb1End - b4.climb1Start)), 0.7);
      y = lerp(-1.65, peakY, p);
      dirState = "up1";
    } else if (t < b4.pauseEnd) {
      // Freezes dead in sky with playful cartoon squash-bounce: "stops dead in the sky,"
      const p = clamp01((t - b4.climb1End) / Math.max(b4.pauseEnd - b4.climb1End, 0.01));
      const wobble = Math.sin(p * Math.PI * 5) * Math.exp(-p * 3.8);
      y = peakY + wobble * 0.14;
      squashX = 1.0 + wobble * 0.14;
      squashY = 1.0 - wobble * 0.12;
      dirState = "pause";
    } else if (t < b4.reverseEnd) {
      // Slides backward below horizon: "slides backward,"
      const p = easeInOutCubic(clamp01((t - b4.pauseEnd) / (b4.reverseEnd - b4.pauseEnd)));
      y = lerp(peakY, dipY, p);
      dirState = "down";
    } else if (t < b4.climb2End) {
      // Rises proudly a second time: "and rises a second time."
      const p = easeOutBack(clamp01((t - b4.reverseEnd) / (b4.climb2End - b4.reverseEnd)), 1.25);
      y = lerp(dipY, peakY + 0.18, p);
      dirState = "up2";
    } else {
      y = peakY + 0.18 + Math.sin((t - b4.climb2End) * 3.0) * 0.08;
      dirState = "hold";
    }

    // Slight gentle sideways arc for extra celestial charm
    const arcX = Math.sin(smoothstep(b4.climb1Start, b4.climb2End, t) * Math.PI) * 0.45 - 0.15;
    return { x: arcX, y, squashX, squashY, dirState };
  }

  function render(state, beats) {
    const t = state.time;

    // Gentle deterministic twinkling & floating across starfield
    for (let i = 0; i < starfield.sparkles.length; i += 1) {
      const sp = starfield.sparkles[i];
      const twinkle = 0.55 + 0.45 * Math.sin(t * sp.speed + sp.phase);
      sp.sprite.scale.setScalar(sp.baseScale * (0.72 + twinkle * 0.55));
      sp.sprite.material.opacity = 0.45 + twinkle * 0.55;
      sp.sprite.position.y = sp.driftY + Math.sin(t * 0.8 + sp.phase) * sp.driftAmp;
    }
    for (let i = 0; i < starfield.floatRings.length; i += 1) {
      const fr = starfield.floatRings[i];
      fr.mesh.position.y = fr.baseY + Math.sin(t * 0.7 + fr.phase) * 0.18;
      fr.mesh.rotation.x = t * fr.rotSpeed;
      fr.mesh.rotation.y = t * fr.rotSpeed * 0.7;
    }

    const inB4 = t >= beats.b4.start && t < beats.b5.start;
    orbitGroup.visible = !inB4;
    horizonGroup.visible = inB4;

    let cutawayOpen = 0;
    let sunMeta = { dirState: "idle", y: -3 };

    if (!inB4) {
      // Camera default position frames Mercury in upper-middle safe zone (y = 240..980px!)
      // Visible vertical span at z=0 with fov=36 is ~0.6498 * camZ (pxPerUnit = 2954.6 / camZ).
      let camX = 0;
      let camY = -1.6;
      let camZ = 16.0;
      let lookY = -1.6;

      let pScale = 1.0;
      let pScaleX = 1.0;
      let pScaleY = 1.0;
      let pRotX = 0.08;
      let pRotY = -0.4;
      let pRotZ = 0;

      let warmGlowOp = 0.55;
      let coolGlowOp = 0.55;
      let rimInt = 0.78;
      let rimSplit = 0.5;
      let poleGlowOp = 0.0;

      let solarInt = 2.25;
      let cryoInt = 1.65;
      let solarPos = [-7.5, 2.8, 5.2];
      let cryoPos = [7.5, 1.0, 2.8];

      // ----- BEAT 1: HOOK & HERO -----
      // Diameter ~590px centered near screen (500, 620)
      if (t < beats.b2.start) {
        const pop = easeOutBack(clamp01(t / 0.62), 1.85);
        pScale = Math.max(0.01, lerp(0.28, 1.0, pop));
        pRotY = -0.35 + t * 0.42;
        pRotX = 0.14;
        const bob = Math.sin(t * 2.2) * 0.09;
        camX = 0;
        camZ = 16.2;
        camY = -1.82 + bob;
        lookY = -1.82 + bob;

        // Playful cartoon wobble + squash-and-stretch on "glitch"!
        const gDt = t - beats.b1.glitchTime;
        if (gDt >= 0 && gDt < 0.58) {
          const gp = gDt / 0.58;
          const decay = Math.exp(-gp * 5.2);
          const osc = Math.sin(gp * Math.PI * 5.5);
          pRotZ = osc * decay * 0.24;
          pScaleX = 1.0 + osc * decay * 0.16;
          pScaleY = 1.0 - osc * decay * 0.13;
        }

        poleGlowOp = smoothstep(beats.b1.icePop - 0.1, beats.b1.icePop + 0.35, t) * 0.92;
        warmGlowOp = 0.68;
        coolGlowOp = 0.68;
        rimInt = 0.95;
      }

      // ----- BEAT 2: TEMPERATURE SWING -----
      // Diameter ~520px shifted slightly right to screen (595, 810) beside left thermometer
      else if (t < beats.b3.start) {
        const b2p = clamp01((t - beats.b2.start) / (beats.b3.start - beats.b2.start));
        const nightMix = easeInOutCubic(smoothstep(beats.b2.nightPanStart - 0.3, beats.b2.nightPop + 0.4, t));

        camZ = 18.2;
        camY = -0.92;
        lookY = -0.92;
        camX = -0.58;

        pRotY = lerp(-0.2, 2.35, nightMix) + Math.sin(b2p * Math.PI * 2) * 0.12;
        pRotX = 0.12;
        pScale = 1.0;

        solarInt = lerp(2.85, 0.45, nightMix);
        cryoInt = lerp(0.85, 2.85, nightMix);
        warmGlowOp = lerp(0.85, 0.16, nightMix);
        coolGlowOp = lerp(0.22, 0.88, nightMix);
        rimSplit = lerp(0.18, 0.84, nightMix);
        rimInt = 0.95;
        solarPos = [-8.2, 2.5, 4.8];
        cryoPos = [7.6, 1.8, 5.2];
      }

      // ----- BEAT 3: 0.03° TILT & POLAR CRATER ICE -----
      // Tilt up toward north pole centered near screen (500, 610)
      else if (t < beats.b4.start) {
        const enter = easeOutCubic(clamp01((t - beats.b3.start) / 0.95));
        const zoomOut = smoothstep(beats.b3.craterShow - 0.45, beats.b3.craterShow + 0.15, t);
        camX = lerp(-0.58, 0, enter);
        camY = lerp(-0.92, -1.96, enter);
        lookY = lerp(-0.92, -1.96, enter);
        camZ = lerp(18.2, 16.0, enter);
        pRotX = lerp(0.12, 0.62, enter);
        pRotY = 0.6 + (t - beats.b3.start) * 0.25;
        pScale = lerp(1.0, 0.72, zoomOut);
        poleGlowOp = lerp(0.95, 0.25, zoomOut);
        warmGlowOp = 0.32;
        coolGlowOp = 0.78;
        rimInt = 0.85;
      }

      // ----- BEAT 5: 85% CORE & 400 km SHELL CUTAWAY -----
      // Main Mercury centered near screen (355, 620) so pulled-out right wedge sits cleanly at x=720..875px!
      else if (t < beats.b6.start) {
        const openP = clamp01((t - beats.b5.wedgeOpenStart) / 0.85);
        cutawayOpen = easeOutBack(openP, 1.25);
        const settleBob = Math.sin((t - beats.b5.start) * 2.1) * 0.05;

        camZ = 18.2;
        camX = 0.90;
        camY = -1.92 + settleBob;
        lookY = -1.92 + settleBob;

        pScale = lerp(0.90, 1.0, easeOutBack(clamp01((t - beats.b5.start) / 0.45), 1.5));
        pRotX = 0.14;
        pRotY = -0.10 + Math.sin((t - beats.b5.start) * 0.5) * 0.04;

        solarInt = 2.0;
        cryoInt = 1.3;
        warmGlowOp = 0.42;
        coolGlowOp = 0.36;
        rimInt = 0.48;
      }

      // ----- BEAT 6: OUTRO CTA -----
      // Diameter ~570px centered at screen (500, 815), cleanly between CTA card and captions!
      else {
        const closeP = clamp01((t - beats.b6.wedgeCloseStart) / 0.68);
        cutawayOpen = Math.max(0, 1 - easeInOutCubic(closeP));
        const bob = Math.sin((t - beats.b6.start) * 2.4) * 0.1;

        camX = 0;
        camZ = 16.8;
        camY = -0.82 + bob;
        lookY = -0.82 + bob;

        pScale = 0.96 + Math.sin((t - beats.b6.start) * 3.0) * 0.025;
        pRotX = 0.14;
        pRotY = -0.18 + (t - beats.b6.start) * 0.55;

        warmGlowOp = 0.72;
        coolGlowOp = 0.72;
        rimSplit = 0.5;
        rimInt = 0.98;
      }

      // Apply camera & lighting
      camera.position.set(camX, camY, camZ);
      camera.lookAt(camX, lookY, 0);

      solarLight.intensity = solarInt;
      solarLight.position.set(solarPos[0], solarPos[1], solarPos[2]);
      cryoLight.intensity = cryoInt;
      cryoLight.position.set(cryoPos[0], cryoPos[1], cryoPos[2]);

      planetPivot.scale.set(pScale * pScaleX, pScale * pScaleY, pScale);
      planetPivot.rotation.set(pRotX, pRotY, pRotZ);

      // Switch between whole hero sphere and cutaway assembly
      const showCutaway = cutawayOpen > 0.004;
      wholeGroup.visible = !showCutaway;
      cutawayGroup.visible = showCutaway;

      if (showCutaway) {
        // Slide the 90° rocky shell wedge cleanly RIGHT (+X) & slightly back (-Z) scaled to 0.56
        // so the giant gleaming 85% iron cannonball core stays 100% unobstructed!
        const wFactor = Math.max(0, cutawayOpen);
        wedgeShell.position.set(wFactor * 2.28, wFactor * 0.22, -wFactor * 0.28);
        wedgeShell.rotation.set(0, -wFactor * 0.22, 0);
        wedgeShell.scale.setScalar(lerp(1.0, 0.56, clamp01(cutawayOpen)));
      } else {
        wedgeShell.position.set(0, 0, 0);
        wedgeShell.rotation.set(0, 0, 0);
        wedgeShell.scale.setScalar(1.0);
      }

      // Update rim shader & glowing background halos
      rimShell.visible = !showCutaway;
      rimShell.scale.setScalar(pScale);
      rimShell.material.uniforms.uIntensity.value = rimInt;
      rimShell.material.uniforms.uWipeSplit.value = rimSplit;

      heroOrangeHalo.material.opacity = warmGlowOp;
      heroCyanHalo.material.opacity = coolGlowOp;

      poleIceGroup.visible = poleGlowOp > 0.02;
      if (poleIceGroup.visible) {
        const pulse = 0.86 + 0.18 * Math.sin(t * 5.2);
        poleGlow.material.opacity = poleGlowOp;
        poleGlow.scale.set(1.35 * pulse, 0.9 * pulse, 1);
        poleRing.scale.setScalar(0.85 + ((t * 1.2) % 1.0) * 1.1);
        poleRing.material.opacity = poleGlowOp * (1 - ((t * 1.2) % 1.0));
        poleIceGroup.position.copy(
          new THREE.Vector3(0, R + 0.05, 0).applyEuler(planetPivot.rotation).multiplyScalar(pScale),
        );
      }

      planetPivot.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);

      const center = projectToScreen(new THREE.Vector3(0, 0, 0));
      const northWorld = new THREE.Vector3(0, R, 0).applyEuler(planetPivot.rotation).multiplyScalar(pScale);
      const southWorld = new THREE.Vector3(0, -R, 0).applyEuler(planetPivot.rotation).multiplyScalar(pScale);
      const north = projectToScreen(northWorld);
      const south = projectToScreen(southWorld);

      // Exact +X equator projections on the cutaway cross-section
      const coreRight = projectToScreen(new THREE.Vector3(CORE_R, 0, 0).applyEuler(planetPivot.rotation).multiplyScalar(pScale));
      const right = projectToScreen(new THREE.Vector3(R, 0, 0).applyEuler(planetPivot.rotation).multiplyScalar(pScale));

      renderer.render(scene, camera);
      return {
        cutawayOpen,
        sunMeta,
        proj: { center, north, south, coreRight, right },
      };
    }

    // ----- BEAT 4: STEADY LOW-ANGLE DOUBLE SUNRISE HORIZON -----
    camera.position.set(0, -0.45, 0.8);
    camera.lookAt(0, 0.15, -18);
    camera.updateMatrixWorld(true);

    sunMeta = evaluateDoubleSunrise(t, beats.b4);
    sunGroup.position.set(sunMeta.x, sunMeta.y, -21.0);
    sunDisc.scale.set(4.55 * sunMeta.squashX, 4.55 * sunMeta.squashY, 1);

    // Adjust warm horizon backlight as the Sun rises above vs hides behind the ridge
    const sunVis = smoothstep(-3.6, 0.4, sunMeta.y);
    const ringFade = smoothstep(-5.2, -2.5, sunMeta.y);

    // Subtle pulsing concentric cartoon light rings synced with timeline time
    for (let i = 0; i < sunRings.length; i += 1) {
      const sr = sunRings[i];
      const breathe = 1.0 + 0.055 * Math.sin(t * 3.4 - sr.phase);
      sr.mesh.scale.set(breathe * sunMeta.squashX, breathe * sunMeta.squashY, 1);
      sr.mesh.material.opacity = sr.baseOpacity * ringFade * (0.82 + 0.18 * Math.sin(t * 4.2 + sr.phase));
    }

    horizonSunDir.intensity = lerp(0.55, 2.55, sunVis);
    sunAura.material.opacity = lerp(0.08, 0.72, sunVis);

    renderer.render(scene, camera);
    return {
      cutawayOpen: 0,
      sunMeta,
      proj: {
        center: { x: 500, y: 660 },
        north: { x: 500, y: 300 },
        south: { x: 500, y: 1000 },
        coreRight: { x: 700, y: 660 },
        right: { x: 750, y: 660 },
      },
    };
  }

  return { render };
}
