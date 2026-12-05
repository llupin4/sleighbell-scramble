// Generates docs/splash.svg from the real track geometry.
// The banner draws the whole circuit, scaled and placed beside the title,
// with the pond sweeper, boost strip chevrons and candy line as the focal
// point, so the logo is derived from the same source of truth the game uses.
// Run: npm run splash
import { Track, HALF_W } from "../src/game/track.ts";
import { writeFileSync, mkdirSync } from "node:fs";

const W = 1200;
const H = 340;

const track = new Track();
const L = track.length;

// --- Circuit placement: full loop on the right, title block on the left ---
const scale = 0.72;
const offX = 920 - 320 * scale; // track centre (320,180) -> (920,190)
const offY = 190 - 180 * scale;
const px = (x: number) => (x * scale + offX).toFixed(1);
const py = (y: number) => (y * scale + offY).toFixed(1);

const STEP = 4;

function ptsFrom(s0: number, s1: number, lat = 0) {
  const out: { x: number; y: number }[] = [];
  for (let s = s0; s <= s1; s += STEP) {
    const f = track.frameAt(s);
    out.push({ x: f.x + f.nx * lat, y: f.y + f.ny * lat });
  }
  return out;
}

const pathOf = (list: { x: number; y: number }[]) =>
  "M " + list.map((p) => `${px(p.x)} ${py(p.y)}`).join(" L ");

const roadPath = pathOf(ptsFrom(0, L));

// Chevrons on the boost strip, pointing along travel.
const chevrons: string[] = [];
{
  const n = 5;
  const { s0, s1, lat } = track.boostStrip;
  for (let i = 0; i < n; i++) {
    const s = s0 + ((s1 - s0) * i) / (n - 1);
    // sampleAt carries the tangent; frameAt returns position and normal only.
    const f = track.sampleAt(s);
    const cx = f.x + f.nx * lat;
    const cy = f.y + f.ny * lat;
    const size = 8;
    const bx = cx - f.tx * size * 0.5, by = cy - f.ty * size * 0.5;
    const tipX = cx + f.tx * size * 0.5, tipY = cy + f.ty * size * 0.5;
    chevrons.push(
      `<path d="M ${px(bx - f.nx * size)} ${py(by - f.ny * size)} L ${px(tipX)} ${py(tipY)} L ${px(bx + f.nx * size)} ${py(by + f.ny * size)}" fill="none" stroke="#6ef7ec" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  }
}

// Candy discs on the outside line of the sweeper.
const candies = track.candySpots
  .map(
    (c) =>
      `<circle cx="${px(c.x)}" cy="${py(c.y)}" r="${(HALF_W * 0.55 * scale).toFixed(1)}" fill="#e8404a" stroke="#fff6f0" stroke-width="3"/>`,
  )
  .join("\n  ");

// Mystery present on the top straight: a small amber parcel with a ribbon.
const present = (() => {
  const p = track.presentSpots[0];
  const r = 8;
  return `<g>
    <rect x="${(p.x * scale + offX - r).toFixed(1)}" y="${(p.y * scale + offY - r).toFixed(1)}" width="${(2 * r).toFixed(1)}" height="${(2 * r).toFixed(1)}" rx="2" fill="#e8b64c"/>
    <line x1="${px(p.x)}" y1="${(p.y * scale + offY - r).toFixed(1)}" x2="${px(p.x)}" y2="${(p.y * scale + offY + r).toFixed(1)}" stroke="#8a5a10" stroke-width="2.5"/>
    <line x1="${(p.x * scale + offX - r).toFixed(1)}" y1="${py(p.y)}" x2="${(p.x * scale + offX + r).toFixed(1)}" y2="${py(p.y)}" stroke="#8a5a10" stroke-width="2.5"/>
  </g>`;
})();

// One sled trail: the wide candy line crossing over to the boost strip,
// the pond decision the whole game is built around.
const trail = (() => {
  const a = track.frameAt(0.8 * L);
  const b = track.frameAt(0.87 * L);
  const p0 = { x: a.x - a.nx * HALF_W * 0.6, y: a.y - a.ny * HALF_W * 0.6 };
  const p1 = { x: b.x + b.nx * track.boostStrip.lat, y: b.y + b.ny * track.boostStrip.lat };
  const mid = track.frameAt(0.835 * L);
  return `<path d="M ${px(p0.x)} ${py(p0.y)} Q ${px(mid.x)} ${py(mid.y)} ${px(p1.x)} ${py(p1.y)}" fill="none" stroke="#fdf6e3" stroke-width="2.5" opacity="0.75" stroke-linecap="round" stroke-dasharray="1 7"/>`;
})();

// Finish line: a short white dash across the road at s=0.
const finish = (() => {
  const f = track.frameAt(0);
  const w = HALF_W * 0.9;
  return `<line x1="${px(f.x - f.nx * w)}" y1="${py(f.y - f.ny * w)}" x2="${px(f.x + f.nx * w)}" y2="${py(f.y + f.ny * w)}" stroke="#fdf6e3" stroke-width="5" stroke-dasharray="4 4"/>`;
})();

// Millpond, from the same data the renderer uses.
const pond = track.pond;
const pondSvg = `<ellipse cx="${px(pond.cx)}" cy="${py(pond.cy)}" rx="${(pond.rx * scale).toFixed(1)}" ry="${(pond.ry * scale).toFixed(1)}" fill="#1f7f86"/>
  <ellipse cx="${px(pond.cx - pond.rx * 0.2)}" cy="${py(pond.cy - pond.ry * 0.25)}" rx="${(pond.rx * 0.55 * scale).toFixed(1)}" ry="${(pond.ry * 0.4 * scale).toFixed(1)}" fill="#2aa3a8" opacity="0.55"/>`;

// Deterministic starfield.
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const stars: string[] = [];
for (let i = 0; i < 80; i++) {
  const x = rnd() * W, y = rnd() * (H - 30);
  const r = 0.6 + rnd() * 1.4;
  stars.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#cfc3ee" opacity="${(0.2 + rnd() * 0.5).toFixed(2)}"/>`);
}

// Clock showing two minutes to twelve (matches the race premise).
const clock = (() => {
  const cx = 96, cy = 84, r = 30;
  const minA = (58 / 60) * 2 * Math.PI; // 58 minutes: just left of 12
  const hrA = ((11 + 58 / 60) / 12) * 2 * Math.PI;
  const hand = (a: number, len: number, w: number) =>
    `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.sin(a) * len).toFixed(1)}" y2="${(cy - Math.cos(a) * len).toFixed(1)}" stroke="#2a1b4a" stroke-width="${w}" stroke-linecap="round"/>`;
  return `<circle cx="${cx}" cy="${cy}" r="${r + 4}" fill="#e8b64c"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="#fdf6e3"/>
  ${hand(minA, r * 0.82, 3)}
  ${hand(hrA, r * 0.55, 4)}
  <circle cx="${cx}" cy="${cy}" r="2.5" fill="#2a1b4a"/>`;
})();

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sleighbell Scramble: a two-minute sled race around the frozen millpond">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2a1b4a"/>
      <stop offset="1" stop-color="#171028"/>
    </linearGradient>
    <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#a68fd6"/>
      <stop offset="1" stop-color="#c9b8ea"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" rx="14" fill="url(#sky)"/>
  ${stars.join("\n  ")}

  <!-- title block -->
  ${clock}
  <text x="60" y="196" font-family="'Trebuchet MS', Verdana, sans-serif" font-size="64" font-weight="800" letter-spacing="3" fill="#f0eaff">SLEIGHBELL</text>
  <text x="60" y="262" font-family="'Trebuchet MS', Verdana, sans-serif" font-size="64" font-weight="800" letter-spacing="3" fill="#f0eaff">SCRAMBLE</text>
  <text x="62" y="304" font-family="'Trebuchet MS', Verdana, sans-serif" font-size="18" letter-spacing="7" fill="#e8b64c">TWO MINUTES TO MIDNIGHT</text>

  <!-- the circuit, drawn from the real track geometry -->
  <path d="${roadPath}" fill="none" stroke="#3a2a5e" stroke-width="${(HALF_W * 2 * 1.9 * scale).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>
  ${pondSvg}
  <path d="${roadPath}" fill="none" stroke="url(#sweep)" stroke-width="${(HALF_W * 2 * scale).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${roadPath}" fill="none" stroke="#8f79c2" stroke-width="1.5" stroke-dasharray="2 10" opacity="0.6"/>
  <path d="${pathOf(ptsFrom(track.boostStrip.s0, track.boostStrip.s1, track.boostStrip.lat))}" fill="none" stroke="#0f5f58" stroke-width="${(HALF_W * 1.1 * scale).toFixed(1)}" stroke-linecap="round"/>
  ${chevrons.join("\n  ")}
  ${trail}
  ${candies}
  ${present}
  ${finish}
</svg>
`;

mkdirSync("docs", { recursive: true });
writeFileSync("docs/splash.svg", svg);
console.log("wrote docs/splash.svg");