// Combines shields.io for-the-badge badges into a two-row, brick-wall justified 724px SVG.
// Usage: node scripts/gen-skills.mjs [outputDir=assets]
import { writeFileSync, mkdirSync } from "node:fs";
const out = process.argv[2] || "assets";

// [display label, simple-icons slug, hex background]
const SKILLS = [
  ["TypeScript", "typescript", "3178C6"],
  ["JavaScript", "javascript", "F7DF1E"],
  ["Python", "python", "3776AB"],
  ["Go", "go", "00ADD8"],
  ["Kotlin", "kotlin", "7F52FF"],
  ["Dart", "dart", "0175C2"],
  ["Rust", "rust", "000000"],
  ["Node.js", "nodedotjs", "5FA04E"],
  ["CF Workers", "cloudflareworkers", "F38020"],
  ["Docker", "docker", "2496ED"],
  ["GitHub Actions", "githubactions", "2088FF"],
  ["Linux", "linux", "FCC624"],
];
const W = 724, GAP = 8, ROW_GAP = 10;

const badges = await Promise.all(
  SKILLS.map(async ([name, slug, color]) => {
    const logoColor = color.toUpperCase() === "F7DF1E" || color.toUpperCase() === "FCC624" ? "black" : "white";
    const url = `https://img.shields.io/badge/${encodeURIComponent(name)}-${color}?style=for-the-badge&logo=${slug}&logoColor=${logoColor}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    const svg = await r.text();
    const [, w, h] = svg.match(/<svg[^>]*width="([\d.]+)"[^>]*height="([\d.]+)"/);
    const body = svg
      .replace(/^<svg[^>]*>/, "")
      .replace(/<\/svg>\s*$/, "")
      .replace(/<title>.*?<\/title>/, "");
    return { name, w: +w, h: +h, body };
  }),
);

const n = badges.length;
const half = Math.ceil(n / 2);
const perms = (arr) =>
  arr.length <= 1 ? [arr] : arr.flatMap((v, i) => perms([...arr.slice(0, i), ...arr.slice(i + 1)]).map((p) => [v, ...p]));
const layoutOf = (rowsW, scale) =>
  rowsW.map((ws) => {
    const gap = (W - ws.reduce((s, w) => s + w, 0) * scale) / (ws.length - 1);
    const mids = [];
    let x = 0;
    for (let i = 0; i < ws.length - 1; i++) {
      x += ws[i] * scale;
      mids.push(x + gap / 2);
      x += gap;
    }
    return { gap, mids };
  });

const parts2 = [];
for (let mask = 0; mask < 1 << n; mask++) {
  const a = [], b = [];
  for (let i = 0; i < n; i++) (mask >> i & 1 ? a : b).push(i);
  if (a.length !== half || !a.includes(0)) continue;
  const sa = a.reduce((s, i) => s + badges[i].w, 0);
  const sb = b.reduce((s, i) => s + badges[i].w, 0);
  parts2.push({ a, b, diff: Math.abs(sa - sb), sa, sb });
}
parts2.sort((p, q) => p.diff - q.diff);

let best = null;
for (const { a, b, sa, sb } of parts2.slice(0, 40)) {
  const scale = Math.min((W - GAP * (a.length - 1)) / sa, (W - GAP * (b.length - 1)) / sb);
  const pa = perms(a), pb = perms(b);
  const midsA = pa.map((p) => layoutOf([p.map((i) => badges[i].w)], scale)[0]);
  const midsB = pb.map((p) => layoutOf([p.map((i) => badges[i].w)], scale)[0]);
  for (let i = 0; i < pa.length; i++) {
    for (let j = 0; j < pb.length; j++) {
      let minD = Infinity;
      for (const m of midsB[j].mids) {
        for (const k of midsA[i].mids) minD = Math.min(minD, Math.abs(m - k));
      }
      const score = minD - Math.abs(midsA[i].gap - midsB[j].gap) * 0.5;
      if (!best || score > best.score) best = { score, minD, scale, rows: [pa[i], pb[j]] };
    }
  }
}

const rows = best.rows.map((r) => r.map((i) => badges[i]));
const sumW = rows.map((r) => r.reduce((s, b) => s + b.w, 0));
const scale = best.scale;
const H0 = badges[0].h * scale;
let parts = "", y = 0;
rows.forEach((r, k) => {
  const gap = (W - sumW[k] * scale) / (r.length - 1);
  let x = 28;
  for (const b of r) {
    parts += `<svg x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(b.w * scale).toFixed(2)}" height="${H0.toFixed(2)}" viewBox="0 0 ${b.w} ${b.h}" role="img" aria-label="${b.name}">${b.body}</svg>`;
    x += b.w * scale + gap;
  }
  y += H0 + ROW_GAP;
});
const H = y - ROW_GAP;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H.toFixed(2)}" viewBox="28 0 ${W} ${H.toFixed(2)}" role="img" aria-label="Skills: ${SKILLS.map((s) => s[0]).join(", ")}">${parts}</svg>\n`;
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/skills.svg`, svg);
console.error(`rows: ${rows.map((r) => r.map((b) => b.name).join(" · ")).join("  |  ")}  scale ${scale.toFixed(3)}  min gap offset ${best.minD.toFixed(1)}px`);
