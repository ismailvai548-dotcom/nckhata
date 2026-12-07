// Adaptive Complementary & High-Contrast Theme Engine for NC Khata

export function normalizeHex(raw) {
  const s = String(raw || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    return '#' + s.split('').map((ch) => ch + ch).join('').toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(s)) {
    return '#' + s.toUpperCase();
  }
  return '';
}

export function hexToRgb(hex) {
  const norm = normalizeHex(hex);
  if (!norm) return null;
  const n = parseInt(norm.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

export function mixRgb(a, b, weightB) {
  const w = Math.max(0, Math.min(1, weightB));
  return {
    r: a.r + (b.r - a.r) * w,
    g: a.g + (b.g - a.g) * w,
    b: a.b + (b.b - a.b) * w
  };
}

export function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

export function hslToRgb(h, s, l) {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let rp = 0; let gp = 0; let bp = 0;
  if (hn < 60) { rp = c; gp = x; }
  else if (hn < 120) { rp = x; gp = c; }
  else if (hn < 180) { gp = c; bp = x; }
  else if (hn < 240) { gp = x; bp = c; }
  else if (hn < 300) { rp = x; bp = c; }
  else { rp = c; bp = x; }
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255)
  };
}

export function hsvToRgb(h, s, v) {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const vn = Math.max(0, Math.min(100, v)) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = vn - c;
  let rp = 0; let gp = 0; let bp = 0;
  if (hn < 60) { rp = c; gp = x; }
  else if (hn < 120) { rp = x; gp = c; }
  else if (hn < 180) { gp = c; bp = x; }
  else if (hn < 240) { gp = x; bp = c; }
  else if (hn < 300) { rp = x; bp = c; }
  else { rp = c; bp = x; }
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255)
  };
}

export function rgbToHsv(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  if (d !== 0) {
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return { h, s: s * 100, v: v * 100 };
}

export function relativeLuminance({ r, g, b }) {
  const lin = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(rgbA, rgbB) {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function rgbaStr(rgb, alpha) {
  return `rgba(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)}, ${alpha})`;
}

function hueDist(a, b) {
  const d = Math.abs((a - b) % 360);
  return d > 180 ? 360 - d : d;
}

function findHighContrastHueColor(hue, sat, bgRgb, surfaceRgb, isDark, minRatio = 4.6) {
  const lightRange = isDark
    ? Array.from({ length: 18 }, (_, i) => 56 + i * 2.4)
    : Array.from({ length: 18 }, (_, i) => 42 - i * 2.0);

  for (const l of lightRange) {
    const cand = hslToRgb(hue, sat, l);
    if (Math.min(contrastRatio(cand, surfaceRgb), contrastRatio(cand, bgRgb)) >= minRatio) {
      return cand;
    }
  }
  // If chromatic ceiling is below minRatio on mid-tone bg, blend toward high-contrast anchor
  const anchor = isDark ? { r: 255, g: 255, b: 255 } : { r: 9, g: 13, b: 22 };
  const base = hslToRgb(hue, sat, isDark ? 82 : 20);
  for (let w = 0.1; w <= 1.0; w += 0.1) {
    const cand = mixRgb(base, anchor, w);
    if (Math.min(contrastRatio(cand, surfaceRgb), contrastRatio(cand, bgRgb)) >= minRatio) {
      return cand;
    }
  }
  return anchor;
}

function pickHighContrastMix(baseSurface, bgRgb, textAnchor, targetRatio, startWeight = 0.76) {
  for (let w = startWeight; w <= 1.001; w += 0.04) {
    const cand = mixRgb(baseSurface, textAnchor, Math.min(1, w));
    if (Math.min(contrastRatio(cand, baseSurface), contrastRatio(cand, bgRgb)) >= targetRatio) {
      return cand;
    }
  }
  return textAnchor;
}

/**
 * Given any custom background hex color, computes an accessible, high-contrast UI palette
 * with complementary accent and glare-proof accounting signal colors.
 */
export function computeAdaptiveTheme(rawBgHex) {
  const bgHex = normalizeHex(rawBgHex);
  if (!bgHex) return null;
  const bgRgb = hexToRgb(bgHex);
  const bgHsl = rgbToHsl(bgRgb.r, bgRgb.g, bgRgb.b);
  const bgLum = relativeLuminance(bgRgb);

  const whiteRgb = { r: 255, g: 255, b: 255 };
  const darkInkRgb = { r: 9, g: 13, b: 22 };
  const isDark = contrastRatio(bgRgb, whiteRgb) >= contrastRatio(bgRgb, darkInkRgb);

  let surfaceRgb;
  let surfaceElevatedRgb;
  let surfaceSecondaryRgb;
  let surfaceHoverRgb;

  if (isDark) {
    // On brighter dark colors (near mid-gray/vivid reds), step surfaces darker so white text stays razor-sharp
    if (contrastRatio(bgRgb, whiteRgb) < 6.8) {
      surfaceRgb = mixRgb(bgRgb, { r: 9, g: 10, b: 13 }, 0.22);
      surfaceElevatedRgb = mixRgb(bgRgb, { r: 9, g: 10, b: 13 }, 0.30);
      surfaceSecondaryRgb = mixRgb(bgRgb, { r: 9, g: 10, b: 13 }, 0.34);
      surfaceHoverRgb = mixRgb(bgRgb, { r: 9, g: 10, b: 13 }, 0.28);
    } else {
      surfaceRgb = mixRgb(bgRgb, whiteRgb, 0.065);
      surfaceElevatedRgb = mixRgb(bgRgb, whiteRgb, 0.12);
      surfaceSecondaryRgb = mixRgb(bgRgb, whiteRgb, 0.11);
      surfaceHoverRgb = mixRgb(bgRgb, whiteRgb, 0.09);
    }
  } else if (bgLum > 0.82) {
    surfaceRgb = { r: 255, g: 255, b: 255 };
    surfaceElevatedRgb = { r: 255, g: 255, b: 255 };
    surfaceSecondaryRgb = mixRgb(bgRgb, { r: 15, g: 23, b: 42 }, 0.06);
    surfaceHoverRgb = mixRgb(bgRgb, { r: 15, g: 23, b: 42 }, 0.03);
  } else {
    surfaceRgb = mixRgb(bgRgb, whiteRgb, 0.34);
    surfaceElevatedRgb = mixRgb(bgRgb, whiteRgb, 0.44);
    surfaceSecondaryRgb = mixRgb(bgRgb, whiteRgb, 0.22);
    surfaceHoverRgb = mixRgb(bgRgb, whiteRgb, 0.40);
  }

  let textPrimaryRgb = isDark ? whiteRgb : darkInkRgb;
  if (!isDark && Math.min(contrastRatio(textPrimaryRgb, bgRgb), contrastRatio(textPrimaryRgb, surfaceRgb)) < 4.8) {
    textPrimaryRgb = { r: 0, g: 0, b: 0 };
  }

  const textSecondaryRgb = pickHighContrastMix(surfaceRgb, bgRgb, textPrimaryRgb, 4.7, 0.72);
  const textMutedRgb = pickHighContrastMix(surfaceRgb, bgRgb, textPrimaryRgb, 3.2, 0.52);

  // Complementary / Opposite highlight accent
  const isNeutral = bgHsl.s < 14;
  const accentHue = isNeutral ? 158 : (bgHsl.h + 180) % 360;
  const accentSat = isNeutral ? 82 : 76;
  const accentRgb = findHighContrastHueColor(accentHue, accentSat, bgRgb, surfaceRgb, isDark, 4.5);
  const accentFgRgb = contrastRatio(accentRgb, whiteRgb) >= contrastRatio(accentRgb, darkInkRgb) ? whiteRgb : darkInkRgb;

  // Accounting positive/negative signal colors — avoid clashing with green or red backgrounds
  let posHue = 154;
  if (!isNeutral && hueDist(bgHsl.h, posHue) < 44) {
    posHue = 194; // shift to cyan-teal when background is green
  }
  let negHue = 0;
  if (!isNeutral && hueDist(bgHsl.h, negHue) < 44) {
    negHue = 36; // shift to bright amber-gold when background is red
  }
  const posRgb = findHighContrastHueColor(posHue, 80, bgRgb, surfaceRgb, isDark, 4.5);
  const negRgb = findHighContrastHueColor(negHue, 82, bgRgb, surfaceRgb, isDark, 4.5);

  const heroTintRgb = mixRgb(surfaceRgb, accentRgb, isDark ? 0.14 : 0.08);
  const surfaceHex = rgbToHex(surfaceRgb.r, surfaceRgb.g, surfaceRgb.b);
  const canvasRgb = isDark ? mixRgb(bgRgb, { r: 0, g: 0, b: 0 }, 0.25) : mixRgb(bgRgb, { r: 15, g: 23, b: 42 }, 0.06);

  return {
    bgHex,
    isDark,
    primaryContrast: Math.round(Math.min(contrastRatio(textPrimaryRgb, bgRgb), contrastRatio(textPrimaryRgb, surfaceRgb)) * 10) / 10,
    accentHex: rgbToHex(accentRgb.r, accentRgb.g, accentRgb.b),
    textPrimaryHex: rgbToHex(textPrimaryRgb.r, textPrimaryRgb.g, textPrimaryRgb.b),
    vars: {
      '--bg-canvas': rgbToHex(canvasRgb.r, canvasRgb.g, canvasRgb.b),
      '--bg-app': bgHex,
      '--surface': surfaceHex,
      '--surface-elevated': rgbToHex(surfaceElevatedRgb.r, surfaceElevatedRgb.g, surfaceElevatedRgb.b),
      '--surface-hover': rgbToHex(surfaceHoverRgb.r, surfaceHoverRgb.g, surfaceHoverRgb.b),
      '--surface-secondary': rgbToHex(surfaceSecondaryRgb.r, surfaceSecondaryRgb.g, surfaceSecondaryRgb.b),
      '--header-glass': rgbaStr(surfaceRgb, 0.88),
      '--dock-glass': rgbaStr(surfaceRgb, 0.92),
      '--hero-bg': `linear-gradient(165deg, ${rgbToHex(heroTintRgb.r, heroTintRgb.g, heroTintRgb.b)} 0%, ${surfaceHex} 64%)`,
      '--icon-box': isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.07)',
      '--border': isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.14)',
      '--border-subtle': isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.08)',
      '--specular': isDark ? 'inset 0 1px 0 rgba(255, 255, 255, 0.06)' : 'inset 0 1px 0 rgba(255, 255, 255, 0.75)',
      '--text-primary': rgbToHex(textPrimaryRgb.r, textPrimaryRgb.g, textPrimaryRgb.b),
      '--text-secondary': rgbToHex(textSecondaryRgb.r, textSecondaryRgb.g, textSecondaryRgb.b),
      '--text-muted': rgbToHex(textMutedRgb.r, textMutedRgb.g, textMutedRgb.b),
      '--accent': rgbToHex(accentRgb.r, accentRgb.g, accentRgb.b),
      '--accent-fg': rgbToHex(accentFgRgb.r, accentFgRgb.g, accentFgRgb.b),
      '--accent-subtle': rgbaStr(accentRgb, isDark ? 0.18 : 0.13),
      '--positive': rgbToHex(posRgb.r, posRgb.g, posRgb.b),
      '--negative': rgbToHex(negRgb.r, negRgb.g, negRgb.b)
    }
  };
}

const THEME_VAR_KEYS = [
  '--bg-canvas', '--bg-app', '--surface', '--surface-elevated', '--surface-hover',
  '--surface-secondary', '--header-glass', '--dock-glass', '--hero-bg', '--icon-box',
  '--border', '--border-subtle', '--specular', '--text-primary', '--text-secondary',
  '--text-muted', '--accent', '--accent-fg', '--accent-subtle', '--positive', '--negative'
];

export function applyThemeToDocument(customBgHex, fallbackDark = true) {
  const palette = computeAdaptiveTheme(customBgHex);
  const body = document.body;

  if (palette) {
    body.classList.toggle('dark', palette.isDark);
    for (const [k, v] of Object.entries(palette.vars)) {
      body.style.setProperty(k, v);
    }
  } else {
    body.classList.toggle('dark', fallbackDark);
    for (const k of THEME_VAR_KEYS) {
      body.style.removeProperty(k);
    }
  }

  const effectiveDark = palette ? palette.isDark : fallbackDark;
  const barHex = palette ? palette.bgHex : (fallbackDark ? '#090A0D' : '#F8F9FB');
  const metaTheme = document.getElementById('metaThemeColor');
  if (metaTheme) metaTheme.setAttribute('content', barHex);

  if (window.NCKhataNative) {
    if (typeof window.NCKhataNative.setSystemBarHex === 'function') {
      window.NCKhataNative.setSystemBarHex(barHex, !effectiveDark);
    } else if (typeof window.NCKhataNative.setSystemBars === 'function') {
      window.NCKhataNative.setSystemBars(effectiveDark);
    }
  }
  return palette;
}
