/**
 * Offline-safe procedural Canvas textures for the Mercury 3D explainer.
 * Pure deterministic output using seeded PRNG (no Math.random(), no external URLs).
 */
import * as THREE from "three";
import { createSeededRandom } from "./clock.js";

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hash2D(ix, iy, seed) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function periodicValueNoise(u, v, freqX, freqY, seed) {
  const x = u * freqX;
  const y = v * freqY;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % freqX) + freqX) % freqX;
  const ix1 = (ix0 + 1) % freqX;
  const iy0 = clamp(y0, 0, freqY - 1);
  const iy1 = clamp(y0 + 1, 0, freqY - 1);

  const n00 = hash2D(ix0, iy0, seed);
  const n10 = hash2D(ix1, iy0, seed);
  const n01 = hash2D(ix0, iy1, seed);
  const n11 = hash2D(ix1, iy1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbmPeriodic(u, v, baseX, baseY, seed, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = baseX;
  let fy = baseY;
  for (let i = 0; i < octaves; i += 1) {
    val += amp * periodicValueNoise(u, v, fx, fy, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return val / norm;
}

/**
 * Generates paired equirectangular maps for Mercury:
 * albedoMap (sRGB), bumpMap (linear), roughnessMap (linear), polarIceMap (linear).
 */
export function createMercuryTextures(width = 1024, height = 512, seed = 4201) {
  const rand = createSeededRandom(seed);

  const heightBuf = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      const base = fbmPeriodic(u, v, 8, 4, seed, 5);
      const detail = fbmPeriodic(u, v, 32, 16, seed + 511, 3);
      heightBuf[y * width + x] = 0.52 + (base - 0.5) * 0.42 + (detail - 0.5) * 0.16;
    }
  }

  // Stamp realistic multi-scale impact craters (large basins -> tiny pits)
  const rayCanvas = document.createElement("canvas");
  rayCanvas.width = width;
  rayCanvas.height = height;
  const rayCtx = rayCanvas.getContext("2d");
  rayCtx.clearRect(0, 0, width, height);

  const craterCount = 190;
  for (let c = 0; c < craterCount; c += 1) {
    const u0 = rand();
    const v0 = 0.04 + rand() * 0.92;
    // Latitude compensation so polar craters aren't hyper-stretched
    const sinLat = Math.max(Math.sin(v0 * Math.PI), 0.24);
    const tier = rand();
    let radV;
    let depth;
    let rimH;
    if (tier > 0.94) {
      radV = 0.065 + rand() * 0.055; // Major basin (Caloris-style)
      depth = 0.24;
      rimH = 0.14;
    } else if (tier > 0.72) {
      radV = 0.028 + rand() * 0.032; // Medium crater
      depth = 0.20;
      rimH = 0.13;
    } else {
      radV = 0.008 + rand() * 0.018; // Small impact pit
      depth = 0.14;
      rimH = 0.08;
    }
    const radU = radV / (2 * sinLat);

    const yMin = Math.max(0, Math.floor((v0 - radV * 1.65) * height));
    const yMax = Math.min(height - 1, Math.ceil((v0 + radV * 1.65) * height));
    const xSpan = Math.ceil(radU * 1.65 * width);
    const cx = Math.floor(u0 * width);

    for (let y = yMin; y <= yMax; y += 1) {
      const dv = ((y + 0.5) / height - v0) / radV;
      const dv2 = dv * dv;
      for (let dx = -xSpan; dx <= xSpan; dx += 1) {
        const x = ((cx + dx) % width + width) % width;
        const du = (dx / width) / radU;
        const r = Math.sqrt(du * du + dv2);
        if (r > 1.55) continue;

        let delta = 0;
        if (r < 0.86) {
          // Flat-floored bowl with slight central peak on major basins
          const bowl = 1 - (r / 0.86) * (r / 0.86);
          delta = -depth * bowl;
          if (radV > 0.04 && r < 0.22) {
            delta += depth * 0.34 * (1 - r / 0.22);
          }
        } else if (r < 1.18) {
          // Raised sharp rim
          const t = (r - 0.86) / 0.32;
          delta = rimH * Math.sin(t * Math.PI);
        } else {
          // Subtle ejecta apron taper
          const t = 1 - (r - 1.18) / 0.37;
          delta = rimH * 0.25 * t * t;
        }
        heightBuf[y * width + x] += delta;
      }
    }

    // Fresh bright ejecta rays on select crisp craters
    if (tier > 0.78 && rand() > 0.45) {
      const rayNum = 6 + Math.floor(rand() * 8);
      const px = u0 * width;
      const py = v0 * height;
      const maxLen = radV * height * (2.6 + rand() * 2.2);
      rayCtx.save();
      rayCtx.strokeStyle = `rgba(226, 232, 240, ${0.18 + rand() * 0.16})`;
      for (let k = 0; k < rayNum; k += 1) {
        const ang = (k / rayNum) * Math.PI * 2 + (rand() - 0.5) * 0.4;
        const len = maxLen * (0.55 + rand() * 0.6);
        rayCtx.lineWidth = 1.5 + rand() * 2.5;
        rayCtx.beginPath();
        rayCtx.moveTo(px + Math.cos(ang) * radV * height * 0.9, py + Math.sin(ang) * radV * height * 0.9);
        rayCtx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
        rayCtx.stroke();
      }
      rayCtx.restore();
    }
  }

  // Stamp distinctive deep polar craters right near the north pole (v = 0.0..0.11)
  const polarCraters = [
    { u: 0.12, v: 0.05, r: 0.042 },
    { u: 0.36, v: 0.06, r: 0.036 },
    { u: 0.64, v: 0.045, r: 0.046 },
    { u: 0.87, v: 0.055, r: 0.034 },
  ];

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const aCtx = albedoCanvas.getContext("2d");
  const aImg = aCtx.createImageData(width, height);

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext("2d");
  const bImg = bCtx.createImageData(width, height);

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext("2d");
  const rImg = rCtx.createImageData(width, height);

  const rayData = rayCtx.getImageData(0, 0, width, height).data;

  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x;
      const p4 = idx * 4;
      let h = clamp(heightBuf[idx], 0.04, 1.0);

      // Carve deep north-polar shadow craters
      const u = (x + 0.5) / width;
      let iceFactor = 0;
      for (let k = 0; k < polarCraters.length; k += 1) {
        const pc = polarCraters[k];
        let du = Math.abs(u - pc.u);
        if (du > 0.5) du = 1 - du;
        du *= 1.45; // Mild polar pinch compensation
        const dv = v - pc.v;
        const d = Math.sqrt(du * du + dv * dv) / pc.r;
        if (d < 0.78) {
          h = Math.min(h, 0.16 + 0.1 * d * d);
          iceFactor = Math.max(iceFactor, 1 - d / 0.78);
        } else if (d < 1.15) {
          h = Math.max(h, 0.65 + 0.18 * Math.sin(((d - 0.78) / 0.37) * Math.PI));
        }
      }

      const rayBoost = (rayData[p4 + 3] / 255) * 0.22;
      // Crisp rocky regolith micro-grain so Mercury reads as rough basalt rock, never soft blurry rings
      const grain = (fbmPeriodic(u, v, 96, 48, seed + 991, 2) - 0.5) * 0.14;
      const microPits = hash2D(x, y, seed + 1337) > 0.992 ? -0.14 : (hash2D(x, y, seed + 2029) > 0.996 ? 0.12 : 0);
      const hFine = clamp(h + grain + microPits, 0.02, 1.0);

      // High-contrast basalt-graphite Mercury albedo with subtle warm iron tint
      const lum = clamp(0.18 + hFine * 0.62 + rayBoost, 0.09, 0.94);
      const rCol = Math.round(clamp(lum * 224 + 10, 0, 255));
      const gCol = Math.round(clamp(lum * 214 + 8, 0, 255));
      const bCol = Math.round(clamp(lum * 210 + 12, 0, 255));

      aImg.data[p4] = rCol;
      aImg.data[p4 + 1] = gCol;
      aImg.data[p4 + 2] = bCol;
      aImg.data[p4 + 3] = 255;

      const bumpByte = Math.round(clamp(hFine, 0, 1) * 255);
      bImg.data[p4] = bumpByte;
      bImg.data[p4 + 1] = bumpByte;
      bImg.data[p4 + 2] = bumpByte;
      bImg.data[p4 + 3] = 255;

      // Rough dusty regolith; smoother fresh ejecta and icy pockets
      const rough = clamp(0.94 - rayBoost * 0.35 - iceFactor * 0.45 - (hFine > 0.72 ? 0.08 : 0), 0.38, 0.98);
      const roughByte = Math.round(rough * 255);
      rImg.data[p4] = roughByte;
      rImg.data[p4 + 1] = roughByte;
      rImg.data[p4 + 2] = roughByte;
      rImg.data[p4 + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.ClampToEdgeWrapping;
  albedoMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.needsUpdate = true;

  return { albedoMap, bumpMap, roughnessMap };
}

/**
 * Generates brushed metallic iron core textures for the 85% cutaway core.
 */
export function createIronCoreTextures(size = 512, seed = 8801) {
  const rand = createSeededRandom(seed);
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, "#64748B");
  grad.addColorStop(0.25, "#94A3B8");
  grad.addColorStop(0.5, "#CBD5E1");
  grad.addColorStop(0.75, "#94A3B8");
  grad.addColorStop(1, "#475569");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Horizontal brushed lathe-turned iron streaks
  for (let i = 0; i < 420; i += 1) {
    const y = rand() * size;
    const h = 1 + rand() * 3.5;
    const bright = rand() > 0.48;
    const alpha = 0.04 + rand() * 0.14;
    ctx.fillStyle = bright ? `rgba(241, 245, 249, ${alpha})` : `rgba(15, 23, 42, ${alpha})`;
    ctx.fillRect(0, y, size, h);
  }

  // Subtle internal forged iron bands / plates for visual scale at phone size
  ctx.strokeStyle = "rgba(30, 41, 59, 0.28)";
  ctx.lineWidth = 3;
  for (let lat = 1; lat <= 5; lat += 1) {
    const y = (lat / 6) * size;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  // Crisp subtle warm convection mottling (liquid outer iron glow)
  for (let k = 0; k < 48; k += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 16 + rand() * 44;
    const mg = ctx.createRadialGradient(x, y, 0, x, y, r);
    mg.addColorStop(0, "rgba(255, 138, 61, 0.12)");
    mg.addColorStop(1, "rgba(255, 138, 61, 0)");
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const bumpC = document.createElement("canvas");
  bumpC.width = size;
  bumpC.height = size;
  const bCtx = bumpC.getContext("2d");
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 650; i += 1) {
    const y = rand() * size;
    const tone = Math.round(90 + rand() * 80);
    bCtx.fillStyle = `rgb(${tone},${tone},${tone})`;
    bCtx.fillRect(0, y, size, 1 + rand() * 2);
  }

  const albedoMap = new THREE.CanvasTexture(c);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.ClampToEdgeWrapping;
  albedoMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.needsUpdate = true;

  return { albedoMap, bumpMap };
}

/**
 * Generates blazing solar granulation texture for the Double Sunrise horizon beat.
 */
export function createSolarTexture(size = 512, seed = 777) {
  const rand = createSeededRandom(seed);
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const n1 = fbmPeriodic(u, v, 8, 8, seed, 4);
      const n2 = fbmPeriodic(u, v, 20, 20, seed + 303, 3);
      const hot = clamp(n1 * 0.65 + n2 * 0.45, 0, 1);

      const p4 = (y * size + x) * 4;
      // Ramp: deep orange (#E03E0D) -> solar flare (#FF5A1F) -> amber gold (#FFB830) -> white-hot (#FFF8DC)
      let r, g, b;
      if (hot < 0.38) {
        const t = hot / 0.38;
        r = 225 + t * 30;
        g = 52 + t * 50;
        b = 12 + t * 18;
      } else if (hot < 0.72) {
        const t = (hot - 0.38) / 0.34;
        r = 255;
        g = 102 + t * 118;
        b = 30 + t * 55;
      } else {
        const t = (hot - 0.72) / 0.28;
        r = 255;
        g = 220 + t * 34;
        b = 85 + t * 155;
      }
      img.data[p4] = Math.round(r);
      img.data[p4 + 1] = Math.round(g);
      img.data[p4 + 2] = Math.round(b);
      img.data[p4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Bright active flare knots
  for (let i = 0; i < 20; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 34;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(255, 250, 224, 0.75)");
    g.addColorStop(1, "rgba(255, 90, 31, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

/**
 * Generates radial glow halo sprite textures.
 */
export function createRadialGlowTexture(size = 256, innerHex = "#FF5A1F", midHex = "#FF5A1F88") {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.24, midHex);
  grad.addColorStop(0.55, innerHex + "28");
  grad.addColorStop(1, "rgba(5, 7, 11, 0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle horizontal anamorphic solar lens flare streak.
 */
export function createLensFlareStreakTexture(width = 512, height = 128, hex = "#FF8A3D") {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(width, height);

  const cr = parseInt(hex.slice(1, 3), 16) || 255;
  const cg = parseInt(hex.slice(3, 5), 16) || 138;
  const cb = parseInt(hex.slice(5, 7), 16) || 61;

  for (let y = 0; y < height; y += 1) {
    const ny = (y / (height - 1)) * 2 - 1; // -1..1
    const edgeY = Math.max(0, 1 - ny * ny);
    const wy = Math.exp(-ny * ny * 10.5) * edgeY;
    for (let x = 0; x < width; x += 1) {
      const nx = (x / (width - 1)) * 2 - 1; // -1..1
      const edgeX = Math.max(0, 1 - nx * nx);
      const wx = Math.exp(-nx * nx * 5.2) * edgeX;
      const core = Math.exp(-(nx * nx * 18 + ny * ny * 24));
      const a = clamp(wx * wy * 0.85 + core * 0.45, 0, 1);

      const p4 = (y * width + x) * 4;
      img.data[p4] = Math.round(cr + (255 - cr) * core);
      img.data[p4 + 1] = Math.round(cg + (248 - cg) * core);
      img.data[p4 + 2] = Math.round(cb + (235 - cb) * core);
      img.data[p4 + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
