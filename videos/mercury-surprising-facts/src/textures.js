/**
 * Offline procedural Canvas textures for Kurzgesagt-inspired cartoon-3D Mercury.
 * Strictly deterministic via createSeededRandom; zero external URLs or fetches.
 */
import * as THREE from "three";
import { createSeededRandom } from "../shared/prng.js";

/**
 * Generates a crisp stepped DataTexture gradient map for Three.js MeshToonMaterial.
 */
export function createToonGradientMap(steps = [78, 148, 214, 255]) {
  const width = steps.length;
  const data = new Uint8Array(width * 4);
  for (let i = 0; i < width; i += 1) {
    const v = steps[i];
    data[i * 4 + 0] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draws a chunky stylized Kurzgesagt crater horizontally wrapped across equirectangular UV space.
 */
function drawWrappedCrater(ctx, w, h, cx, cy, r, style) {
  const offsets = [-w, 0, w];
  const latScale = 1 / Math.max(0.42, Math.cos(((cy / h) - 0.5) * Math.PI));
  const rx = r * Math.min(latScale, 1.9);
  const ry = r;

  for (let i = 0; i < offsets.length; i += 1) {
    const ox = cx + offsets[i];
    if (ox + rx * 1.4 < 0 || ox - rx * 1.4 > w) continue;

    // Outer raised soft collar
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ox, cy, rx * 1.24, ry * 1.24, 0, 0, Math.PI * 2);
    ctx.fillStyle = style.rimColor;
    ctx.fill();

    // Main crater basin
    ctx.beginPath();
    ctx.ellipse(ox, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = style.basinColor;
    ctx.fill();

    // Chunky inner crescent shadow (top-left offset)
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(ox + rx * 0.24, cy + ry * 0.24, rx * 0.94, ry * 0.94, 0, 0, Math.PI * 2);
    ctx.fillStyle = style.innerColor;
    ctx.fill();

    // Tiny bright floor dot highlight on large craters
    if (r >= 22) {
      ctx.beginPath();
      ctx.ellipse(ox + rx * 0.2, cy + ry * 0.16, rx * 0.34, ry * 0.26, -0.25, 0, Math.PI * 2);
      ctx.fillStyle = style.floorDot;
      ctx.fill();
    }
    ctx.restore();

    // Playful outer bright rim arc (bottom-right rim catchlight)
    ctx.beginPath();
    ctx.ellipse(ox, cy, rx * 1.07, ry * 1.07, 0, 0.25, Math.PI * 0.88);
    ctx.strokeStyle = style.rimHighlight;
    ctx.lineWidth = Math.max(3, r * 0.12);
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.restore();
  }
}

/**
 * Generates vibrant stylized cartoon Mercury equirectangular texture with chunky craters,
 * warm lavender-coral graphic bands, and polar icy-cyan caps.
 */
export function createToonMercuryTexture(seed = 2026) {
  const rand = createSeededRandom(seed);
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  // Warm stylized lavender-taupe base gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, "#A7D9E8");
  baseGrad.addColorStop(0.11, "#9EA8D8");
  baseGrad.addColorStop(0.24, "#C5B4D9");
  baseGrad.addColorStop(0.50, "#D8BFA8");
  baseGrad.addColorStop(0.76, "#C4B1D3");
  baseGrad.addColorStop(0.90, "#9E99CC");
  baseGrad.addColorStop(1.0, "#93C5DF");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Graphic wavy Kurzgesagt terrain blotches
  const blotchColors = [
    "rgba(167, 139, 250, 0.28)",
    "rgba(255, 190, 130, 0.28)",
    "rgba(130, 118, 178, 0.25)",
    "rgba(255, 232, 195, 0.24)",
  ];
  for (let i = 0; i < 24; i += 1) {
    const bx = rand() * w;
    const by = 90 + rand() * (h - 180);
    const brx = 90 + rand() * 190;
    const bry = 44 + rand() * 88;
    ctx.fillStyle = blotchColors[Math.floor(rand() * blotchColors.length)];
    for (const ox of [-w, 0, w]) {
      ctx.beginPath();
      ctx.ellipse(bx + ox, by, brx, bry, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Stylized warm equatorial stripe patches
  ctx.fillStyle = "rgba(255, 158, 94, 0.20)";
  ctx.fillRect(0, h * 0.38, w, h * 0.24);

  const craterStyleWarm = {
    rimColor: "#EAD5C2",
    basinColor: "#7E6796",
    innerColor: "#A68EBA",
    floorDot: "rgba(255, 240, 218, 0.35)",
    rimHighlight: "rgba(255, 249, 232, 0.78)",
  };
  const craterStyleCool = {
    rimColor: "#D8D3F0",
    basinColor: "#63538F",
    innerColor: "#8A7AB5",
    floorDot: "rgba(220, 245, 255, 0.34)",
    rimHighlight: "rgba(240, 250, 255, 0.76)",
  };
  const craterStylePolar = {
    rimColor: "#A7F3EC",
    basinColor: "#2C4278",
    innerColor: "#00F5D4",
    floorDot: "rgba(255, 255, 255, 0.88)",
    rimHighlight: "rgba(255, 255, 255, 0.82)",
  };

  // Large hero chunky craters
  const heroCraters = [
    { x: 0.14 * w, y: 0.42 * h, r: 84 },
    { x: 0.31 * w, y: 0.58 * h, r: 72 },
    { x: 0.47 * w, y: 0.35 * h, r: 76 },
    { x: 0.62 * w, y: 0.64 * h, r: 88 },
    { x: 0.78 * w, y: 0.45 * h, r: 68 },
    { x: 0.91 * w, y: 0.60 * h, r: 60 },
    { x: 0.22 * w, y: 0.26 * h, r: 56 },
    { x: 0.72 * w, y: 0.28 * h, r: 52 },
    { x: 0.54 * w, y: 0.76 * h, r: 50 },
  ];
  for (let i = 0; i < heroCraters.length; i += 1) {
    const c = heroCraters[i];
    drawWrappedCrater(ctx, w, h, c.x, c.y, c.r, i % 2 === 0 ? craterStyleWarm : craterStyleCool);
  }

  // Medium & small playful craters
  for (let i = 0; i < 42; i += 1) {
    const cx = rand() * w;
    const cy = 124 + rand() * (h - 248);
    const r = 18 + rand() * 38;
    drawWrappedCrater(ctx, w, h, cx, cy, r, rand() > 0.45 ? craterStyleWarm : craterStyleCool);
  }

  // North pole shadowed icy craters with bright electric mint-cyan ice floors!
  for (let i = 0; i < 9; i += 1) {
    const cx = (i / 9) * w + (rand() - 0.5) * 70;
    const cy = 44 + rand() * 68;
    const r = 20 + rand() * 26;
    drawWrappedCrater(ctx, w, h, cx, cy, r, craterStylePolar);
  }

  // Tiny cheerful surface speckles
  for (let i = 0; i < 110; i += 1) {
    const sx = rand() * w;
    const sy = 100 + rand() * (h - 200);
    const sr = 4 + rand() * 9;
    ctx.fillStyle = rand() > 0.5 ? "rgba(255, 253, 247, 0.38)" : "rgba(76, 56, 122, 0.30)";
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a vibrant cartoon brushed-metal blue-silver texture for the giant 85% iron core.
 */
export function createToonIronCoreTexture(seed = 4096) {
  const rand = createSeededRandom(seed);
  const w = 512;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, "#E2E8F0");
  grad.addColorStop(0.32, "#B8CCE0");
  grad.addColorStop(0.55, "#8FA9C7");
  grad.addColorStop(0.85, "#637CA3");
  grad.addColorStop(1.0, "#4B5D85");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Stylized graphic latitude bands (cannonball feel!)
  for (let i = 0; i < 8; i += 1) {
    const y = (i / 8) * h + 18;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255, 253, 247, 0.16)" : "rgba(30, 41, 82, 0.14)";
    ctx.fillRect(0, y, w, 18 + rand() * 14);
  }

  // Subtle cartoon metal rivets/flecks
  for (let i = 0; i < 40; i += 1) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? "rgba(255, 255, 255, 0.25)" : "rgba(51, 65, 105, 0.20)";
    ctx.beginPath();
    ctx.ellipse(x, y, 8 + rand() * 18, 3 + rand() * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a bright Kurzgesagt stylized flat-color rocky crust cap texture for the cutaway slices.
 */
export function createShellCapTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  // Horizontal UV u=0 (inner core boundary) -> u=1 (outer rocky crust)
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0.0, "#FF4D6D");
  g.addColorStop(0.28, "#FF7A00");
  g.addColorStop(0.62, "#C08497");
  g.addColorStop(0.86, "#8F7BA8");
  g.addColorStop(1.0, "#FFFDF7");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Playful horizontal strata bands across the slice
  ctx.fillStyle = "rgba(255, 214, 10, 0.22)";
  ctx.fillRect(w * 0.20, 0, w * 0.14, h);
  ctx.fillStyle = "rgba(30, 27, 75, 0.20)";
  ctx.fillRect(w * 0.68, 0, w * 0.12, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a smooth soft radial glow sprite texture.
 */
export function createRadialGlowTexture(innerRgba, midRgba, outerRgba = "rgba(0,0,0,0)") {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, innerRgba);
  g.addColorStop(0.45, midRgba);
  g.addColorStop(1.0, outerRgba);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a cheerful 4-point cartoon sparkle star sprite texture.
 */
export function createSparkleTexture(colorHex = "#FFFDF7") {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const c = size / 2;

  ctx.save();
  ctx.translate(c, c);
  ctx.fillStyle = colorHex;
  ctx.beginPath();
  const outer = 52;
  const inner = 13;
  for (let i = 0; i < 8; i += 1) {
    const rad = i % 2 === 0 ? outer : inner;
    const ang = (i * Math.PI) / 4;
    const x = Math.cos(ang) * rad;
    const y = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a cheerful flat-shaded stylized concentric Sun disc texture for Beat 4.
 */
export function createCartoonSunTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Outer tangerine ring
  ctx.fillStyle = "#FF7A00";
  ctx.beginPath();
  ctx.arc(c, c, 248, 0, Math.PI * 2);
  ctx.fill();

  // Mid bright amber ring
  ctx.fillStyle = "#FFB703";
  ctx.beginPath();
  ctx.arc(c, c, 214, 0, Math.PI * 2);
  ctx.fill();

  // Inner lemon yellow disc
  ctx.fillStyle = "#FFD60A";
  ctx.beginPath();
  ctx.arc(c, c, 178, 0, Math.PI * 2);
  ctx.fill();

  // Warm cream core highlight
  ctx.fillStyle = "#FFF9C4";
  ctx.beginPath();
  ctx.arc(c - 22, c - 26, 118, 0, Math.PI * 2);
  ctx.fill();

  // Playful cartoon shine arcs
  ctx.strokeStyle = "#FFFDF7";
  ctx.lineWidth = 14;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(c, c, 146, Math.PI * 1.12, Math.PI * 1.42);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
