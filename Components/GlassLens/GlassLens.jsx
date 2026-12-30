import { useEffect } from "react";

const MIDDLE = 128;

/**
 * A map for feDisplacementMap: red moves the backdrop sideways and green moves it up or down.
 * The middle is neutral, so only a rim of the given width bends, like the edge of a lens.
 */
const lensMap = (rimX, rimY) => {
  const ramp = (id, axis, rim, color) =>
    `<linearGradient id="${id}" x2="${axis === "x" ? 1 : 0}" y2="${axis === "y" ? 1 : 0}">` +
    `<stop stop-color="${color(255)}"/><stop offset="${rim}" stop-color="${color(MIDDLE)}"/>` +
    `<stop offset="${1 - rim}" stop-color="${color(MIDDLE)}"/><stop offset="1" stop-color="${color(0)}"/></linearGradient>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" preserveAspectRatio="none" viewBox="0 0 400 400">` +
    ramp("r", "x", rimX, (value) => `rgb(${value},0,0)`) +
    ramp("g", "y", rimY, (value) => `rgb(0,${value},0)`) +
    `<rect width="400" height="400" fill="url(#r)"/>` +
    `<rect width="400" height="400" fill="url(#g)" style="mix-blend-mode:screen"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

const LENSES = [
  { id: "lens-bar", map: lensMap(0.03, 0.4), strength: 36 },
  { id: "lens-panel", map: lensMap(0.08, 0.06), strength: 60 },
];

/** Only Chromium draws SVG filters on a backdrop. Others accept the rule and lose the blur, so ask first. */
const canBend = () => Boolean(navigator.userAgentData?.brands.some(({ brand }) => brand === "Chromium"));

/** The filters that bend what lies behind the glass. Without them the glass still blurs. */
const GlassLens = () => {
  useEffect(() => {
    document.documentElement.classList.toggle("has-lens", canBend());
  }, []);

  return (
    <svg className="visually-hidden" width="0" height="0" aria-hidden="true">
      {LENSES.map(({ id, map, strength }) => (
        <filter key={id} id={id} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feImage href={map} preserveAspectRatio="none" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale={strength} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      ))}
    </svg>
  );
};

export default GlassLens;
