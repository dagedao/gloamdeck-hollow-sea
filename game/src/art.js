// Hand-drawn SVG silhouettes for every creature and small icon in the game.
// Each enemy is layered shapes in its own hue so the battlefield reads at a
// glance, even shrunk into a contact sheet.

const ICON_PATHS = {
  flame: "M12 2c1 4-3 5-3 8a3 3 0 0 0 6 0c0-1-.5-2-1-3 2.5 1.6 4 4 4 6.5A6 6 0 0 1 6 13.5C6 8 11 6 12 2z",
  shield: "M12 2l8 3v6c0 5-3.5 8.5-8 11-4.5-2.5-8-6-8-11V5z",
  wave: "M2 14c3-4 6-4 10 0s7 4 10 0v4c-3 4-6 4-10 0S5 14 2 18zM2 7c3-4 6-4 10 0s7 4 10 0v3c-3 4-6 4-10 0S5 7 2 11z",
  knife: "M20 3c-6 1-11 6-13 12l-3 3 2 2 3-3C15 15 20 9 21 3zM4 16l4 4-2 2-4-4z",
  mist: "M4 8h13a3 3 0 1 0-3-3M2 13h16a3 3 0 1 1-3 3M5 18h10",
  venom: "M12 2s6 7 6 12a6 6 0 1 1-12 0c0-5 6-12 6-12z",
  forge: "M4 20h16M6 20v-4l3-6h6l3 6v4M9 10V4h6v6",
  hammer: "M14 3l7 7-3 3-7-7zM11 9L3 17l4 4 8-8z",
  lantern: "M9 2h6M10 5h4l1 3v9l-1 3h-4l-1-3V8zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  spark: "M13 2L4 14h6l-1 8 9-12h-6z",
  wind: "M3 8h11a3 3 0 1 0-3-3M2 13h15a3 3 0 1 1-3 3M4 18h7",
  eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  hook: "M15 3v9a5 5 0 1 1-5-5M15 3l4 3M15 3L11 6",
  drop: "M12 2s6 7 6 12a6 6 0 1 1-12 0c0-5 6-12 6-12z",
  bell: "M12 3a6 6 0 0 1 6 6c0 4 1 5 2 6H4c1-1 2-2 2-6a6 6 0 0 1 6-6zM10 19a2 2 0 0 0 4 0",
  heart: "M12 21s-8-4.7-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6.3-8 11-8 11z",
  spike: "M12 2l2 8 7-4-4 7 5 3-8 1-2 5-2-5-8-1 5-3-4-7 7 4z",
  axe: "M14 3c4 1 7 4 8 8l-6 2c-1-3-2-6-2-10zM13 6L4 20l3 2 8-13z",
  sun: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v3M12 19v3M2 12h3M19 12h3M4.5 4.5l2 2M17.5 17.5l2 2M19.5 4.5l-2 2M6.5 17.5l-2 2",
  coin: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v10M15 9.5c-.6-1-1.7-1.5-3-1.5-1.8 0-3 .9-3 2.2 0 3 6 1.6 6 3.6 0 1.3-1.3 2.2-3 2.2-1.4 0-2.6-.6-3.2-1.7",
  swords: "M4 3l11 11M20 3L9 14M4 3v4M4 3h4M20 3v4M20 3h-4M14 15l5 5-2 2-5-5zM10 15l-5 5 2 2 5-5z",
  skull: "M12 3a8 8 0 0 1 8 8c0 3-1.5 4.5-3 5.5V20h-3v-3h-4v3H7v-3.5C5.5 15.5 4 14 4 11a8 8 0 0 1 8-8zM9 11a1.6 1.6 0 1 0 0 .01M15 11a1.6 1.6 0 1 0 0 .01",
  camp: "M12 4L3 20h18zM12 12l-4 8h8z",
  question: "M9 9a3 3 0 1 1 4.5 2.6c-1 .5-1.5 1.2-1.5 2.4M12 18.5a.8.8 0 1 0 0 .01",
  chest: "M3 10h18v9H3zM3 10c0-3 4-5 9-5s9 2 9 5M10 13h4v4h-4z",
  crown: "M3 18h18M4 18L3 8l6 4 3-7 3 7 6-4-1 10z",
  book: "M5 3h13v18H5zM5 3v18M9 8h6M9 12h6",
  boat: "M4 15h16l-3 5H7zM12 15V4l6 8h-6M12 7L7 12h5",
  shrine: "M12 2l8 6H4zM6 10v9M12 10v9M18 10v9M3 21h18",
};

export function icon(name, size = 20) {
  const path = ICON_PATHS[name] || ICON_PATHS.spark;
  const stroked = ["mist", "wind", "eye", "hook", "coin", "swords", "question", "book", "boat", "shrine", "sun", "lantern"].includes(name);
  const paint = stroked
    ? 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'
    : 'fill="currentColor"';
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" ${paint} aria-hidden="true"><path d="${path}"/></svg>`;
}

// Layered creature silhouettes. `c` main, `d` dark, `l` light, `e` eye glow.
function creature(kind, hue) {
  const c = `hsl(${hue} 45% 42%)`;
  const d = `hsl(${hue} 50% 24%)`;
  const l = `hsl(${hue} 65% 68%)`;
  const e = `hsl(${(hue + 40) % 360} 95% 72%)`;
  const eyes = (x1, x2, y, r = 4) =>
    `<circle cx="${x1}" cy="${y}" r="${r}" fill="${e}"/><circle cx="${x2}" cy="${y}" r="${r}" fill="${e}"/>`;
  switch (kind) {
    case "rat":
      return `<path d="M18 118 Q6 92 30 76 Q44 40 84 34 Q128 30 140 62 L168 78 L140 88 Q146 118 118 128 L40 130 Q22 128 18 118Z" fill="${c}"/>
        <path d="M52 44 Q40 16 62 12 Q78 20 68 42Z" fill="${d}"/><path d="M56 38 Q50 22 61 20 Q69 26 63 38Z" fill="${l}"/>
        <circle cx="126" cy="66" r="5" fill="${e}"/>
        <path d="M168 78 l14 4-13 5z" fill="${l}"/><path d="M148 88 l3 12 6-11z" fill="#f4ead2"/>
        <path d="M44 62 Q70 44 104 46M40 84 Q72 68 112 72" stroke="${d}" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.7"/>
        <path d="M20 120 Q-6 128 4 142" stroke="${d}" stroke-width="6" fill="none" stroke-linecap="round"/>
        <path d="M50 130v10M112 130v10" stroke="${d}" stroke-width="7" stroke-linecap="round"/>`;
    case "cultist":
      return `<path d="M90 12 Q128 30 126 78 L138 142 L42 142 L54 78 Q52 30 90 12Z" fill="${d}"/>
        <path d="M90 26 Q114 40 112 74 Q90 92 68 74 Q66 40 90 26Z" fill="${c}"/>${eyes(79, 101, 62, 4.5)}
        <path d="M78 84 Q90 90 102 84" stroke="${l}" stroke-width="3" fill="none"/>
        <path d="M58 142 Q90 126 122 142" fill="${c}"/><circle cx="90" cy="112" r="9" fill="none" stroke="${e}" stroke-width="3"/>`;
    case "slime":
      return `<path d="M28 142 Q18 84 56 56 Q74 24 104 34 Q146 46 150 92 Q158 128 140 142Z" fill="${c}" opacity="0.92"/>
        <ellipse cx="70" cy="66" rx="20" ry="12" fill="${l}" opacity="0.55"/>${eyes(74, 110, 96, 6)}
        <path d="M76 118 Q92 128 108 118" stroke="${d}" stroke-width="5" fill="none" stroke-linecap="round"/>
        <circle cx="52" cy="112" r="7" fill="${l}" opacity="0.6"/><circle cx="128" cy="80" r="5" fill="${l}" opacity="0.6"/>`;
    case "wraith":
      return `<path d="M90 14 Q126 34 122 84 L132 140 L112 122 L98 142 L84 120 L68 140 L56 118 L46 136 L56 82 Q54 34 90 14Z" fill="${c}" opacity="0.9"/>
        <path d="M90 30 Q110 44 108 72 Q90 86 72 72 Q70 44 90 30Z" fill="${d}"/>${eyes(80, 100, 60, 4.5)}
        <rect x="118" y="86" width="26" height="34" rx="5" fill="none" stroke="${l}" stroke-width="4"/>
        <circle cx="131" cy="103" r="7" fill="${e}"/><path d="M131 86V74" stroke="${l}" stroke-width="4"/>`;
    case "knight":
      return `<path d="M62 142 L66 78 L114 78 L118 142Z" fill="${d}"/><path d="M90 14 Q118 20 118 52 L112 76 L68 76 L62 52 Q62 20 90 14Z" fill="${c}"/>
        <path d="M90 14 Q104 2 122 8 Q106 16 100 30Z" fill="${l}"/><rect x="72" y="48" width="36" height="7" rx="3" fill="${e}"/>
        <path d="M66 84 L34 74 L38 122 L64 132Z" fill="${c}"/><path d="M118 82 L146 40 l8 6 L128 92Z" fill="${l}"/>
        <circle cx="90" cy="104" r="10" fill="${l}"/>`;
    case "serpent":
      return `<path d="M30 142 Q20 104 62 100 Q108 96 104 66 Q102 40 132 30" stroke="${c}" stroke-width="26" fill="none" stroke-linecap="round"/>
        <ellipse cx="140" cy="30" rx="24" ry="17" fill="${c}"/><path d="M158 24 l22 8-22 8z" fill="${d}"/>
        <circle cx="146" cy="24" r="4.5" fill="${e}"/><path d="M176 34 l14-4M176 34 l14 5" stroke="#e25563" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M52 112 q10-8 20 0M84 104 q10-8 20 0" stroke="${l}" stroke-width="4" fill="none"/>`;
    case "golem":
      return `<path d="M52 142 L56 84 L40 62 L58 34 L84 44 L104 30 L130 48 L124 82 L132 142Z" fill="${c}"/>
        <path d="M66 44 L90 34 L112 48 L108 76 L72 76Z" fill="${d}"/>${eyes(80, 100, 58, 4.5)}
        <path d="M74 92 l14 12-8 16M112 88 l-10 18 12 10" stroke="${e}" stroke-width="4" fill="none" stroke-linecap="round"/>
        <path d="M40 62 L18 104 l20 8 14-28M130 52 L156 92 l-18 12-16-30" fill="${d}"/>`;
    case "fiend":
      return `<path d="M90 10 L128 34 L120 96 L90 144 L60 96 L52 34Z" fill="${c}"/>
        <path d="M90 24 L114 42 L108 88 L90 122 L72 88 L66 42Z" fill="${l}" opacity="0.5"/>
        ${eyes(78, 102, 62, 5)}<path d="M74 88 L84 80 L92 90 L100 80 L108 88" stroke="${d}" stroke-width="4" fill="none" stroke-linejoin="round"/>
        <path d="M52 34 L26 18 L40 52M128 34 L154 18 L140 52" fill="${d}"/>`;
    case "priest":
      return `<path d="M90 12 Q124 28 122 72 L134 142 L46 142 L58 72 Q56 28 90 12Z" fill="${d}"/>
        <circle cx="90" cy="52" r="24" fill="${c}"/>${eyes(81, 99, 50, 4)}
        <path d="M80 66 Q90 60 100 66" stroke="${l}" stroke-width="3.5" fill="none"/>
        <path d="M90 82 v44M74 98 h32" stroke="${e}" stroke-width="5" stroke-linecap="round"/>
        <path d="M58 142 Q90 128 122 142" fill="${c}"/>`;
    case "harpy":
      return `<path d="M90 40 Q112 52 110 88 L118 142 L62 142 L70 88 Q68 52 90 40Z" fill="${c}"/>
        <circle cx="90" cy="34" r="19" fill="${l}"/>${eyes(83, 97, 32, 3.5)}
        <path d="M90 38 l-6 10 h12z" fill="${d}"/>
        <path d="M70 62 Q26 30 8 44 Q34 66 30 92 Q52 84 68 96Z" fill="${d}"/>
        <path d="M110 62 Q154 30 172 44 Q146 66 150 92 Q128 84 112 96Z" fill="${d}"/>
        <path d="M76 142 l-6 10M104 142 l6 10" stroke="${d}" stroke-width="5" stroke-linecap="round"/>`;
    case "keeper":
      return `<path d="M90 34 Q126 46 124 88 L134 144 L46 144 L56 88 Q54 46 90 34Z" fill="${d}"/>
        <path d="M64 38 Q66 8 90 6 Q114 8 116 38 L124 52 L56 52Z" fill="${c}"/>
        <circle cx="90" cy="60" r="7" fill="${e}"/><rect x="70" y="70" width="40" height="8" rx="4" fill="${c}"/>
        ${eyes(78, 102, 92, 4.5)}<path d="M56 96 L24 122 l10 12 30-22M124 96 L156 122 l-10 12-30-22" fill="${c}"/>
        <path d="M90 108 v24M78 120 h24" stroke="${e}" stroke-width="4" stroke-linecap="round"/>`;
    case "widow":
      return `<ellipse cx="90" cy="102" rx="42" ry="36" fill="${d}"/><circle cx="90" cy="58" r="24" fill="${c}"/>
        ${eyes(80, 100, 54, 4.5)}<circle cx="70" cy="46" r="3" fill="${e}"/><circle cx="110" cy="46" r="3" fill="${e}"/>
        <path d="M78 72 l6 12M102 72 l-6 12" stroke="${l}" stroke-width="4" stroke-linecap="round"/>
        <path d="M54 84 L14 56M50 104 L8 96M56 124 L20 142M126 84 L166 56M130 104 L172 96M124 124 L160 142" stroke="${d}" stroke-width="7" stroke-linecap="round"/>
        <path d="M90 84 l10 18-10 18-10-18z" fill="${e}" opacity="0.85"/>`;
    case "dread":
      return `<path d="M34 144 L40 84 L62 52 L118 52 L140 84 L146 144Z" fill="${d}"/>
        <rect x="64" y="24" width="52" height="34" rx="8" fill="${c}"/>${eyes(80, 100, 40, 5)}
        <path d="M40 92 L6 84 l4 16 32 4M140 92 L174 84 l-4 16-32 4" fill="${c}"/>
        <circle cx="90" cy="102" r="17" fill="none" stroke="${e}" stroke-width="5"/>
        <path d="M52 126 h76" stroke="${l}" stroke-width="5" stroke-linecap="round"/>`;
    case "extinguisher":
      return `<path d="M90 6 Q140 26 136 84 L150 146 L30 146 L44 84 Q40 26 90 6Z" fill="${d}"/>
        <path d="M90 24 Q122 40 120 78 Q90 98 60 78 Q58 40 90 24Z" fill="${c}"/>
        ${eyes(76, 104, 62, 6)}<path d="M70 88 Q90 76 110 88" stroke="${e}" stroke-width="4" fill="none"/>
        <path d="M44 92 L10 128 l14 10 28-30M136 92 L170 128 l-14 10-28-30" fill="${c}"/>
        <circle cx="90" cy="120" r="11" fill="none" stroke="${l}" stroke-width="4"/>
        <path d="M90 112 v16M82 120 h16" stroke="${l}" stroke-width="3.5"/>`;
    case "mother":
      return `<path d="M90 16 Q128 34 124 80 Q146 104 138 146 L42 146 Q34 104 56 80 Q52 34 90 16Z" fill="${c}"/>
        <circle cx="90" cy="52" r="25" fill="${l}"/>${eyes(81, 99, 50, 4.5)}
        <path d="M79 66 Q90 72 101 66" stroke="${d}" stroke-width="3.5" fill="none"/>
        <path d="M56 80 Q26 66 14 88 Q36 94 34 116 Q52 106 58 118M124 80 Q154 66 166 88 Q144 94 146 116 Q128 106 122 118" fill="${d}"/>
        <path d="M58 132 q16-12 32 0t32 0" stroke="${e}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    default:
      return `<circle cx="90" cy="80" r="52" fill="${c}"/>${eyes(72, 108, 72, 6)}`;
  }
}

export function enemyArt(kind, hue, size = 180) {
  return `<svg class="creature" width="${size}" height="${Math.round(size * 0.86)}" viewBox="0 0 180 155" aria-hidden="true">${creature(kind, hue)}</svg>`;
}

export function heroArt(hue, size = 120) {
  const c = `hsl(${hue} 55% 46%)`;
  const d = `hsl(${hue} 55% 26%)`;
  const l = `hsl(${hue} 75% 70%)`;
  return `<svg class="creature" width="${size}" height="${Math.round(size * 0.86)}" viewBox="0 0 180 155" aria-hidden="true">
    <path d="M90 14 Q128 28 126 76 L136 146 L44 146 L54 76 Q52 28 90 14Z" fill="${d}"/>
    <path d="M90 22 Q116 34 114 72 Q90 88 66 72 Q64 34 90 22Z" fill="${c}"/>
    <ellipse cx="90" cy="54" rx="17" ry="20" fill="${l}"/>
    <path d="M73 48 Q76 30 90 29 Q104 30 107 48 Q98 38 90 38 Q82 38 73 48Z" fill="${d}"/>
    <circle cx="83" cy="54" r="2.8" fill="#1c1410"/><circle cx="97" cy="54" r="2.8" fill="#1c1410"/>
    <path d="M84 67 Q90 70 96 67" stroke="#1c1410" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M62 92 L90 80 L118 92 L112 146 L68 146Z" fill="${c}"/>
    <path d="M68 146 L76 96 L90 104 L104 96 L112 146Z" fill="${d}" opacity="0.55"/>
    <path d="M60 118 h60" stroke="${l}" stroke-width="4" stroke-linecap="round"/>
    <rect x="126" y="82" width="24" height="32" rx="5" fill="none" stroke="${l}" stroke-width="4"/>
    <circle cx="138" cy="98" r="6.5" fill="hsl(42 100% 68%)"/>
    <path d="M118 92 L132 86" stroke="${d}" stroke-width="8" stroke-linecap="round"/>
    <path d="M58 92 L38 122 l12 8 18-26" fill="${c}"/>
  </svg>`;
}
