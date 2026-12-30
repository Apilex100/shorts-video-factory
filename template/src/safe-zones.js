/**
 * Reusable 9:16 Reels/Shorts safe-zone guide overlay.
 * Clears top 150px, bottom 420px, right 140px, left 60px, and marks caption band y=1280..1440.
 * Hidden by default; enable with data-show-safe-zones="true" on #root or ?safezones=1.
 */

export function initSafeZoneGuide(rootEl) {
  const root = rootEl || document.getElementById("root");
  if (!root) return null;

  let guide = document.getElementById("safe-zone-guide");
  if (!guide) {
    guide = document.createElement("div");
    guide.id = "safe-zone-guide";
    guide.setAttribute("aria-hidden", "true");
    guide.setAttribute("data-layout-allow-overflow", "");
    guide.setAttribute("data-layout-allow-occlusion", "");
    guide.innerHTML = [
      '<div class="sz-band sz-top">TOP UNSAFE · 150px</div>',
      '<div class="sz-band sz-bottom">BOTTOM UNSAFE · 420px (UI / TITLE)</div>',
      '<div class="sz-band sz-left">LEFT 60px</div>',
      '<div class="sz-band sz-right">RIGHT 140px (ACTIONS)</div>',
      '<div class="sz-safe-box"></div>',
      '<div class="sz-caption-band">CAPTION BAND · y 1280–1440px</div>',
    ].join("");
    root.appendChild(guide);
  }

  const params = new URLSearchParams(window.location.search);
  const queryEnabled = params.get("safezones") === "1" || params.get("safezones") === "true";
  const attrEnabled = root.getAttribute("data-show-safe-zones") === "true";
  if (queryEnabled || attrEnabled) {
    guide.classList.add("visible");
    root.classList.add("debug-safe-zones");
  } else {
    guide.classList.remove("visible");
    root.classList.remove("debug-safe-zones");
  }

  return guide;
}
