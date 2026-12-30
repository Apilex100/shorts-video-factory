/**
 * Reusable deterministic HyperFrames animated word-by-word Shorts captions.
 * Reads transcript.json (embedded or preloaded), groups 2–4 words per chunk,
 * highlights the active spoken word in solar amber (#F59E0B) with a subtle pop
 * scale inside a dark translucent pill, positioned at y = 1280px–1440px.
 */

function clamp01(value) {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function easeOutCubic(t) {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

function normalizeWords(transcript) {
  const raw = Array.isArray(transcript)
    ? transcript
    : (transcript && Array.isArray(transcript.words) ? transcript.words : []);
  return raw
    .map((w, idx) => {
      const label = String(w.word ?? w.text ?? "").trim();
      const start = Number(w.start);
      const end = Number(w.end);
      return {
        id: w.id || `w${idx}`,
        text: label,
        start: Number.isFinite(start) ? start : 0,
        end: Number.isFinite(end) ? end : (Number.isFinite(start) ? start + 0.2 : 0.2),
      };
    })
    .filter((w) => w.text.length > 0);
}

function buildChunks(words, { minWords = 2, maxWords = 4, maxChars = 28, pauseBreak = 0.45 } = {}) {
  const chunks = [];
  let buf = [];

  function flush() {
    if (buf.length === 0) return;
    chunks.push({
      start: buf[0].start,
      end: buf[buf.length - 1].end,
      words: buf,
    });
    buf = [];
  }

  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (buf.length > 0) {
      const prev = buf[buf.length - 1];
      const gap = w.start - prev.end;
      const projChars = buf.map((x) => x.text).join(" ").length + 1 + w.text.length;
      if (buf.length >= maxWords || projChars > maxChars || gap >= pauseBreak) {
        flush();
      }
    }
    buf.push(w);
    if (buf.length >= minWords && /[.?!…]["'”’)]*$/.test(w.text)) {
      flush();
    }
  }
  flush();
  return chunks;
}

export function loadEmbeddedTranscript(elementId = "transcript-data") {
  if (typeof window !== "undefined" && window.__TRANSCRIPT__) {
    return window.__TRANSCRIPT__;
  }
  const el = document.getElementById(elementId);
  if (!el) return { words: [] };
  try {
    return JSON.parse(el.textContent || "{}");
  } catch {
    return { words: [] };
  }
}

export async function loadTranscript(src = "assets/transcript.json", embeddedId = "transcript-data") {
  const embedded = loadEmbeddedTranscript(embeddedId);
  if (embedded && Array.isArray(embedded.words) && embedded.words.length > 0) {
    return embedded;
  }
  const resp = await fetch(src);
  if (!resp.ok) {
    throw new Error(`Failed to load transcript from ${src}: HTTP ${resp.status}`);
  }
  return resp.json();
}

export function createCaptionOverlay(container, transcript, options = {}) {
  const host = container || document.getElementById("captions-layer");
  if (!host) return { update() {}, chunks: [], words: [] };

  const words = normalizeWords(transcript);
  const chunks = buildChunks(words, {
    minWords: options.minWords ?? 2,
    maxWords: options.maxWords ?? 4,
    maxChars: options.maxChars ?? 28,
    pauseBreak: options.pauseBreak ?? 0.45,
  });

  // Pre-build DOM nodes once so seeking any frame never thrashes layout.
  host.innerHTML = "";
  const chunkEls = chunks.map((chunk) => {
    const wrap = document.createElement("div");
    wrap.className = "caption-chunk";
    wrap.style.display = "none";

    const wordEls = chunk.words.map((word) => {
      const span = document.createElement("span");
      span.className = "caption-word";
      span.textContent = word.text;
      wrap.appendChild(span);
      return span;
    });

    host.appendChild(wrap);
    return { chunk, wrap, wordEls };
  });

  const holdAfterSec = options.holdAfterSec ?? 0.25;

  function findActiveChunkIndex(t) {
    for (let i = 0; i < chunks.length; i += 1) {
      const c = chunks[i];
      const nextStart = i + 1 < chunks.length ? chunks[i + 1].start : Infinity;
      const visibleEnd = Math.min(c.end + holdAfterSec, nextStart - 0.001);
      if (t >= c.start - 0.02 && t <= visibleEnd) {
        return i;
      }
    }
    return -1;
  }

  function update(t) {
    const activeIdx = findActiveChunkIndex(t);

    for (let i = 0; i < chunkEls.length; i += 1) {
      const entry = chunkEls[i];
      if (i !== activeIdx) {
        entry.wrap.style.display = "none";
        continue;
      }

      entry.wrap.style.display = "inline-flex";
      const chunkIn = easeOutCubic(clamp01((t - entry.chunk.start + 0.02) / 0.14));
      const chunkY = (1 - chunkIn) * 14;
      entry.wrap.style.opacity = String(0.35 + 0.65 * chunkIn);
      entry.wrap.style.transform = `translate3d(0, ${chunkY.toFixed(2)}px, 0)`;

      for (let j = 0; j < entry.chunk.words.length; j += 1) {
        const w = entry.chunk.words[j];
        const span = entry.wordEls[j];
        const isActive = t >= w.start - 0.01 && t < w.end + 0.04;
        const isSpoken = t >= w.end + 0.04;

        span.classList.toggle("active", isActive);
        span.classList.toggle("spoken", !isActive && isSpoken);

        if (isActive) {
          const wordProg = clamp01((t - w.start) / Math.max(w.end - w.start, 0.08));
          const pop = wordProg < 0.35
            ? 1 + 0.14 * easeOutCubic(wordProg / 0.35)
            : 1.14 - 0.04 * easeOutCubic((wordProg - 0.35) / 0.65);
          span.style.transform = `scale(${pop.toFixed(3)})`;
        } else {
          span.style.transform = "scale(1)";
        }
      }
    }
  }

  return { update, chunks, words };
}
