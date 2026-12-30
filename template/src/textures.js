/**
 * Offline-safe procedural offscreen Canvas textures for Three.js.
 * Zero external image URLs, zero CORS issues, fully deterministic with seeded PRNG.
 */
import * as THREE from "three";
import { createSeededRandom } from "./clock.js";

export function createHudCoreTexture(size = 512, seed = 42) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rand = createSeededRandom(seed);

  ctx.fillStyle = "#081221";
  ctx.fillRect(0, 0, size, size);

  // Subtle circuit grid
  const step = size / 16;
  ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 16; i += 1) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Deterministic luminous nodes
  for (let i = 0; i < 64; i += 1) {
    const gx = Math.floor(rand() * 16) * step;
    const gy = Math.floor(rand() * 16) * step;
    const isAmber = rand() > 0.82;
    ctx.fillStyle = isAmber ? "rgba(245, 158, 11, 0.9)" : "rgba(56, 189, 248, 0.78)";
    ctx.beginPath();
    ctx.arc(gx, gy, isAmber ? 4.5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createRadialGlowTexture(size = 256, innerHex = "#38BDF8", outerHex = "rgba(5,7,11,0)") {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.28, innerHex + "99");
  grad.addColorStop(0.65, innerHex + "22");
  grad.addColorStop(1, outerHex);

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createTelemetryRingTexture(width = 1024, height = 128) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
  ctx.fillRect(0, height * 0.45, width, height * 0.1);

  for (let i = 0; i < 64; i += 1) {
    const x = (i / 64) * width;
    const major = i % 8 === 0;
    const amber = i % 16 === 0;
    ctx.fillStyle = amber ? "#F59E0B" : (major ? "#38BDF8" : "rgba(56, 189, 248, 0.55)");
    const h = major ? height * 0.65 : height * 0.28;
    const w = major ? 5 : 2;
    ctx.fillRect(x, (height - h) / 2, w, h);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
