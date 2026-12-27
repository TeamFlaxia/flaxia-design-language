// Extension-aware colour extraction for files outside plain CSS.
//
// The checker runs over stylesheets, HTML, Svelte components and (optionally)
// TS/JS modules. Each extension gets a deliberately different, conservative
// reader so component logic and markup text do not produce false positives.
// All parsers are dependency free and only understand the subset of syntax
// Flaxia uses.
import { extractColors, extractUnsupportedColorFunctions } from './index.mjs';

const HTML_COMMENT = /<!--[\s\S]*?-->/g;
// Decimal (`&#8249;`) and hex (`&#x2039;`) numeric character references look
// like hex colour literals once the leading `&` is ignored, so they are
// removed before any source text is scanned for colours.
const NUMERIC_CHARACTER_REFERENCE = /&#(?:\d+|[xX][0-9a-fA-F]+);/g;
const STYLE_BLOCK = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
const SCRIPT_BLOCK = /<script\b[^>]*>[\s\S]*?<\/script>/gi;
const QUOTED_ATTRIBUTE = (name) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'gi');
const STYLE_ATTRIBUTE = QUOTED_ATTRIBUTE('style');
const SVG_PRESENTATION_ATTRIBUTE = QUOTED_ATTRIBUTE('(?:fill|stroke|stroke-color|stop-color|flood-color)');

// A TS/JS string only counts as a colour source when it looks like a CSS
// declaration, a style attribute or a custom property assignment.
export const JS_CSS_CONTEXT =
  /(?:background|color|border|fill|stroke|box-shadow|outline|text-shadow|linear-gradient|radial-gradient|style\s*=|--[a-z0-9-]+\s*:)/i;

function extractFromRegions(regions) {
  if (regions.length === 0) return { colors: [], unsupported: [] };
  // Replace entities with a space so surrounding markup still separates words.
  const combined = regions.join('\n').replace(NUMERIC_CHARACTER_REFERENCE, ' ');
  return {
    colors: extractColors(combined),
    unsupported: extractUnsupportedColorFunctions(combined),
  };
}

function collectAttributeValues(source, pattern, regions) {
  for (const match of source.matchAll(pattern)) {
    const value = match[1] ?? match[2] ?? '';
    if (value.trim()) regions.push(value);
  }
}

function extractFromSvelte(source) {
  let markup = source.replace(HTML_COMMENT, '');
  const regions = [];
  for (const match of markup.matchAll(STYLE_BLOCK)) {
    regions.push(match[1]);
  }
  markup = markup.replace(STYLE_BLOCK, ' ').replace(SCRIPT_BLOCK, ' ');
  collectAttributeValues(markup, STYLE_ATTRIBUTE, regions);
  collectAttributeValues(markup, SVG_PRESENTATION_ATTRIBUTE, regions);
  return extractFromRegions(regions);
}

function extractFromHtml(source) {
  return extractFromRegions([source.replace(HTML_COMMENT, '')]);
}

/**
 * String and template literals in TS/JS source, skipping comments and escapes.
 * This is intentionally a small scanner rather than a full parser.
 */
export function extractStringLiterals(source) {
  const literals = [];
  let i = 0;
  while (i < source.length) {
    const char = source[i];
    const next = source[i + 1];
    if (char === '/' && next === '/') {
      const end = source.indexOf('\n', i + 2);
      i = end < 0 ? source.length : end + 1;
      continue;
    }
    if (char === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end < 0 ? source.length : end + 2;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      const quote = char;
      let j = i + 1;
      let value = '';
      while (j < source.length) {
        const current = source[j];
        if (current === '\\') {
          value += source[j + 1] ?? '';
          j += 2;
          continue;
        }
        if (current === quote) {
          j++;
          break;
        }
        value += current;
        j++;
      }
      literals.push(value);
      i = j;
      continue;
    }
    i++;
  }
  return literals;
}

function extractFromScript(source) {
  const regions = extractStringLiterals(source).filter((literal) => JS_CSS_CONTEXT.test(literal));
  return extractFromRegions(regions);
}

/**
 * Extract canonical colours and unsupported colour functions from one file.
 * Returns `{ colors, unsupported }`.
 */
export function extractColorsForFile(source, filePath = '') {
  const extension = /\.[^./\\]+$/.exec(filePath)?.[0].toLowerCase() ?? '';
  switch (extension) {
    case '.html':
      return extractFromHtml(source);
    case '.svelte':
      return extractFromSvelte(source);
    case '.ts':
    case '.js':
    case '.mjs':
      return extractFromScript(source);
    case '.css':
      return extractFromRegions([source]);
    default:
      // Unknown extensions keep the original CSS-style extraction.
      return extractFromRegions([source]);
  }
}
