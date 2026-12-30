/**
 * Deterministic frame-clock and bouncy spring-easing helpers for HyperFrames compositions.
 * Strictly forbids requestAnimationFrame, Date.now(), THREE.Clock, and Math.random().
 */
export { createSeededRandom } from "../shared/prng.js";

export function clamp01(value) {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / Math.max(edge1 - edge0, 1e-6));
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t) {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

export function easeInOutCubic(t) {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

export function easeOutBack(t, overshoot = 1.70158) {
  const u = clamp01(t);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + overshoot * Math.pow(u - 1, 2);
}

export function easeInOutBack(t, overshoot = 1.4) {
  const u = clamp01(t);
  const c2 = overshoot * 1.525;
  if (u < 0.5) {
    return (Math.pow(2 * u, 2) * ((c2 + 1) * 2 * u - c2)) / 2;
  }
  return (Math.pow(2 * u - 2, 2) * ((c2 + 1) * (u * 2 - 2) + c2) + 2) / 2;
}

/**
 * Deterministic damped spring curve (0 -> 1 with playful bounce overshoot).
 */
export function springBounce(t, duration = 0.52, stiffness = 9.5, damping = 5.2) {
  const u = clamp01(t / Math.max(duration, 0.001));
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const decay = Math.exp(-damping * u);
  return 1 - decay * Math.cos(stiffness * u);
}

export function popScale(time, triggerTime, duration = 0.42, minScale = 0.001) {
  if (time < triggerTime) return minScale;
  const p = clamp01((time - triggerTime) / Math.max(duration, 0.001));
  return Math.max(minScale, easeOutBack(p, 1.9));
}

export function createFrameClock({ duration, fps = 30, onFrame }) {
  const safeDuration = Math.max(Number(duration) || 1, 0.001);
  const subscribers = [];
  if (typeof onFrame === "function") {
    subscribers.push(onFrame);
  }

  let lastTime = 0;

  function renderAt(rawTime) {
    const t = Math.max(0, Math.min(Number.isFinite(rawTime) ? rawTime : 0, safeDuration));
    const frame = Math.round(t * fps);
    const progress = clamp01(t / safeDuration);
    lastTime = t;

    for (let i = 0; i < subscribers.length; i += 1) {
      subscribers[i]({ time: t, frame, fps, duration: safeDuration, progress });
    }
  }

  function handleSeek(event) {
    const detailTime = event && event.detail ? Number(event.detail.time) : NaN;
    const hfTime = typeof window.__hfThreeTime === "number" ? window.__hfThreeTime : NaN;
    const t = Number.isFinite(detailTime) ? detailTime : (Number.isFinite(hfTime) ? hfTime : 0);
    renderAt(t);
  }

  window.addEventListener("hf-seek", handleSeek);

  return {
    subscribe(fn) {
      if (typeof fn === "function") subscribers.push(fn);
      return () => {
        const idx = subscribers.indexOf(fn);
        if (idx >= 0) subscribers.splice(idx, 1);
      };
    },
    seek(t) {
      renderAt(t);
    },
    getTime() {
      return lastTime;
    },
    destroy() {
      window.removeEventListener("hf-seek", handleSeek);
      subscribers.length = 0;
    },
  };
}
