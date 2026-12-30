/**
 * Deterministic Three.js dark sci-fi HUD centerpiece scene.
 * Pure function of timeline time `t` (no rAF, no Date.now(), seeded PRNG only).
 */
import * as THREE from "three";
import { createSeededRandom, easeInOutCubic } from "./clock.js";
import { createHudCoreTexture, createRadialGlowTexture, createTelemetryRingTexture } from "./textures.js";

export function createHudScene(canvas, { width = 1080, height = 1920, seed = 2026 } = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x05070b, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
  camera.position.set(0, 0.15, 11.2);

  // Lighting tuned for #05070B / #38BDF8 / #F59E0B palette
  const ambient = new THREE.AmbientLight(0x94a3b8, 0.72);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0x38bdf8, 2.5);
  keyLight.position.set(4, 6, 5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xf59e0b, 1.9);
  rimLight.position.set(-5, -3, 3);
  scene.add(rimLight);

  const world = new THREE.Group();
  // Frame the entire orbital hero strictly inside safe box x=[60..940], above metrics/captions
  world.position.set(-0.2, 0.65, 0);
  world.scale.setScalar(0.8);
  scene.add(world);

  // Procedural textures (offline-safe offscreen canvases)
  const coreMap = createHudCoreTexture(512, seed);
  const ringMap = createTelemetryRingTexture(1024, 128);
  const cyanGlowMap = createRadialGlowTexture(256, "#38BDF8");
  const amberGlowMap = createRadialGlowTexture(256, "#F59E0B");

  // Outer energy glow sprite behind the core
  const glowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: cyanGlowMap,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glowSprite.scale.set(5.4, 5.4, 1);
  glowSprite.position.set(0, 0, -1.2);
  world.add(glowSprite);

  // Solid faceted core with procedural circuit texture
  const coreGeo = new THREE.IcosahedronGeometry(1.18, 1);
  const coreMat = new THREE.MeshStandardMaterial({
    map: coreMap,
    emissive: new THREE.Color(0x0ea5e9),
    emissiveMap: coreMap,
    emissiveIntensity: 0.9,
    metalness: 0.72,
    roughness: 0.28,
    flatShading: true,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  world.add(coreMesh);

  // Wireframe HUD shell
  const wireGeo = new THREE.IcosahedronGeometry(1.52, 1);
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    wireframe: true,
    transparent: true,
    opacity: 0.48,
  });
  const wireMesh = new THREE.Mesh(wireGeo, wireMat);
  world.add(wireMesh);

  // Inner solar amber nucleus
  const innerGeo = new THREE.OctahedronGeometry(0.56, 0);
  const innerMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
    metalness: 0.5,
    roughness: 0.2,
    flatShading: true,
  });
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  world.add(innerMesh);

  // Primary calibrated telemetry torus ring
  const ringGeo = new THREE.TorusGeometry(2.15, 0.045, 16, 128);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
  });
  const primaryRing = new THREE.Mesh(ringGeo, ringMat);
  primaryRing.rotation.x = Math.PI * 0.38;
  world.add(primaryRing);

  // Secondary amber equatorial arc ring
  const amberRingGeo = new THREE.TorusGeometry(2.52, 0.024, 12, 96, Math.PI * 1.45);
  const amberRingMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.9,
  });
  const amberRing = new THREE.Mesh(amberRingGeo, amberRingMat);
  amberRing.rotation.x = Math.PI * 0.52;
  amberRing.rotation.y = Math.PI * 0.14;
  world.add(amberRing);

  // Cylindrical telemetry band with procedural tick marks
  const bandGeo = new THREE.CylinderGeometry(2.28, 2.28, 0.32, 96, 1, true);
  const bandMat = new THREE.MeshBasicMaterial({
    map: ringMap,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const tickBand = new THREE.Mesh(bandGeo, bandMat);
  tickBand.rotation.x = Math.PI * 0.08;
  world.add(tickBand);

  // Orbiting amber beacon node
  const beaconGroup = new THREE.Group();
  const beaconMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
  );
  beaconMesh.position.set(2.15, 0, 0);
  beaconGroup.add(beaconMesh);
  const beaconGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: amberGlowMap,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  beaconGlow.scale.set(0.85, 0.85, 1);
  beaconGlow.position.set(2.15, 0, 0);
  beaconGroup.add(beaconGlow);
  world.add(beaconGroup);

  // Seeded star/data particle field
  const rand = createSeededRandom(seed + 99);
  const particleCount = 180;
  const positions = new Float32Array(particleCount * 3);
  const baseAngles = new Float32Array(particleCount);
  const baseRadii = new Float32Array(particleCount);
  const baseHeights = new Float32Array(particleCount);

  for (let i = 0; i < particleCount; i += 1) {
    const angle = rand() * Math.PI * 2;
    const radius = 2.6 + rand() * 3.8;
    const y = (rand() - 0.5) * 9.0;
    baseAngles[i] = angle;
    baseRadii[i] = radius;
    baseHeights[i] = y;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(angle) * radius - 1.5;
  }

  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const pMat = new THREE.PointsMaterial({
    color: 0x38bdf8,
    size: 0.065,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);

  function render({ time, progress }) {
    const pulse = 1 + Math.sin(time * 2.4) * 0.06;
    const dolly = easeInOutCubic(Math.min(progress * 1.2, 1));

    // Deterministic rotations strictly derived from `time`
    coreMesh.rotation.y = time * 0.42;
    coreMesh.rotation.x = time * 0.21;
    coreMesh.scale.setScalar(pulse);

    wireMesh.rotation.y = -time * 0.28;
    wireMesh.rotation.z = time * 0.16;

    innerMesh.rotation.y = -time * 1.1;
    innerMesh.rotation.x = time * 0.8;

    primaryRing.rotation.z = time * 0.35;
    amberRing.rotation.z = -time * 0.52;
    tickBand.rotation.y = time * 0.26;
    ringMap.offset.x = (time * 0.04) % 1;

    beaconGroup.rotation.x = Math.PI * 0.38;
    beaconGroup.rotation.z = time * 0.9;

    glowSprite.scale.set(5.2 * pulse, 5.2 * pulse, 1);

    // Subtle camera orbit & dolly in (keeps orbital rings inside x=[60..940])
    camera.position.x = Math.sin(time * 0.32) * 0.35;
    camera.position.y = 0.2 + Math.cos(time * 0.24) * 0.14;
    camera.position.z = 11.4 - dolly * 0.6;
    camera.lookAt(-0.18, 0.32, 0);

    // Particle drift purely from `time`
    particles.rotation.y = time * 0.05;
    particles.position.y = Math.sin(time * 0.22) * 0.18;

    renderer.render(scene, camera);
  }

  return {
    render,
    dispose() {
      coreMap.dispose();
      ringMap.dispose();
      cyanGlowMap.dispose();
      amberGlowMap.dispose();
      renderer.dispose();
    },
  };
}
