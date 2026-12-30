/**
 * Deterministic frame-clock wrapper for HyperFrames compositions.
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

export function easeOutCubic(t) {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

export function easeInOutCubic(t) {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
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
