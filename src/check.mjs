// Config-driven design-language checker.
//
// A consumer repo supplies design.config.json; this module compares its CSS
// token blocks, Tailwind mirror and raw colour literals against the Flaxia
// design language. Nothing here is specific to one app.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { loadConfig } from './config.mjs';
import { extractColorsForFile } from './extract.mjs';
import {
  approvedColors,
  loadSpec,
  normalizeColor,
  parseProps,
  readBlock,
  stripComments,
} from './index.mjs';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.wrangler', '.svelte-kit', 'coverage']);

// ---------------------------------------------------------------------------
// Spec validation
// ---------------------------------------------------------------------------

function collectColorStrings(value, out = []) {
  if (typeof value === 'string') {
    if (/^#[0-9a-fA-F]{3,8}$|^rgba?\(/i.test(value.trim())) out.push(value.trim());
  } else if (Array.isArray(value)) {
    for (const item of value) collectColorStrings(item, out);
  } else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) collectColorStrings(item, out);
  }
  return out;
}

export function validateSpec(spec) {
  const issues = [];
  for (const key of ['id', 'name', 'version', 'principles', 'color', 'tokens', 'typography', 'accessibility', 'enforcement']) {
    if (!(key in spec)) issues.push(`missing top-level key: ${key}`);
  }
  if (!/^\d+\.\d+\.\d+$/.test(String(spec.version))) issues.push(`version is not semver: ${spec.version}`);

  for (const theme of ['light', 'dark']) {
    const tokens = spec.tokens?.[theme];
    if (!tokens || typeof tokens !== 'object' || Object.keys(tokens).length === 0) {
      issues.push(`tokens.${theme} must be a non-empty object`);
      continue;
    }
    for (const [name, value] of Object.entries(tokens)) {
      if (!name.startsWith('--')) issues.push(`tokens.${theme}.${name} is not a CSS custom property`);
      const probe = String(value).trim();
      if ((probe.startsWith('#') || probe.startsWith('rgb')) && normalizeColor(probe) === null) {
        issues.push(`tokens.${theme}.${name} is not a valid colour: ${value}`);
      }
    }
  }

  for (const literal of collectColorStrings([spec.color?.palette, spec.accessibility])) {
    if (normalizeColor(literal) === null) issues.push(`unparseable colour in the spec: ${literal}`);
  }

  const contrast = spec.accessibility?.contrast;
  if (!contrast || !Array.isArray(contrast.requiredPairs) || contrast.requiredPairs.length === 0) {
    issues.push('accessibility.contrast.requiredPairs must be a non-empty array');
  } else {
    for (const pair of contrast.requiredPairs) {
      if (!['light', 'dark'].includes(pair.theme)) issues.push(`contrast pair has bad theme: ${pair.theme}`);
      if (!spec.tokens?.[pair.theme]) issues.push(`contrast pair theme has no tokens: ${pair.theme}`);
      if (typeof pair.min !== 'number' || pair.min < 1 || pair.min > 21) issues.push(`contrast pair has bad min: ${pair.min}`);
      for (const side of ['foreground', 'background']) {
        const ref = pair[side];
        if (typeof ref !== 'string') issues.push(`contrast pair is missing ${side}`);
        else if (ref.startsWith('--') && !(ref in (spec.tokens?.[pair.theme] ?? {}))) {
          issues.push(`contrast pair ${side} ${ref} is not a ${pair.theme} token`);
        }
      }
    }
  }

  if (typeof spec.enforcement?.config !== 'string' || spec.enforcement.config.length === 0) {
    issues.push('enforcement.config must name the consumer configuration file');
  }
  if (!Array.isArray(spec.enforcement?.rules) || spec.enforcement.rules.length === 0) {
    issues.push('enforcement.rules must be a non-empty array');
  }
  return issues;
}

// ---------------------------------------------------------------------------
// File discovery (tiny glob: literal paths, *, **)
// ---------------------------------------------------------------------------

function hasMagic(pattern) {
  return /[*?[\]]/.test(pattern);
}

function globToRegExp(pattern) {
  const normalized = pattern.replaceAll('\\', '/');
  let source = '';
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];
    if (char === '*') {
      if (normalized[i + 1] === '*') {
        i++;
        if (normalized[i + 1] === '/') {
          i++;
          source += '(?:.*/)?';
        } else {
          source += '.*';
        }
      } else {
        source += '[^/]*';
      }
    } else if (char === '?') {
      source += '[^/]';
    } else {
      source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${source}$`);
}

function walkAll(dir, visit) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walkAll(full, visit);
    } else {
      visit(full);
    }
  }
}

/** Expand a literal path or a `*` / `**` pattern to absolute file paths. */
export function expandPattern(pattern) {
  const normalized = pattern.replaceAll('\\', '/');
  if (!hasMagic(normalized)) return [pattern];
  const segments = normalized.split('/');
  const firstMagic = segments.findIndex((segment) => hasMagic(segment));
  const isAbsolute = normalized.startsWith('/');
  // A leading wildcard (for example `*.svelte`) has no directory prefix: scan
  // from the CWD for relative patterns, and from `/` only for absolute ones.
  const base = segments.slice(0, firstMagic).join('/') || (isAbsolute ? '/' : '.');
  const regex = globToRegExp(normalized);
  const files = [];
  walkAll(base, (file) => {
    if (regex.test(file.replaceAll('\\', '/'))) files.push(file);
  });
  return files;
}

export function collectScanFiles(config) {
  const files = new Set();
  for (const { absolute } of config.scan) {
    for (const file of expandPattern(absolute)) files.add(file);
  }
  return [...files].sort();
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

/** tokens.light / tokens.dark must exactly describe each configured theme. */
export function runTokenDrift(config, spec) {
  const issues = [];
  for (const [theme, block] of Object.entries(config.themes)) {
    const expected = spec.tokens?.[theme];
    if (!expected) {
      issues.push(`${theme}: the design language has no tokens for this theme`);
      continue;
    }
    const body = readBlock(stripComments(readFileSync(block.path, 'utf8')), block.selector);
    if (body === null) {
      issues.push(`${theme}: selector ${block.selector} not found in ${relative(config.root, block.path)}`);
      continue;
    }
    const seen = parseProps(body);
    for (const [name, value] of Object.entries(expected)) {
      if (!(name in seen)) issues.push(`${theme}: ${name} is in the design language but missing from CSS`);
      else if (seen[name] !== value) issues.push(`${theme}: ${name} drifted (spec ${value} / css ${seen[name]})`);
    }
    for (const name of Object.keys(seen)) {
      if (!(name in expected)) issues.push(`${theme}: ${name} is in CSS but missing from the design language`);
    }
  }
  return issues;
}

/** A Tailwind-style mirror block must repeat the design-language values. */
export function runMirrors(config, spec) {
  const issues = [];
  for (const mirror of config.mirrors) {
    const theme = mirror.theme ?? 'light';
    const expectedTokens = spec.tokens?.[theme] ?? {};
    const body = readBlock(stripComments(readFileSync(mirror.path, 'utf8')), mirror.selector);
    if (body === null) {
      issues.push(`${relative(config.root, mirror.path)}: selector ${mirror.selector} not found`);
      continue;
    }
    const prefix = mirror.prefix ?? '';
    for (const [name, value] of Object.entries(parseProps(body))) {
      if (prefix && !name.startsWith(prefix)) continue;
      const remainder = name.slice(prefix.length);
      const source = remainder.startsWith('--') ? remainder : `--${remainder}`;
      const expected = expectedTokens[source];
      if (!expected) issues.push(`${name} has no matching ${theme} token ${source}`);
      else if (value !== expected) issues.push(`${name} must equal ${source} (${expected}, found ${value})`);
    }
  }
  return issues;
}

export function loadBaseline(baselinePath) {
  if (!existsSync(baselinePath)) return new Set();
  const data = JSON.parse(readFileSync(baselinePath, 'utf8'));
  return new Set(Array.isArray(data) ? data : (data.colors ?? []));
}

function collectFileColors(config) {
  const found = new Map();
  const unsupported = [];
  const files = collectScanFiles(config);
  for (const file of files) {
    const rel = relative(config.root, file).replaceAll('\\', '/');
    const source = readFileSync(file, 'utf8');
    const extracted = extractColorsForFile(source, file);
    for (const color of extracted.colors) {
      const key = `${rel}::${color}`;
      found.set(key, (found.get(key) ?? 0) + 1);
    }
    for (const color of extracted.unsupported) unsupported.push({ file: rel, color });
  }
  return { found, unsupported, fileCount: files.length };
}

/** Compare raw colour literals against the design language and the baseline. */
export function runColorCheck(config, spec) {
  const approved = approvedColors(spec);
  const baseline = loadBaseline(config.baselinePath);
  const { found, unsupported, fileCount } = collectFileColors(config);

  const violations = [];
  for (const key of found.keys()) {
    const color = key.slice(key.lastIndexOf('::') + 2);
    if (!approved.has(color) && !baseline.has(key)) {
      const [file] = key.split('::');
      violations.push({ file, color });
    }
  }
  const stale = [];
  for (const key of baseline) {
    const color = key.slice(key.lastIndexOf('::') + 2);
    if (!found.has(key) || approved.has(color)) stale.push(key);
  }
  violations.sort((a, b) => `${a.file}${a.color}`.localeCompare(`${b.file}${b.color}`));
  stale.sort();
  return {
    violations,
    stale,
    unsupported,
    stats: {
      files: fileCount,
      usages: [...found.values()].reduce((sum, count) => sum + count, 0),
      unique: found.size,
      approved: approved.size,
      baselined: baseline.size,
    },
  };
}

export function writeBaseline(config, spec, { force = false } = {}) {
  const approved = approvedColors(spec);
  const entries = [...collectFileColors(config).found.keys()]
    .filter((key) => !approved.has(key.slice(key.lastIndexOf('::') + 2)))
    .sort();
  const existing = loadBaseline(config.baselinePath);
  const additions = entries.filter((key) => !existing.has(key));
  if (additions.length > 0 && !force) {
    const sample = additions.slice(0, 10).map((key) => `  - ${key}`);
    const more = additions.length > 10 ? `\n  ... and ${additions.length - 10} more` : '';
    const error = new Error(
      `refusing to grow the colour baseline by ${additions.length} entr${additions.length === 1 ? 'y' : 'ies'}:\n` +
        `${sample.join('\n')}${more}\n` +
        'Add the colour to design-language.json (or use a token) instead. ' +
        'Re-run with --force only for an explicitly reviewed change.',
    );
    error.code = 'BASELINE_GROWTH';
    error.newEntries = additions;
    throw error;
  }
  const payload = {
    note: 'Raw colour literals that predate the Flaxia design language. This list may only shrink. Regenerate only for a reviewed change: npx flaxia-design update',
    colors: entries,
  };
  mkdirSync(dirname(config.baselinePath), { recursive: true });
  writeFileSync(config.baselinePath, `${JSON.stringify(payload, null, 2)}\n`);
  return entries.length;
}

/** True when a check result should fail the CLI, honouring `--strict`. */
export function checkFailed(result, { strict = false } = {}) {
  const failed =
    result.structure.length +
    result.drift.length +
    result.mirrors.length +
    result.colors.violations.length +
    result.colors.unsupported.length;
  return failed > 0 || (strict && result.colors.stale.length > 0);
}

/** Run every check for one consumer configuration. */
export function runCheck(configPath) {
  const config = loadConfig(configPath);
  const spec = loadSpec(config.specPath ?? undefined);
  return {
    config,
    spec,
    structure: validateSpec(spec),
    drift: runTokenDrift(config, spec),
    mirrors: runMirrors(config, spec),
    colors: runColorCheck(config, spec),
  };
}
