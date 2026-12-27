// Flaxia design language primitives.
//
// Colour parsing is deliberately small and dependency free: the design
// language only allows sRGB HEX and rgb()/rgba(). Anything else is reported by
// extractUnsupportedColorFunctions() instead of being silently accepted.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_SPEC_PATH = join(PACKAGE_ROOT, 'design-language.json');

export function loadSpec(specPath = DEFAULT_SPEC_PATH) {
  return JSON.parse(readFileSync(specPath, 'utf8'));
}

/** Remove CSS comments so commented-out colours are not policed. */
export function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '');
}

function normalizeHex(raw) {
  const hex = raw.toLowerCase();
  if (hex.length === 4 || hex.length === 5) {
    return `#${[...hex.slice(1)].map((char) => char + char).join('')}`;
  }
  return hex;
}

function normalizeChannel(channel) {
  const value = channel.trim();
  if (value.endsWith('%')) return value;
  return String(Number(value));
}

function normalizeRgb(raw) {
  const match = /^(rgba?)\(([^)]*)\)$/i.exec(raw.trim());
  if (!match) return null;
  const body = match[2].trim();
  const parts = body.includes(',')
    ? body.split(',').map((part) => part.trim())
    : body.split('/').flatMap((segment) => segment.trim().split(/\s+/));
  if (parts.length !== 3 && parts.length !== 4) return null;
  const [r, g, b] = parts.slice(0, 3).map(normalizeChannel);
  if (parts.length === 3) return `rgb(${r}, ${g}, ${b})`;
  let alpha = parts[3];
  if (alpha.endsWith('%')) alpha = String(Number(alpha.slice(0, -1)) / 100);
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha)})`;
}

/** Canonical form of one colour literal, or null when it is not a colour. */
export function normalizeColor(raw) {
  const value = raw.trim();
  if (value.startsWith('#')) return normalizeHex(value);
  return normalizeRgb(value);
}

/** Every colour literal in a stylesheet or JSON document, canonicalised. */
export function extractColors(source) {
  const clean = stripComments(source);
  const colors = [];
  for (const match of clean.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) colors.push(normalizeHex(match[0]));
  for (const match of clean.matchAll(/\brgba?\([^()]*\)/g)) {
    const color = normalizeRgb(match[0]);
    if (color) colors.push(color);
  }
  return colors;
}

/**
 * Colour syntax the design language does not allow. HEX and rgb()/rgba() only:
 * hsl(), oklch(), lab(), color() and component-level color-mix() would bypass
 * the palette review.
 */
export function extractUnsupportedColorFunctions(source) {
  const clean = stripComments(source);
  const unsupported = [];
  // Allow one level of nested parentheses so color-mix(in srgb, rgb(0 0 0 / 50%), #fff)
  // is still reported as a single unsupported expression.
  const pattern = /\b(color-mix|hsla?|oklch|oklab|lab|lch|color)\(((?:[^()]|\([^()]*\))*)\)/gi;
  for (const match of clean.matchAll(pattern)) {
    unsupported.push(match[0].replace(/\s+/g, ' ').trim());
  }
  return unsupported;
}

/** Colours sanctioned by the design language: any literal written in the spec. */
export function approvedColors(specOrSource) {
  const source = typeof specOrSource === 'string' ? specOrSource : JSON.stringify(specOrSource);
  const approved = new Set(extractColors(source));
  // Named CSS colours that are exactly palette entries.
  approved.add('#ffffff');
  approved.add('#000000');
  return approved;
}

// ---------------------------------------------------------------------------
// CSS token blocks
// ---------------------------------------------------------------------------

/** Body of the first `selector { ... }` block, or null. */
export function readBlock(css, selector) {
  const index = css.indexOf(selector);
  if (index < 0) return null;
  const open = css.indexOf('{', index + selector.length);
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  return null;
}

/** Custom properties declared in a block. */
export function parseProps(block) {
  const props = {};
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) props[match[1]] = match[2].trim();
  return props;
}

/** Tokens for the conventional Flaxia theme blocks (`:root`, dark selector). */
export function parseThemeTokens(css) {
  const clean = stripComments(css);
  const lightBlock = readBlock(clean, ':root');
  const darkBlock = readBlock(clean, ':root[data-theme="dark"]');
  return {
    light: lightBlock ? parseProps(lightBlock) : {},
    dark: darkBlock ? parseProps(darkBlock) : {},
  };
}

// ---------------------------------------------------------------------------
// Contrast (WCAG 2.x)
// ---------------------------------------------------------------------------

function hexToRgb(hex) {
  const value = normalizeHex(hex).slice(1);
  if (value.length !== 6) throw new Error(`contrast needs an opaque hex colour: ${hex}`);
  return [0, 2, 4].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16));
}

function relativeLuminance(hex) {
  const channels = hexToRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** WCAG contrast ratio between two opaque hex colours. */
export function contrastRatio(foreground, background) {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Resolve a contrast pair reference (token name or literal) for a theme. */
export function resolvePairColor(spec, theme, reference) {
  if (reference.startsWith('--')) {
    const value = spec.tokens?.[theme]?.[reference];
    if (!value) throw new Error(`unknown ${theme} token: ${reference}`);
    return value;
  }
  return reference;
}
