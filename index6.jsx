import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";

/* ============================== DATA ============================== */

const TYPES = [
  { id: "ember", name: "Ember", icon: "🔥", color: "#ef4444" },
  { id: "tide", name: "Tide", icon: "🌊", color: "#3b82f6" },
  { id: "bloom", name: "Bloom", icon: "🌿", color: "#22c55e" },
  { id: "volt", name: "Volt", icon: "⚡", color: "#eab308" },
  { id: "mind", name: "Mind", icon: "🔮", color: "#ec4899" },
  { id: "brawl", name: "Brawl", icon: "🥊", color: "#b45309" },
  { id: "shadow", name: "Shadow", icon: "🌑", color: "#8b5cf6" },
  { id: "alloy", name: "Alloy", icon: "⚙️", color: "#64748b" },
  { id: "wyrm", name: "Wyrm", icon: "🐉", color: "#4f46e5" },
  { id: "neutral", name: "Neutral", icon: "⚪", color: "#a8a29e" },
  { id: "bright", name: "Bright", icon: "✨", color: "#f472b6" },
];
const TYPE_MAP = Object.fromEntries(TYPES.map((t) => [t.id, t]));

const HANDLERS = [
  "Ranger Kessa", "Professor Odali", "Scout Bren", "Warden Iyla",
  "Tinker Molvane", "Curator Yess", "Pathfinder Omu", "Archivist Sella",
];
const HANDLER_TIERS = ["artist", "artist", "artist", "signature", "signature", "artist", "signature", "artist"];

const TIER_DEFS = [
  { id: "common", label: "Common", pips: 1, symbol: "♦", group: "base" },
  { id: "uncommon", label: "Uncommon", pips: 2, symbol: "♦", group: "base" },
  { id: "rare", label: "Rare", pips: 3, symbol: "♦", group: "base" },
  { id: "doubleRare", label: "Double Rare", pips: 4, symbol: "♦", group: "base" },
  { id: "artist", label: "Artist Rare", pips: 1, symbol: "★", group: "star" },
  { id: "signature", label: "Signature Rare", pips: 2, symbol: "★", group: "star" },
  { id: "scene", label: "Scene Rare", pips: 3, symbol: "★", group: "star" },
  { id: "prism", label: "Prism Rare", pips: 1, symbol: "✦", group: "prism" },
  { id: "prismSignature", label: "Prism Signature", pips: 2, symbol: "✦", group: "prism" },
  { id: "gilded", label: "Gilded Rare", pips: 1, symbol: "♛", group: "gilded" },
  { id: "champion", label: "Champion", pips: 1, symbol: "⚔", group: "champion" },
];
const TIER_MAP = Object.fromEntries(TIER_DEFS.map((t) => [t.id, t]));
const TIER_ORDER = TIER_DEFS.map((t) => t.id);
const HIT_THRESHOLD = TIER_ORDER.indexOf("rare");

function shade(hex, pct) {
  const num = parseInt(hex.slice(1), 16);
  let r = (num >> 16) + pct, g = ((num >> 8) & 0x00ff) + pct, b = (num & 0x0000ff) + pct;
  r = Math.max(Math.min(255, r), 0); g = Math.max(Math.min(255, g), 0); b = Math.max(Math.min(255, b), 0);
  return "#" + (0x1000000 + r * 0x10000 + g * 0x100 + b).toString(16).slice(1);
}
function colorForCard(card) {
  return card.category === "handler" ? "#a78bfa" : TYPE_MAP[card.type].color;
}
function isRareOrBetter(card) {
  return TIER_ORDER.indexOf(card.tier) >= HIT_THRESHOLD;
}
function typeMultiplier(atkType, defType) {
  if (atkType === "handler" || defType === "handler" || atkType === defType) return 1;
  const ai = TYPES.findIndex((t) => t.id === atkType), di = TYPES.findIndex((t) => t.id === defType);
  if (ai === -1 || di === -1) return 1;
  if ((ai + 1) % TYPES.length === di) return 1.4;
  if ((di + 1) % TYPES.length === ai) return 0.7;
  return 1;
}
function battleMaxHp(card) { return Math.round(card.hp * 3); }
function battleAtk(card) { return Math.round(card.hp * 0.35 + TIER_ORDER.indexOf(card.tier) * 4 + 8); }
function hpColor(ratio) { return ratio > 0.5 ? "#22c55e" : ratio > 0.2 ? "#eab308" : "#ef4444"; }
function pickAiTeam(playerCards, pool) {
  const avgIdx = Math.round(playerCards.reduce((s, c) => s + TIER_ORDER.indexOf(c.tier), 0) / playerCards.length);
  let candidates = pool.filter(
    (c) => c.category === "creature" && c.tier !== "champion" && Math.abs(TIER_ORDER.indexOf(c.tier) - avgIdx) <= 1
  );
  if (candidates.length < 3) candidates = pool.filter((c) => c.category === "creature" && c.tier !== "champion");
  const picks = [];
  const used = new Set();
  while (picks.length < 3 && picks.length < candidates.length) {
    const idx = Math.floor(Math.random() * candidates.length);
    if (used.has(idx)) continue;
    used.add(idx);
    picks.push(candidates[idx]);
  }
  return picks;
}

/* ============================== SEEDED RNG + NAME GEN ============================== */

function hashSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function seededRng(str) {
  return mulberry32(hashSeed(str)());
}

const SYL_OPEN = ["b","c","d","f","g","h","j","k","l","m","n","p","r","s","t","v","w","z","ch","dr","fl","gr","kr","sh","th","vr","zh","cl","br","pl"];
const SYL_VOWEL = ["a","e","i","o","u","ae","io","ai","ou","yn","ol","ee"];
const SYL_CLOSE = ["", "", "", "n","r","x","s","l","k","m","g","th"];
function genName(rng) {
  const syllables = 2 + (rng() < 0.35 ? 1 : 0);
  let name = "";
  for (let i = 0; i < syllables; i++) {
    name += SYL_OPEN[Math.floor(rng() * SYL_OPEN.length)];
    name += SYL_VOWEL[Math.floor(rng() * SYL_VOWEL.length)];
    if (i === syllables - 1) name += SYL_CLOSE[Math.floor(rng() * SYL_CLOSE.length)];
  }
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/* ============================== CARD POOL (1,085 CREATURES) ============================== */

const TIER_COUNTS = {
  common: 380, uncommon: 271, rare: 163, doubleRare: 109,
  artist: 65, signature: 43, scene: 27, prism: 16, prismSignature: 8, gilded: 3, champion: 12,
};
const TIER_HP_BASE = {
  common: 40, uncommon: 65, rare: 90, doubleRare: 130,
  artist: 110, signature: 140, scene: 150, prism: 120, prismSignature: 150, gilded: 190, champion: 220,
};

function buildCardPool() {
  const cards = [];
  const usedNames = new Set();
  let typeCursor = 0;
  let uid = 0;
  TIER_ORDER.forEach((tier) => {
    const count = TIER_COUNTS[tier];
    for (let i = 0; i < count; i++) {
      const type = TYPES[typeCursor % TYPES.length].id;
      typeCursor++;
      const rng = seededRng(`${tier}-${type}-${i}-ew`);
      let name = genName(rng);
      let guard = 0;
      while (usedNames.has(name) && guard++ < 20) name = genName(rng);
      usedNames.add(name);
      const hp = TIER_HP_BASE[tier] + Math.floor(rng() * 30);
      cards.push({ id: `c${uid++}`, name, type, tier, hp, category: "creature" });
    }
  });
  HANDLERS.forEach((h, i) => {
    cards.push({ id: `h${uid++}`, name: h, type: "handler", tier: HANDLER_TIERS[i], category: "handler" });
  });
  return cards;
}

/* ============================== ODDS ============================== */

const BASE_SLOT = [["common", 88], ["uncommon", 12]];
const MID_SLOT = [["uncommon", 70], ["rare", 20], ["doubleRare", 8], ["artist", 2]];
const HIT_SLOT = [
  ["rare", 58], ["doubleRare", 20], ["artist", 10], ["signature", 5],
  ["scene", 2], ["prism", 1.5], ["prismSignature", 0.4], ["gilded", 0.1],
];
const GOD_SLOT = [
  ["artist", 45], ["signature", 25], ["scene", 12], ["prism", 10], ["prismSignature", 5], ["gilded", 3],
];
const GOD_PACK_CHANCE = 0.005;

function weightedTier(weights) {
  const total = weights.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total, acc = 0;
  for (const [tier, w] of weights) { acc += w; if (r <= acc) return tier; }
  return weights[weights.length - 1][0];
}
function cardsByTier(pool) {
  const map = {};
  TIER_ORDER.forEach((t) => (map[t] = pool.filter((c) => c.tier === t)));
  return map;
}
function pickCard(byTier, tier) {
  const arr = byTier[tier];
  return arr[Math.floor(Math.random() * arr.length)];
}
function rollPack(pool) {
  const byTier = cardsByTier(pool);
  const isGodPack = Math.random() < GOD_PACK_CHANCE;
  const cards = [];
  if (isGodPack) {
    for (let i = 0; i < 8; i++) cards.push(pickCard(byTier, weightedTier(GOD_SLOT)));
  } else {
    for (let i = 0; i < 4; i++) cards.push(pickCard(byTier, weightedTier(BASE_SLOT)));
    for (let i = 0; i < 2; i++) cards.push(pickCard(byTier, weightedTier(MID_SLOT)));
    for (let i = 0; i < 2; i++) cards.push(pickCard(byTier, weightedTier(HIT_SLOT)));
  }
  return { cards, isGodPack };
}

/* ============================== STORAGE ============================== */

const STORAGE_KEY = "emberwild-progress";
async function loadProgress() {
  try {
    const res = await window.storage.get(STORAGE_KEY, false);
    if (res && res.value) return JSON.parse(res.value);
  } catch (e) { /* no saved progress yet */ }
  return { collection: {}, packsOpened: 0, battleWins: 0 };
}
async function saveProgress(data) {
  try { await window.storage.set(STORAGE_KEY, JSON.stringify(data), false); }
  catch (e) { /* best effort */ }
}

/* ============================== PROCEDURAL CREATURE ART ============================== */

function blobPath(rng, cx, cy, r, points, variance) {
  const step = (Math.PI * 2) / points;
  const pts = [];
  for (let i = 0; i < points; i++) {
    const a = i * step;
    const rad = r * (1 - variance / 2 + rng() * variance);
    pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} `;
  for (let i = 0; i < points; i++) {
    const p0 = pts[i], p1 = pts[(i + 1) % points];
    const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2;
    d += `Q ${p0[0].toFixed(1)} ${p0[1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)} `;
  }
  return d + "Z";
}
function starPath(cx, cy, r) {
  let d = "";
  for (let i = 0; i < 5; i++) {
    const a1 = (Math.PI / 5) * (2 * i) - Math.PI / 2;
    const a2 = (Math.PI / 5) * (2 * i + 1) - Math.PI / 2;
    const x1 = cx + Math.cos(a1) * r, y1 = cy + Math.sin(a1) * r;
    const x2 = cx + Math.cos(a2) * r * 0.45, y2 = cy + Math.sin(a2) * r * 0.45;
    d += (i === 0 ? "M" : "L") + `${x1.toFixed(1)},${y1.toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)} `;
  }
  return d + "Z";
}

function TypeAccessory({ typeId, cx, cy, r, dark }) {
  const top = cy - r;
  switch (typeId) {
    case "ember":
      return <path d={`M ${cx-8} ${top+10} Q ${cx-10} ${top-6} ${cx-2} ${top+2} Q ${cx-2} ${top-8} ${cx+4} ${top-2} Q ${cx+2} ${top+8} ${cx-8} ${top+10} Z`} fill="#ffd23f" opacity="0.9" />;
    case "tide":
      return <path d={`M ${cx-r+4} ${cy} Q ${cx-r-8} ${cy-10} ${cx-r+2} ${cy-18} Q ${cx-r+10} ${cy-8} ${cx-r+4} ${cy} Z`} fill={dark} />;
    case "bloom":
      return <ellipse cx={cx} cy={top+2} rx="6" ry="12" fill="#bff7c9" transform={`rotate(-20 ${cx} ${top+2})`} />;
    case "volt":
      return <polygon points={`${cx-6},${top+14} ${cx+2},${top-4} ${cx-2},${top+6} ${cx+8},${top-10}`} fill="#fff6b0" />;
    case "mind":
      return <circle cx={cx} cy={top+10} r="5" fill="none" stroke="#ffd9f0" strokeWidth="2" />;
    case "brawl":
      return (<><circle cx={cx-r+2} cy={cy+4} r="4" fill={dark} /><circle cx={cx+r-2} cy={cy+4} r="4" fill={dark} /></>);
    case "shadow":
      return <path d={`M ${cx-10} ${cy+r-4} Q ${cx-14} ${cy+r+6} ${cx-6} ${cy+r+2} Q ${cx-4} ${cy+r+10} ${cx+2} ${cy+r+2}`} fill="none" stroke={dark} strokeWidth="3" strokeLinecap="round" opacity="0.8" />;
    case "alloy":
      return (<><line x1={cx-r+4} y1={cy} x2={cx+r-4} y2={cy} stroke={dark} strokeWidth="2" /><circle cx={cx-6} cy={cy} r="1.6" fill="#e2e8f0" /><circle cx={cx+6} cy={cy} r="1.6" fill="#e2e8f0" /></>);
    case "wyrm":
      return (<><path d={`M ${cx-r+2} ${cy-4} Q ${cx-r-14} ${cy-14} ${cx-r-2} ${cy+8} Q ${cx-r+6} ${cy+2} ${cx-r+2} ${cy-4} Z`} fill={dark} opacity="0.85" /><path d={`M ${cx+r-2} ${cy-4} Q ${cx+r+14} ${cy-14} ${cx+r+2} ${cy+8} Q ${cx+r-6} ${cy+2} ${cx+r-2} ${cy-4} Z`} fill={dark} opacity="0.85" /></>);
    case "neutral":
      return (<><circle cx={cx-r+4} cy={top+8} r="5" fill={dark} opacity="0.5" /><circle cx={cx+r-4} cy={top+8} r="5" fill={dark} opacity="0.5" /></>);
    case "bright":
      return (<><path d={starPath(cx-r+2, top-2, 4)} fill="#fff1fb" /><path d={starPath(cx+r-2, top+8, 3)} fill="#fff1fb" /></>);
    default:
      return null;
  }
}

function CreatureArt({ card }) {
  const isHandler = card.category === "handler";
  const seedStr = isHandler ? `h-${card.name}` : `${card.id}-${card.name}-${card.type}`;
  const rng = useMemo(() => seededRng(seedStr), [seedStr]);
  const color = colorForCard(card);
  const light = shade(color, 50);
  const dark = shade(color, -55);
  const gradId = `grad-${card.id}`;
  const clipId = `clip-${card.id}`;

  if (isHandler) {
    const cloakColors = ["#a78bfa", "#818cf8", "#c084fc", "#93c5fd"];
    const cloak = cloakColors[Math.floor(rng() * cloakColors.length)];
    const cloakLight = shade(cloak, 35);
    const cloakDark = shade(cloak, -45);
    const emblemColors = ["#ffd23f", "#29e6d6", "#ff3ea5", "#f2c9a0"];
    const emblem = emblemColors[Math.floor(rng() * emblemColors.length)];
    return (
      <svg viewBox="0 0 100 100" className="creature-svg">
        <defs>
          <radialGradient id={gradId} cx="38%" cy="20%" r="85%">
            <stop offset="0%" stopColor={cloakLight} />
            <stop offset="55%" stopColor={cloak} />
            <stop offset="100%" stopColor={cloakDark} />
          </radialGradient>
        </defs>
        <ellipse cx="50" cy="94" rx="22" ry="4" fill="#000" opacity="0.28" />
        <path d="M 30 92 Q 26 55 50 50 Q 74 55 70 92 Z" fill={`url(#${gradId})`} stroke={cloakDark} strokeWidth="2" />
        <path d="M 50 50 Q 61 62 59 92 L 63 92 Q 65 58 50 50 Z" fill={cloakDark} opacity="0.4" />
        <path d="M 32 78 Q 50 84 68 78 L 68 82 Q 50 88 32 82 Z" fill={cloakDark} opacity="0.55" />
        <circle cx="50" cy="80" r="4.5" fill={emblem} stroke={cloakDark} strokeWidth="1" />
        <path d="M 26 68 Q 20 78 24 88" fill="none" stroke={cloakDark} strokeWidth="5" strokeLinecap="round" opacity="0.85" />
        <path d="M 74 68 Q 80 78 76 88" fill="none" stroke={cloakDark} strokeWidth="5" strokeLinecap="round" opacity="0.85" />
        <circle cx="50" cy="34" r="16" fill="#f2c9a0" stroke={cloakDark} strokeWidth="2" />
        <ellipse cx="43" cy="33" rx="1.6" ry="2" fill="#241f2e" />
        <ellipse cx="57" cy="33" rx="1.6" ry="2" fill="#241f2e" />
        <path d="M 43 38 Q 50 43 57 38" fill="none" stroke={cloakDark} strokeWidth="1.5" opacity="0.6" strokeLinecap="round" />
        <path d="M 34 30 Q 50 12 66 30 Q 66 20 50 18 Q 34 20 34 30 Z" fill={cloakDark} />
        <path d="M 34 28 Q 50 22 66 28" fill="none" stroke={shade(cloak, -20)} strokeWidth="2" opacity="0.5" />
      </svg>
    );
  }

  const cx = 50, cy = 54;
  const r = 24 + rng() * 6;
  const points = 10 + Math.floor(rng() * 3);
  const body = blobPath(rng, cx, cy, r, points, 0.24);
  const eyeGap = 7 + rng() * 4;
  const eyeY = cy - 4 + rng() * 4;
  const eyeR = 3.6 + rng() * 1.6;
  const bellyRy = r * (0.32 + rng() * 0.14);
  const tailSide = rng() < 0.5 ? -1 : 1;
  const browMood = rng();
  const mouthType = rng();
  const patternRoll = rng();
  const patternType = patternRoll < 0.32 ? "spots" : patternRoll < 0.58 ? "stripes" : "none";

  const tailBaseX = cx + tailSide * r * 0.5, tailBaseY = cy + r * 0.4;
  const tailTipX = cx + tailSide * r * 1.6, tailTipY = cy - r * 0.05;
  const tailPath = `M ${tailBaseX} ${tailBaseY} Q ${cx + tailSide * r * 1.35} ${cy + r * 0.2} ${tailTipX} ${tailTipY} Q ${cx + tailSide * r * 1.1} ${cy + r * 0.35} ${tailBaseX + tailSide * r * 0.1} ${tailBaseY + r * 0.12} Z`;

  const spots = [];
  for (let i = 0; i < 5; i++) {
    spots.push({
      x: cx + (rng() - 0.5) * r * 1.3, y: cy + (rng() - 0.5) * r * 1.1,
      rx: r * (0.07 + rng() * 0.06), ry: r * (0.06 + rng() * 0.05),
    });
  }
  const stripes = [];
  for (let i = 0; i < 4; i++) {
    const yOff = cy - r * 0.7 + i * (r * 0.45);
    stripes.push({ x1: cx - r * 0.95, y1: yOff, x2: cx + r * 0.95, y2: yOff + r * 0.3 });
  }

  const browY = eyeY - eyeR * 1.9;
  const browArc = browMood < 0.34 ? -1 : browMood < 0.67 ? 0 : 1; // raised / flat / angled

  return (
    <svg viewBox="0 0 100 100" className="creature-svg">
      <defs>
        <radialGradient id={gradId} cx="34%" cy="28%" r="80%">
          <stop offset="0%" stopColor={light} />
          <stop offset="55%" stopColor={color} />
          <stop offset="100%" stopColor={dark} />
        </radialGradient>
        <clipPath id={clipId}><path d={body} /></clipPath>
      </defs>

      <ellipse cx={cx} cy={cy + r * 0.95} rx={r * 0.82} ry={r * 0.16} fill="#000" opacity="0.3" />
      <path d={tailPath} fill={dark} opacity="0.92" />
      <circle cx={tailTipX} cy={tailTipY} r={r * 0.11} fill={light} opacity="0.8" />
      <ellipse cx={cx - r * 0.4} cy={cy + r * 0.72} rx={r * 0.22} ry={r * 0.15} fill={dark} />
      <ellipse cx={cx + r * 0.4} cy={cy + r * 0.72} rx={r * 0.22} ry={r * 0.15} fill={dark} />

      <path d={body} fill={`url(#${gradId})`} stroke={dark} strokeWidth="2.5" />

      {patternType === "spots" && (
        <g clipPath={`url(#${clipId})`} opacity="0.32">
          {spots.map((s, i) => <ellipse key={i} cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} fill={i % 2 === 0 ? dark : light} />)}
        </g>
      )}
      {patternType === "stripes" && (
        <g clipPath={`url(#${clipId})`} opacity="0.24">
          {stripes.map((s, i) => <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={dark} strokeWidth={r * 0.13} strokeLinecap="round" />)}
        </g>
      )}

      <ellipse cx={cx} cy={cy + r * 0.32} rx={r * 0.48} ry={bellyRy} fill={light} opacity="0.4" />

      <ellipse cx={cx - r * 0.95} cy={cy - r * 0.02} rx={r * 0.19} ry={r * 0.34} fill={`url(#${gradId})`} stroke={dark} strokeWidth="1.4" transform={`rotate(-18 ${cx - r * 0.95} ${cy - r * 0.02})`} />
      <ellipse cx={cx + r * 0.95} cy={cy - r * 0.02} rx={r * 0.19} ry={r * 0.34} fill={`url(#${gradId})`} stroke={dark} strokeWidth="1.4" transform={`rotate(18 ${cx + r * 0.95} ${cy - r * 0.02})`} />
      <circle cx={cx - r * 1.08} cy={cy + r * 0.28} r={r * 0.13} fill={dark} opacity="0.9" />
      <circle cx={cx + r * 1.08} cy={cy + r * 0.28} r={r * 0.13} fill={dark} opacity="0.9" />

      <TypeAccessory typeId={card.type} cx={cx} cy={cy} r={r} dark={dark} />

      <path
        d={`M ${cx - r * 0.72} ${cy - r * 0.3} A ${r} ${r} 0 0 1 ${cx - r * 0.08} ${cy - r * 0.98}`}
        fill="none" stroke="#fff" strokeWidth="2" opacity="0.4" strokeLinecap="round"
      />
      <ellipse cx={cx - r * 0.4} cy={cy - r * 0.45} rx={r * 0.32} ry={r * 0.22} fill="#fff" opacity="0.16" />

      <ellipse cx={cx - eyeGap - eyeR * 0.1} cy={eyeY + eyeR * 1.5} rx={eyeR * 0.85} ry={eyeR * 0.5} fill="#ff8fa3" opacity="0.3" />
      <ellipse cx={cx + eyeGap - eyeR * 0.1} cy={eyeY + eyeR * 1.5} rx={eyeR * 0.85} ry={eyeR * 0.5} fill="#ff8fa3" opacity="0.3" />

      <path d={`M ${cx - eyeGap - eyeR} ${browY + browArc * 1.5} Q ${cx - eyeGap} ${browY - browArc * 1.5} ${cx - eyeGap + eyeR} ${browY + browArc * 0.5}`} fill="none" stroke={dark} strokeWidth="1.7" strokeLinecap="round" />
      <path d={`M ${cx + eyeGap - eyeR} ${browY + browArc * 0.5} Q ${cx + eyeGap} ${browY - browArc * 1.5} ${cx + eyeGap + eyeR} ${browY + browArc * 1.5}`} fill="none" stroke={dark} strokeWidth="1.7" strokeLinecap="round" />

      <ellipse cx={cx - eyeGap} cy={eyeY} rx={eyeR} ry={eyeR * 1.15} fill="#241f2e" />
      <ellipse cx={cx + eyeGap} cy={eyeY} rx={eyeR} ry={eyeR * 1.15} fill="#241f2e" />
      <circle cx={cx - eyeGap - eyeR * 0.3} cy={eyeY - eyeR * 0.35} r={eyeR * 0.32} fill="#fff" />
      <circle cx={cx + eyeGap - eyeR * 0.3} cy={eyeY - eyeR * 0.35} r={eyeR * 0.32} fill="#fff" />

      {mouthType < 0.55 ? (
        <path d={`M ${cx - 4} ${eyeY + eyeR * 2.1} Q ${cx} ${eyeY + eyeR * 2.1 + 3.5} ${cx + 4} ${eyeY + eyeR * 2.1}`} fill="none" stroke={dark} strokeWidth="1.6" strokeLinecap="round" />
      ) : (
        <ellipse cx={cx} cy={eyeY + eyeR * 2.3} rx="2.1" ry="2.6" fill={dark} opacity="0.85" />
      )}
    </svg>
  );
}

/* ============================== CARD VISUAL ============================== */

function pips(tier) {
  const def = TIER_MAP[tier];
  return def.symbol.repeat(def.pips);
}

const SPARKLE_POS = [
  { top: "8%", left: "14%", delay: 0, color: "#fff" },
  { top: "18%", left: "82%", delay: 0.4, color: "#ffd23f" },
  { top: "42%", left: "4%", delay: 0.9, color: "#29e6d6" },
  { top: "64%", left: "88%", delay: 0.3, color: "#fff" },
  { top: "82%", left: "20%", delay: 1.2, color: "#ff3ea5" },
  { top: "30%", left: "50%", delay: 0.7, color: "#ffd23f" },
];

function Card({ card, count = 0, owned = true, size = "normal", isNew = false }) {
  const ref = useRef(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const reduceMotion = useMemo(
    () => typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    []
  );
  const def = TIER_MAP[card.tier];
  const isHandler = card.category === "handler";
  const typeColor = colorForCard(card);
  const dark = shade(typeColor, -70);

  const onMove = useCallback((e) => {
    if (reduceMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({ x: (py - 0.5) * -14, y: (px - 0.5) * 14 });
  }, [reduceMotion]);
  const onLeave = useCallback(() => setTilt({ x: 0, y: 0 }), []);

  if (!owned) {
    return (
      <div className={`card card-locked card-${size}`}>
        <div className="locked-mark">?</div>
        <div className="locked-label">{def.label}</div>
      </div>
    );
  }

  const frontStyle = {
    background: `linear-gradient(155deg, ${shade(typeColor, 20)} 0%, ${typeColor} 45%, ${dark} 100%)`,
    transform: `perspective(700px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
  };

  return (
    <div
      ref={ref}
      className={`card card-${size} card-group-${def.group} ${card.prism ? "card-prismfx" : ""}`}
      style={frontStyle}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      {(def.group === "star" || def.group === "prism" || def.group === "gilded" || def.group === "champion") && <div className="card-shimmer" />}
      {(def.group === "prism" || def.group === "champion") && <div className="card-holo" />}
      {(def.group === "prism" || def.group === "gilded" || def.group === "champion") && (
        <div className="card-sparkles">
          {SPARKLE_POS.map((p, i) => (
            <span key={i} style={{ top: p.top, left: p.left, animationDelay: `${p.delay}s`, color: p.color }}>✦</span>
          ))}
        </div>
      )}
      {isNew && <div className="card-new-flag">NEW</div>}
      {count > 1 && <div className="card-count">×{count}</div>}
      <div className="card-top">
        <span className="card-tier-pips">{pips(card.tier)}</span>
        <span className="card-type-icon">{isHandler ? "🧭" : TYPE_MAP[card.type].icon}</span>
      </div>
      <div className="card-art">
        {(def.group === "star" || def.group === "prism" || def.group === "gilded" || def.group === "champion") && <div className="card-rays" />}
        <CreatureArt card={card} />
      </div>
      <div className="card-body">
        <div className="card-name">{card.name}</div>
        <div className="card-sub">{isHandler ? "Field Handler" : `HP ${card.hp}`}</div>
      </div>
      <div className="card-tier-label">{def.label}</div>
    </div>
  );
}

function CardBack({ size = "normal", onClick }) {
  return (
    <div className={`card card-${size} card-back`} onClick={onClick}>
      <div className="card-back-emblem">EW</div>
    </div>
  );
}

/* ============================== APP ============================== */

export default function App() {
  const pool = useMemo(buildCardPool, []);
  const [collection, setCollection] = useState({});
  const [packsOpened, setPacksOpened] = useState(0);
  const [battleWins, setBattleWins] = useState(0);
  const [screen, setScreen] = useState("home");
  const [pack, setPack] = useState(null); // { cards, isGodPack, isNew, phase: 'sequence'|'lineup', index, flipped }
  const [spotlight, setSpotlight] = useState(null);
  const [packShake, setPackShake] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const collectionRef = useRef({});
  const [filterType, setFilterType] = useState("all");
  const [filterTier, setFilterTier] = useState("all");
  const [visibleCount, setVisibleCount] = useState(120);
  const [saveStatus, setSaveStatus] = useState("idle"); // idle | saving | saved
  const [battlePhase, setBattlePhase] = useState("select"); // select | fight | result
  const [selectedTeamIds, setSelectedTeamIds] = useState([]);
  const [battle, setBattle] = useState(null);

  useEffect(() => {
    loadProgress().then((d) => {
      setCollection(d.collection || {});
      collectionRef.current = d.collection || {};
      setPacksOpened(d.packsOpened || 0);
      setBattleWins(d.battleWins || 0);
      setLoaded(true);
    });
  }, []);
  useEffect(() => { collectionRef.current = collection; }, [collection]);
  useEffect(() => { setVisibleCount(120); }, [filterType, filterTier]);

  const goHome = () => { setSpotlight(null); setScreen("home"); };
  const goBinder = () => { setSpotlight(null); setScreen("binder"); };
  const goBattle = () => { setSpotlight(null); setScreen("battle"); };

  const manualSave = async () => {
    setSaveStatus("saving");
    await saveProgress({ collection: collectionRef.current, packsOpened, battleWins });
    setSaveStatus("saved");
    setTimeout(() => setSaveStatus("idle"), 2000);
  };

  const openPack = () => {
    setPackShake(true);
    setTimeout(() => {
      const prev = collectionRef.current;
      const result = rollPack(pool);
      const sorted = [...result.cards].sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));
      const seen = new Set();
      const isNew = sorted.map((c) => {
        const n = !(prev[c.id] > 0) && !seen.has(c.id);
        seen.add(c.id);
        return n;
      });
      const nextCollection = { ...prev };
      sorted.forEach((c) => { nextCollection[c.id] = (nextCollection[c.id] || 0) + 1; });
      const nextPacksOpened = packsOpened + 1;
      setCollection(nextCollection);
      setPacksOpened(nextPacksOpened);
      saveProgress({ collection: nextCollection, packsOpened: nextPacksOpened, battleWins });
      setSpotlight(null);
      setPack({ cards: sorted, isGodPack: result.isGodPack, isNew, phase: "sequence", index: 0, flipped: false });
      setScreen("opening");
      setPackShake(false);
    }, 550);
  };

  const flipCurrent = () => {
    if (!pack || pack.flipped) return;
    const card = pack.cards[pack.index];
    setSpotlight(isRareOrBetter(card) ? colorForCard(card) : null);
    setPack({ ...pack, flipped: true });
  };
  const nextCard = () => {
    if (!pack) return;
    if (pack.index < pack.cards.length - 1) {
      setSpotlight(null);
      setPack({ ...pack, index: pack.index + 1, flipped: false });
    } else {
      setSpotlight(null);
      setPack({ ...pack, phase: "lineup" });
    }
  };
  const skipToLineup = () => {
    setSpotlight(null);
    setPack((p) => (p ? { ...p, phase: "lineup", flipped: true, index: p.cards.length - 1 } : p));
  };
  const closePack = () => { setSpotlight(null); setPack(null); setScreen("home"); };

  /* ---------- Battle ---------- */
  const ownedCreatures = pool
    .filter((c) => c.category === "creature" && collection[c.id] > 0)
    .sort((a, b) => TIER_ORDER.indexOf(b.tier) - TIER_ORDER.indexOf(a.tier))
    .slice(0, 150);

  const toggleTeamCard = (id) => {
    setSelectedTeamIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  };

  const startBattle = () => {
    const playerCards = selectedTeamIds.map((id) => pool.find((c) => c.id === id)).filter(Boolean);
    if (playerCards.length < 3) return;
    const aiCards = pickAiTeam(playerCards, pool);
    const mk = (c) => ({ card: c, hp: battleMaxHp(c), maxHp: battleMaxHp(c), atk: battleAtk(c) });
    setBattle({
      playerTeam: playerCards.map(mk),
      aiTeam: aiCards.map(mk),
      pIdx: 0, aIdx: 0,
      log: ["An opposing trainer challenges you to a battle!"],
      status: "ongoing",
      reward: null,
    });
    setBattlePhase("fight");
  };

  const playerAttack = () => {
    setBattle((prev) => {
      if (!prev || prev.status !== "ongoing") return prev;
      const attacker = prev.playerTeam[prev.pIdx];
      let aiTeam = [...prev.aiTeam];
      let defender = { ...aiTeam[prev.aIdx] };
      const mult = typeMultiplier(attacker.card.type, defender.card.type);
      const dmg = Math.max(3, Math.round(attacker.atk * (0.85 + Math.random() * 0.3) * mult));
      defender.hp = Math.max(0, defender.hp - dmg);
      aiTeam[prev.aIdx] = defender;
      const log = [...prev.log, `${attacker.card.name} hits ${defender.card.name} for ${dmg}${mult > 1 ? " — super effective!" : mult < 1 ? " — not very effective." : ""}`];

      let aIdx = prev.aIdx, status = "ongoing";
      if (defender.hp <= 0) {
        log.push(`${defender.card.name} is knocked out!`);
        const nextIdx = aiTeam.findIndex((m, i) => i !== prev.aIdx && m.hp > 0);
        if (nextIdx === -1) status = "won"; else aIdx = nextIdx;
      }

      let playerTeam = prev.playerTeam, pIdx = prev.pIdx;
      if (status === "ongoing") {
        const aiAttacker = aiTeam[aIdx];
        let pDefender = { ...playerTeam[pIdx] };
        const mult2 = typeMultiplier(aiAttacker.card.type, pDefender.card.type);
        const dmg2 = Math.max(3, Math.round(aiAttacker.atk * (0.85 + Math.random() * 0.3) * mult2));
        pDefender.hp = Math.max(0, pDefender.hp - dmg2);
        playerTeam = [...playerTeam];
        playerTeam[pIdx] = pDefender;
        log.push(`${aiAttacker.card.name} strikes back at ${pDefender.card.name} for ${dmg2}${mult2 > 1 ? " — super effective!" : mult2 < 1 ? " — not very effective." : ""}`);
        if (pDefender.hp <= 0) {
          log.push(`${pDefender.card.name} is knocked out!`);
          const nextP = playerTeam.findIndex((m, i) => i !== pIdx && m.hp > 0);
          if (nextP === -1) status = "lost"; else pIdx = nextP;
        }
      }
      return { ...prev, aiTeam, playerTeam, aIdx, pIdx, log: log.slice(-6), status };
    });
  };

  useEffect(() => {
    if (!battle || battle.status !== "won" || battle.reward) return;
    const championPool = pool.filter((c) => c.tier === "champion");
    const reward = championPool[Math.floor(Math.random() * championPool.length)];
    const prev = collectionRef.current;
    const isNewReward = !(prev[reward.id] > 0);
    const nextCollection = { ...prev, [reward.id]: (prev[reward.id] || 0) + 1 };
    const nextWins = battleWins + 1;
    setCollection(nextCollection);
    setBattleWins(nextWins);
    saveProgress({ collection: nextCollection, packsOpened, battleWins: nextWins });
    setBattle((p) => (p ? { ...p, reward: { ...reward, isNew: isNewReward } } : p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle && battle.status]);

  const resetBattle = () => { setBattle(null); setSelectedTeamIds([]); setBattlePhase("select"); };

  const uniqueOwned = Object.keys(collection).length;
  const totalCards = pool.length;
  const totalPulled = Object.values(collection).reduce((a, b) => a + b, 0);
  const pct = Math.round((uniqueOwned / totalCards) * 100);

  const filteredPool = pool.filter(
    (c) => (filterType === "all" || c.type === filterType) && (filterTier === "all" || c.tier === filterTier)
  );
  const visiblePool = filteredPool.slice(0, visibleCount);

  const bestCard = pack ? pack.cards[pack.cards.length - 1] : null;
  const currentCard = pack ? pack.cards[pack.index] : null;

  return (
    <div className="app">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500&display=swap');

        * { box-sizing: border-box; }
        .app {
          position: relative; min-height: 100vh; background: #0a0812;
          color: #f1eef7; font-family: 'Inter', sans-serif; padding-bottom: 40px; overflow: hidden;
        }
        button { font-family: inherit; cursor: pointer; }

        .bg-glow {
          position: fixed; inset: 0; pointer-events: none; z-index: 0; transition: background 0.8s ease;
        }
        .bg-base {
          position: fixed; inset: 0; pointer-events: none; z-index: 0;
          background: radial-gradient(ellipse at 50% -10%, #241b3d 0%, #0a0812 55%, #060509 100%);
        }
        .topbar, .home-wrap, .opening-wrap, .binder-wrap, .battle-wrap, .save-hint { position: relative; z-index: 1; }

        .topbar {
          display: flex; align-items: center; justify-content: space-between;
          padding: 18px 24px; flex-wrap: wrap; gap: 12px;
          border-bottom: 1px solid rgba(255,255,255,0.06);
        }
        .logo {
          font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 26px;
          letter-spacing: 2px; background: linear-gradient(90deg, #ff3ea5, #29e6d6);
          -webkit-background-clip: text; background-clip: text; color: transparent;
        }
        .nav-tabs { display: flex; gap: 8px; }
        .nav-tab {
          background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1);
          color: #cfc9de; padding: 8px 16px; border-radius: 999px; font-weight: 600;
          font-size: 13px; letter-spacing: 0.5px; transition: all 0.2s;
        }
        .nav-tab.active { background: linear-gradient(90deg, #ff3ea5, #7c3aed); color: #fff; border-color: transparent; }
        .stat-chips { display: flex; gap: 10px; align-items: center; font-family: 'JetBrains Mono', monospace; font-size: 12px; color: #9d96b5; }
        .stat-chip { background: rgba(255,255,255,0.04); padding: 6px 12px; border-radius: 8px; }
        .stat-chip b { color: #f1eef7; }
        .save-btn {
          background: rgba(41,230,214,0.12); border: 1px solid rgba(41,230,214,0.4); color: #7ff2e6;
          padding: 6px 14px; border-radius: 999px; font-weight: 600; font-size: 12px; font-family: 'Inter', sans-serif;
          transition: all 0.2s;
        }
        .save-btn:hover { background: rgba(41,230,214,0.22); }
        .save-btn:disabled { opacity: 0.7; cursor: default; }
        .save-hint { text-align: center; font-size: 10.5px; color: #55506b; padding: 6px 20px 0; }

        /* ---------- HOME ---------- */
        .home-wrap { display: flex; flex-direction: column; align-items: center; padding: 48px 20px 20px; }
        .pack-art {
          width: min(260px, 60vw); aspect-ratio: 5/7; border-radius: 18px;
          background: conic-gradient(from 200deg, #ff3ea5, #ffd23f, #29e6d6, #7c3aed, #ff3ea5);
          padding: 6px; box-shadow: 0 30px 60px -20px rgba(124,58,237,0.5), 0 0 0 1px rgba(255,255,255,0.08);
        }
        .pack-art.shaking { animation: packshake 0.55s cubic-bezier(.36,.07,.19,.97); }
        @keyframes packshake {
          10%,90% { transform: translateX(-2px) rotate(-1deg); }
          20%,80% { transform: translateX(4px) rotate(2deg); }
          30%,50%,70% { transform: translateX(-8px) rotate(-4deg) scale(1.02); }
          40%,60% { transform: translateX(8px) rotate(4deg) scale(1.02); }
          100% { transform: translateX(0) rotate(0); }
        }
        .pack-art-inner {
          width: 100%; height: 100%; border-radius: 14px; background: #0d0a17;
          display: flex; flex-direction: column; align-items: center; justify-content: center;
          gap: 10px; position: relative; overflow: hidden;
        }
        .pack-art-inner::before {
          content: ''; position: absolute; inset: 0;
          background: radial-gradient(circle at 50% 30%, rgba(255,62,165,0.25), transparent 60%);
        }
        .pack-brand { font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 15px; letter-spacing: 4px; color: #efe9ff; z-index: 1; }
        .pack-icons { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; max-width: 140px; z-index: 1; font-size: 15px; opacity: 0.85; }
        .pack-label { font-size: 11px; letter-spacing: 3px; color: #a99fcf; z-index: 1; }

        .open-btn {
          margin-top: 26px; padding: 14px 38px; border: none; border-radius: 999px;
          background: linear-gradient(90deg, #ff3ea5, #7c3aed 55%, #29e6d6);
          color: #fff; font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 17px;
          letter-spacing: 1.5px; box-shadow: 0 12px 30px -10px rgba(255,62,165,0.6);
          transition: transform 0.15s;
        }
        .open-btn:hover { transform: translateY(-2px); }
        .open-btn:disabled { opacity: 0.5; cursor: default; transform: none; }

        .home-stats { display: flex; gap: 26px; margin-top: 34px; flex-wrap: wrap; justify-content: center; }
        .home-stat { text-align: center; }
        .home-stat .num { font-family: 'JetBrains Mono', monospace; font-size: 22px; font-weight: 600; color: #fff; }
        .home-stat .lbl { font-size: 11px; letter-spacing: 1.5px; color: #948dae; text-transform: uppercase; margin-top: 2px; }

        .odds-note { margin-top: 40px; max-width: 480px; text-align: center; color: #7d7594; font-size: 12.5px; line-height: 1.6; }

        /* ---------- CARD ---------- */
        .card {
          position: relative; border-radius: 12px; overflow: hidden;
          display: flex; flex-direction: column; gap: 4px;
          padding: 10px; user-select: none; will-change: transform;
          border: 2px solid rgba(255,255,255,0.35);
        }
        .card-normal { width: 132px; height: 185px; }
        .card-small { width: 96px; height: 134px; }
        .card-large { width: min(240px, 78vw); aspect-ratio: 5/7; height: auto; padding: 16px; }
        .card-large .card-name { font-size: 19px; }
        .card-large .card-sub { font-size: 13px; }
        .card-large .card-tier-label { font-size: 11px; padding: 4px 8px; }
        .card-large .card-type-icon { font-size: 20px; }
        .card-large .card-tier-pips { font-size: 14px; }

        .card-group-base { border-color: rgba(255,255,255,0.25); }
        .card-group-star { border-color: #e8e2f5; animation: star-pulse 2.6s ease-in-out infinite; }
        .card-group-prism { border-color: #29e6d6; animation: prism-pulse 3s ease-in-out infinite; }
        .card-group-gilded { border-color: #f0b429; border-width: 3px; animation: gilded-pulse 2.2s ease-in-out infinite; }
        @keyframes star-pulse {
          0%,100% { box-shadow: 0 0 18px -4px rgba(255,255,255,0.4); }
          50% { box-shadow: 0 0 30px 0px rgba(255,255,255,0.75); }
        }
        @keyframes prism-pulse {
          0%,100% { box-shadow: 0 0 22px -4px rgba(41,230,214,0.65); }
          33% { box-shadow: 0 0 28px 0px rgba(255,62,165,0.6); }
          66% { box-shadow: 0 0 28px 0px rgba(124,58,237,0.65); }
        }
        @keyframes gilded-pulse {
          0%,100% { box-shadow: 0 0 26px -2px rgba(240,180,41,0.75), 0 0 0 1px rgba(255,235,180,0.35) inset; }
          50% { box-shadow: 0 0 46px 4px rgba(255,220,140,0.95), 0 0 0 2px rgba(255,244,210,0.65) inset; }
        }

        .card-art { position: relative; flex: 1; display: flex; align-items: center; justify-content: center; z-index: 2; min-height: 0; }
        .creature-svg { position: relative; z-index: 2; width: 76%; height: 76%; filter: drop-shadow(0 4px 6px rgba(0,0,0,0.4)); }
        .card-small .creature-svg { width: 84%; height: 84%; }
        .card-rays {
          position: absolute; z-index: 1; width: 92%; height: 92%; margin: auto; inset: 0; border-radius: 50%;
          background: repeating-conic-gradient(from 0deg, rgba(255,255,255,0.28) 0deg 4deg, transparent 4deg 18deg);
          animation: holo-spin 10s linear infinite; opacity: 0.55; pointer-events: none;
        }

        .card-sparkles { position: absolute; inset: 0; pointer-events: none; z-index: 3; }
        .card-sparkles span {
          position: absolute; font-size: 10px; opacity: 0; text-shadow: 0 0 5px currentColor;
          animation: twinkle 2.4s ease-in-out infinite;
        }
        @keyframes twinkle {
          0%, 100% { opacity: 0; transform: scale(0.3) rotate(0deg); }
          50% { opacity: 1; transform: scale(1.15) rotate(45deg); }
        }

        .card-shimmer {
          position: absolute; inset: 0; pointer-events: none; mix-blend-mode: overlay;
          background: linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.65) 48%, transparent 62%);
          background-size: 250% 250%; animation: shimmer 3.2s ease-in-out infinite;
        }
        @keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -50% 0; } }
        .card-holo {
          position: absolute; inset: 0; pointer-events: none; opacity: 0.55; mix-blend-mode: color-dodge;
          background: conic-gradient(from 0deg, #ff3ea5, #ffd23f, #29e6d6, #7c3aed, #ff3ea5);
          animation: holo-spin 5s linear infinite;
        }
        @keyframes holo-spin { to { transform: rotate(360deg); } }
        .card-group-star .card-name, .card-group-prism .card-name {
          text-shadow: 0 0 8px rgba(255,255,255,0.65), 0 1px 4px rgba(0,0,0,0.6);
        }
        .card-group-gilded .card-name {
          color: #fff8e1; text-shadow: 0 0 10px rgba(255,215,120,0.95), 0 1px 4px rgba(0,0,0,0.6);
        }
        .card-group-gilded .card-tier-label {
          background: linear-gradient(90deg, #8a660f, #f0b429 50%, #8a660f); color: #241a02; font-weight: 700;
        }
        .card-group-champion { border-color: #fff; border-width: 3px; animation: champion-pulse 2.1s ease-in-out infinite; }
        @keyframes champion-pulse {
          0%,100% { box-shadow: 0 0 28px 0 rgba(255,62,165,0.75); }
          25% { box-shadow: 0 0 32px 2px rgba(255,210,63,0.8); }
          50% { box-shadow: 0 0 36px 4px rgba(41,230,214,0.85); }
          75% { box-shadow: 0 0 32px 2px rgba(124,58,237,0.8); }
        }
        .card-group-champion .card-name { color: #fff; text-shadow: 0 0 12px rgba(255,255,255,0.9), 0 1px 4px rgba(0,0,0,0.6); }
        .card-group-champion .card-tier-label {
          background: linear-gradient(90deg, #ff3ea5, #ffd23f, #29e6d6, #7c3aed); color: #1a1220; font-weight: 700;
        }

        .card-top { display: flex; justify-content: space-between; align-items: center; z-index: 2; }
        .card-tier-pips { font-size: 11px; letter-spacing: 1px; text-shadow: 0 1px 3px rgba(0,0,0,0.6); }
        .card-type-icon { font-size: 16px; filter: drop-shadow(0 1px 2px rgba(0,0,0,0.5)); }
        .card-name { font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 14px; line-height: 1.1; text-shadow: 0 1px 4px rgba(0,0,0,0.6); }
        .card-sub { font-family: 'JetBrains Mono', monospace; font-size: 10.5px; color: rgba(255,255,255,0.85); margin-top: 3px; z-index: 2; }
        .card-tier-label {
          z-index: 2; font-size: 9px; letter-spacing: 1px; text-transform: uppercase;
          background: rgba(0,0,0,0.35); border-radius: 5px; padding: 3px 6px; align-self: flex-start;
        }
        .card-new-flag {
          position: absolute; top: 8px; right: -26px; transform: rotate(40deg);
          background: #ffd23f; color: #1a1408; font-size: 9px; font-weight: 700;
          padding: 2px 30px; z-index: 3; letter-spacing: 1px;
        }
        .card-count {
          position: absolute; bottom: 8px; right: 8px; background: rgba(0,0,0,0.55);
          border-radius: 999px; padding: 2px 8px; font-size: 10px; font-family: 'JetBrains Mono', monospace; z-index: 3;
        }

        .card-locked {
          background: repeating-linear-gradient(135deg, #17131f, #17131f 8px, #1d1826 8px, #1d1826 16px);
          border-color: rgba(255,255,255,0.08); align-items: center; justify-content: center; gap: 6px;
        }
        .locked-mark { font-family: 'Rajdhani', sans-serif; font-size: 30px; color: #3d3752; font-weight: 700; }
        .locked-label { font-size: 9px; color: #4a4460; letter-spacing: 1px; text-transform: uppercase; }

        .card-back {
          background: linear-gradient(155deg, #2a2050, #120e24); align-items: center; justify-content: center;
          border-color: rgba(255,255,255,0.15); cursor: pointer; transition: transform 0.15s;
        }
        .card-back:hover { transform: translateY(-4px); }
        .card-back-emblem {
          font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 26px; letter-spacing: 1px;
          color: rgba(255,255,255,0.5); border: 2px solid rgba(255,255,255,0.25); border-radius: 50%;
          width: 52px; height: 52px; display: flex; align-items: center; justify-content: center;
        }

        /* ---------- OPENING ---------- */
        .opening-wrap { padding: 40px 20px; display: flex; flex-direction: column; align-items: center; }
        .god-banner {
          font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 22px; letter-spacing: 4px;
          background: conic-gradient(from 0deg, #ff3ea5, #ffd23f, #29e6d6, #7c3aed, #ff3ea5);
          -webkit-background-clip: text; background-clip: text; color: transparent;
          animation: holo-spin 4s linear infinite reverse; margin-bottom: 18px; text-align: center;
        }
        .sequence-progress { font-family: 'JetBrains Mono', monospace; font-size: 12px; color: #948dae; margin-bottom: 18px; letter-spacing: 1px; }
        .sequence-stage { display: flex; justify-content: center; align-items: center; min-height: 320px; }
        .tap-hint { font-size: 12px; color: #7d7594; letter-spacing: 0.5px; }

        .reveal-grid {
          display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; justify-items: center;
          max-width: 640px;
        }
        @media (max-width: 560px) { .reveal-grid { grid-template-columns: repeat(2, 1fr); } }

        .opening-actions { display: flex; gap: 14px; margin-top: 26px; flex-wrap: wrap; justify-content: center; align-items: center; }
        .ghost-btn {
          background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.18); color: #e9e5f5;
          padding: 11px 24px; border-radius: 999px; font-weight: 600; font-size: 13.5px; letter-spacing: 0.5px;
        }
        .ghost-btn:hover { background: rgba(255,255,255,0.12); }
        .primary-btn { background: linear-gradient(90deg, #ff3ea5, #7c3aed); border: none; color: #fff; }
        .best-pull-banner {
          margin-top: 26px; text-align: center; color: #cfc9de; font-size: 13px;
          background: rgba(255,255,255,0.04); padding: 12px 20px; border-radius: 12px;
        }
        .best-pull-banner b { color: #fff; font-family: 'Rajdhani', sans-serif; font-size: 16px; }

        /* ---------- BINDER ---------- */
        .binder-wrap { padding: 28px 20px; max-width: 980px; margin: 0 auto; }
        .binder-header { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 10px; margin-bottom: 18px; }
        .binder-title { font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 22px; }
        .binder-pct { font-family: 'JetBrains Mono', monospace; color: #29e6d6; font-size: 13px; }
        .filter-row { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 22px; align-items: center; }
        .type-pill {
          border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.04);
          border-radius: 999px; padding: 6px 12px; font-size: 13px; color: #cfc9de; display: flex; gap: 5px; align-items: center;
        }
        .type-pill.active { background: rgba(255,255,255,0.16); color: #fff; border-color: rgba(255,255,255,0.3); }
        .tier-select {
          background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.15); color: #e9e5f5;
          border-radius: 999px; padding: 6px 14px; font-size: 13px;
        }
        .binder-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 14px; }
        .binder-footer { display: flex; flex-direction: column; align-items: center; gap: 10px; margin-top: 24px; }
        .binder-count { font-size: 12px; color: #7d7594; font-family: 'JetBrains Mono', monospace; }

        /* ---------- BATTLE ---------- */
        .battle-wrap { padding: 28px 20px; max-width: 720px; margin: 0 auto; display: flex; flex-direction: column; align-items: center; }
        .battle-sub { color: #948dae; font-size: 13px; margin: 6px 0 18px; text-align: center; }
        .battle-select-grid { width: 100%; max-height: 420px; overflow-y: auto; padding: 4px; margin-bottom: 8px; }
        .team-pick { cursor: pointer; border-radius: 12px; padding: 3px; transition: transform 0.15s; }
        .team-pick:hover { transform: translateY(-3px); }
        .team-pick.picked { background: linear-gradient(90deg, #ff3ea5, #29e6d6); box-shadow: 0 0 0 2px rgba(255,255,255,0.4); }
        .battle-side-label { font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #7d7594; margin: 6px 0; }
        .battle-row { display: flex; gap: 14px; justify-content: center; flex-wrap: wrap; margin-bottom: 6px; }
        .battle-slot { display: flex; flex-direction: column; align-items: center; gap: 5px; transition: opacity 0.3s, filter 0.3s; }
        .battle-slot.ko { opacity: 0.3; filter: grayscale(1); }
        .battle-slot.active .card { box-shadow: 0 0 0 3px #ffd23f, 0 0 22px rgba(255,210,63,0.6); }
        .hp-bar { width: 88px; height: 7px; border-radius: 999px; background: rgba(255,255,255,0.12); overflow: hidden; }
        .hp-fill { height: 100%; background: #22c55e; transition: width 0.4s ease, background 0.4s ease; }
        .hp-text { font-family: 'JetBrains Mono', monospace; font-size: 10px; color: #a99fcf; }
        .battle-log {
          width: 100%; max-width: 460px; background: rgba(255,255,255,0.04); border-radius: 12px;
          padding: 12px 16px; margin: 16px 0; font-size: 12.5px; color: #cfc9de; line-height: 1.7;
          min-height: 80px; max-height: 140px; overflow-y: auto;
        }

        @media (prefers-reduced-motion: reduce) {
          .card-shimmer, .card-holo, .god-banner, .card-rays, .card-sparkles span,
          .card-group-star, .card-group-prism, .card-group-gilded, .card-group-champion { animation: none !important; }
        }
      `}</style>

      <div className="bg-base" />
      <div className="bg-glow" style={{ background: spotlight ? `radial-gradient(circle at 50% 32%, ${spotlight}66, transparent 70%)` : "transparent" }} />

      <div className="topbar">
        <div className="logo">EMBERWILD</div>
        <div className="nav-tabs">
          <button className={`nav-tab ${screen === "home" || screen === "opening" ? "active" : ""}`} onClick={goHome}>Packs</button>
          <button className={`nav-tab ${screen === "battle" ? "active" : ""}`} onClick={goBattle}>Battle</button>
          <button className={`nav-tab ${screen === "binder" ? "active" : ""}`} onClick={goBinder}>Binder</button>
        </div>
        <div className="stat-chips">
          <div className="stat-chip">Packs <b>{packsOpened}</b></div>
          <div className="stat-chip">Wins <b>{battleWins}</b></div>
          <div className="stat-chip">Dex <b>{uniqueOwned}/{totalCards}</b></div>
          <button className="save-btn" onClick={manualSave} disabled={saveStatus === "saving"}>
            {saveStatus === "saving" ? "Saving…" : saveStatus === "saved" ? "Saved ✓" : "💾 Save"}
          </button>
        </div>
      </div>
      <div className="save-hint">Your collection, packs, and wins save automatically — this button just confirms it.</div>

      {screen === "home" && (
        <div className="home-wrap">
          <div className={`pack-art ${packShake ? "shaking" : ""}`}>
            <div className="pack-art-inner">
              <div className="pack-brand">EMBERWILD</div>
              <div className="pack-icons">{TYPES.map((t) => <span key={t.id}>{t.icon}</span>)}</div>
              <div className="pack-label">BOOSTER PACK · 8 CARDS</div>
            </div>
          </div>
          <button className="open-btn" onClick={openPack} disabled={!loaded || packShake}>
            {packShake ? "Opening…" : "Open Pack"}
          </button>
          <div className="home-stats">
            <div className="home-stat"><div className="num">{packsOpened}</div><div className="lbl">Packs Opened</div></div>
            <div className="home-stat"><div className="num">{totalPulled}</div><div className="lbl">Cards Pulled</div></div>
            <div className="home-stat"><div className="num">{pct}%</div><div className="lbl">Dex Complete</div></div>
          </div>
          <div className="odds-note">
            1,085 creatures are spread across 11 types and the full rarity ladder. Cards are revealed one at a time,
            weakest first — the rarest pull in the pack always comes last. Land a Rare or better and the whole screen
            washes in that card's color. Every pack also has a 1-in-200 shot at becoming a Rare Pack, turning all 8 slots
            into Star, Prism, or Gilded pulls.
          </div>
        </div>
      )}

      {screen === "opening" && pack && pack.phase === "sequence" && (
        <div className="opening-wrap">
          {pack.isGodPack && <div className="god-banner">✦ RARE PACK ✦</div>}
          <div className="sequence-progress">CARD {pack.index + 1} / {pack.cards.length}</div>
          <div className="sequence-stage">
            {!pack.flipped ? (
              <CardBack size="large" onClick={flipCurrent} />
            ) : (
              <div onClick={nextCard} style={{ cursor: "pointer" }}>
                <Card card={currentCard} count={collection[currentCard.id]} isNew={pack.isNew[pack.index]} size="large" />
              </div>
            )}
          </div>
          <div className="opening-actions">
            {pack.flipped ? (
              <button className="ghost-btn primary-btn" onClick={nextCard}>
                {pack.index < pack.cards.length - 1 ? "Next Card" : "View Full Pack"}
              </button>
            ) : (
              <div className="tap-hint">Tap the card to reveal it</div>
            )}
            <button className="ghost-btn" onClick={skipToLineup}>Skip ▶</button>
          </div>
        </div>
      )}

      {screen === "opening" && pack && pack.phase === "lineup" && (
        <div className="opening-wrap">
          {pack.isGodPack && <div className="god-banner">✦ RARE PACK ✦</div>}
          <div className="reveal-grid">
            {pack.cards.map((c, i) => (
              <Card key={i} card={c} count={collection[c.id]} isNew={pack.isNew[i]} />
            ))}
          </div>
          <div className="opening-actions">
            <button className="ghost-btn" onClick={closePack}>Back to Packs</button>
          </div>
          {bestCard && (
            <div className="best-pull-banner">Best pull: <b>{bestCard.name}</b> — {TIER_MAP[bestCard.tier].label}</div>
          )}
        </div>
      )}

      {screen === "battle" && battlePhase === "select" && (
        <div className="battle-wrap">
          <div className="binder-title">Choose Your Team</div>
          <div className="battle-sub">Pick 3 creatures from your collection ({selectedTeamIds.length}/3 selected)</div>
          {ownedCreatures.length < 3 ? (
            <div className="odds-note">You need at least 3 creatures to battle — open a few packs first!</div>
          ) : (
            <>
              <div className="binder-grid battle-select-grid">
                {ownedCreatures.map((c) => (
                  <div
                    key={c.id}
                    className={`team-pick ${selectedTeamIds.includes(c.id) ? "picked" : ""}`}
                    onClick={() => toggleTeamCard(c.id)}
                  >
                    <Card card={c} size="small" count={collection[c.id]} />
                  </div>
                ))}
              </div>
              <div className="opening-actions">
                <button className="open-btn" onClick={startBattle} disabled={selectedTeamIds.length !== 3}>
                  Start Battle
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {screen === "battle" && battlePhase === "fight" && battle && (
        <div className="battle-wrap">
          <div className="battle-side-label">Opponent</div>
          <div className="battle-row">
            {battle.aiTeam.map((m, i) => (
              <div key={i} className={`battle-slot ${i === battle.aIdx ? "active" : ""} ${m.hp <= 0 ? "ko" : ""}`}>
                <Card card={m.card} size="small" />
                <div className="hp-bar"><div className="hp-fill" style={{ width: `${Math.max(0, (m.hp / m.maxHp) * 100)}%`, background: hpColor(m.hp / m.maxHp) }} /></div>
                <div className="hp-text">{Math.max(0, m.hp)}/{m.maxHp}</div>
              </div>
            ))}
          </div>

          <div className="battle-log">
            {battle.log.map((l, i) => <div key={i}>{l}</div>)}
          </div>

          <div className="battle-row">
            {battle.playerTeam.map((m, i) => (
              <div key={i} className={`battle-slot ${i === battle.pIdx ? "active" : ""} ${m.hp <= 0 ? "ko" : ""}`}>
                <Card card={m.card} size="small" />
                <div className="hp-bar"><div className="hp-fill" style={{ width: `${Math.max(0, (m.hp / m.maxHp) * 100)}%`, background: hpColor(m.hp / m.maxHp) }} /></div>
                <div className="hp-text">{Math.max(0, m.hp)}/{m.maxHp}</div>
              </div>
            ))}
          </div>
          <div className="battle-side-label">Your Team</div>

          <div className="opening-actions">
            {battle.status === "ongoing" ? (
              <button className="open-btn" onClick={playerAttack}>Attack!</button>
            ) : (
              <button className="ghost-btn primary-btn" onClick={() => setBattlePhase("result")}>Continue</button>
            )}
          </div>
        </div>
      )}

      {screen === "battle" && battlePhase === "result" && battle && (
        <div className="battle-wrap">
          {battle.status === "won" ? (
            <>
              <div className="god-banner">✦ VICTORY ✦</div>
              <div className="battle-sub">You won the battle and earned an exclusive Champion pull!</div>
              {battle.reward && (
                <div className="sequence-stage">
                  <Card card={battle.reward} size="large" isNew={battle.reward.isNew} count={collection[battle.reward.id]} />
                </div>
              )}
            </>
          ) : (
            <>
              <div className="binder-title">Defeated…</div>
              <div className="battle-sub">Your team was knocked out. Build a stronger squad and try again.</div>
            </>
          )}
          <div className="opening-actions">
            <button className="ghost-btn primary-btn" onClick={resetBattle}>Battle Again</button>
            <button className="ghost-btn" onClick={goHome}>Back to Packs</button>
          </div>
        </div>
      )}

      {screen === "binder" && (
        <div className="binder-wrap">
          <div className="binder-header">
            <div className="binder-title">Collection Binder</div>
            <div className="binder-pct">{uniqueOwned} / {totalCards} unique — {pct}%</div>
          </div>
          <div className="filter-row">
            <button className={`type-pill ${filterType === "all" ? "active" : ""}`} onClick={() => setFilterType("all")}>All</button>
            {TYPES.map((t) => (
              <button key={t.id} className={`type-pill ${filterType === t.id ? "active" : ""}`} onClick={() => setFilterType(t.id)}>
                {t.icon} {t.name}
              </button>
            ))}
            <select className="tier-select" value={filterTier} onChange={(e) => setFilterTier(e.target.value)}>
              <option value="all">All Rarities</option>
              {TIER_DEFS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </div>
          <div className="binder-grid">
            {visiblePool.map((c) => (
              <Card key={c.id} card={c} size="small" owned={!!collection[c.id]} count={collection[c.id] || 0} />
            ))}
          </div>
          <div className="binder-footer">
            <div className="binder-count">Showing {visiblePool.length} of {filteredPool.length}</div>
            {filteredPool.length > visibleCount && (
              <button className="ghost-btn" onClick={() => setVisibleCount((v) => v + 120)}>Show More</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
