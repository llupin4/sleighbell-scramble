// Generates docs/splash.svg.
// Background: a real in-game racing frame (captures/splash-shot.png, from
// scripts/capture-splash.cjs). Overlays: festive candy-striped title and a
// deterministic snow burst. The screenshot is embedded as base64, so the
// SVG is self-contained. Regenerate the frame with:
//   npm run build && node scripts/capture-splash.cjs
//   cp captures/splash-cand-1.png captures/splash-shot.png && npm run splash
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";

const W = 1200;
const H = 340;

const SHOT = "captures/splash-shot.png";
if (!existsSync(SHOT)) {
  console.error(`missing ${SHOT}; run scripts/capture-splash.cjs and copy a frame there`);
  process.exit(1);
}
const shotB64 = readFileSync(SHOT).toString("base64");

// Deterministic pseudo-random so regenerating is stable.
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

// Snow burst: dots plus short motion streaks, denser toward the bottom
// where the sleds throw it.
const flakes: string[] = [];
for (let i = 0; i < 160; i++) {
  const x = rnd() * W;
  const y = 40 + rnd() * (H - 40);
  const r = 0.8 + rnd() * rnd() * 3.2;
  flakes.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#ffffff" opacity="${(0.35 + rnd() * 0.55).toFixed(2)}"/>`);
}
const streaks: string[] = [];
for (let i = 0; i < 34; i++) {
  const x = rnd() * W;
  const y = 90 + rnd() * (H - 100);
  const len = 9 + rnd() * 17;
  // Slight angle: snow thrown back and outward by the sleds.
  const dx = len * (0.2 + rnd() * 0.25);
  const dy = len * (0.5 + rnd() * 0.4);
  streaks.push(`<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x - dx).toFixed(1)}" y2="${(y - dy).toFixed(1)}" stroke="#ffffff" stroke-width="${(1.6 + rnd() * 1.8).toFixed(1)}" stroke-linecap="round" opacity="${(0.25 + rnd() * 0.4).toFixed(2)}"/>`);
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sleighbell Scramble: sleds racing across a midnight pond">
  <defs>
    <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0b0e1d" stop-opacity="0.82"/>
      <stop offset="0.45" stop-color="#0b0e1d" stop-opacity="0.25"/>
      <stop offset="1" stop-color="#0b0e1d" stop-opacity="0"/>
    </linearGradient>
    <pattern id="candy" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">
      <rect width="26" height="26" fill="#fdf6f0"/>
      <rect width="13" height="26" fill="#e8404a"/>
    </pattern>
  </defs>

  <!-- real race frame -->
  <image x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice" xlink:href="data:image/png;base64,${shotB64}"/>
  <rect width="${W}" height="${H}" fill="url(#shade)"/>

  <!-- snow thrown by the sleds -->
  ${streaks.join("\n  ")}
  ${flakes.join("\n  ")}

  <!-- festive title -->
  <text x="${W / 2 + 3}" y="146" text-anchor="middle" font-family="'Trebuchet MS', Verdana, sans-serif" font-size="76" font-weight="800" letter-spacing="2" fill="#1a0f2e" stroke="#1a0f2e" stroke-width="10" stroke-linejoin="round" paint-order="stroke" opacity="0.55">SLEIGHBELL SCRAMBLE</text>
  <text x="${W / 2}" y="143" text-anchor="middle" font-family="'Trebuchet MS', Verdana, sans-serif" font-size="76" font-weight="800" letter-spacing="2" fill="url(#candy)" stroke="#3a1020" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke">SLEIGHBELL SCRAMBLE</text>
</svg>
`;

mkdirSync("docs", { recursive: true });
writeFileSync("docs/splash.svg", svg);
console.log(`wrote docs/splash.svg (${(svg.length / 1024).toFixed(0)} kB)`);