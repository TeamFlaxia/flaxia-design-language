import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { runColorCheck, runMirrors, runTokenDrift, validateSpec } from '../src/check.mjs';
import { loadConfig } from '../src/config.mjs';
import {
  approvedColors,
  contrastRatio,
  extractColors,
  extractUnsupportedColorFunctions,
  loadSpec,
  normalizeColor,
} from '../src/index.mjs';

const spec = loadSpec();
const temporaryDirs = [];

after(() => {
  for (const dir of temporaryDirs) rmSync(dir, { recursive: true, force: true });
});

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'flaxia-design-'));
  temporaryDirs.push(dir);
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  return dir;
}

const miniSpec = {
  id: 'test-language',
  name: 'Test Language',
  version: '1.0.0',
  principles: [],
  color: { palette: { brand: { primary: '#16a34a' } } },
  tokens: {
    light: { '--bg-primary': '#ffffff', '--text-primary': '#0f172a' },
    dark: { '--bg-primary': '#000000', '--text-primary': '#f5f5f5' },
  },
  typography: {},
  accessibility: {
    contrast: {
      requiredPairs: [{ theme: 'light', foreground: '--text-primary', background: '--bg-primary', min: 4.5 }],
    },
  },
  enforcement: { config: 'design.config.json', rules: ['test rule'] },
};

function miniApp() {
  const dir = fixture({
    'theme.css': ':root { --bg-primary: #ffffff; --text-primary: #0f172a; }\n:root[data-theme="dark"] { --bg-primary: #000000; --text-primary: #f5f5f5; }\n',
    'app.css': '@theme { --color-bg-primary: #ffffff; --color-text-primary: #0f172a; }\n',
    'components.css': '.x { color: #123456; }\n',
    'design.config.json': JSON.stringify({
      baseline: 'baseline.json',
      themes: {
        light: { file: 'theme.css', selector: ':root' },
        dark: { file: 'theme.css', selector: ':root[data-theme="dark"]' },
      },
      scan: ['components.css'],
      mirrors: [{ file: 'app.css', selector: '@theme', prefix: '--color-' }],
    }),
    'baseline.json': JSON.stringify({ colors: ['components.css::#123456'] }),
  });
  return { dir, config: loadConfig(join(dir, 'design.config.json')) };
}

test('normalizeColor canonicalises shorthand hex and rgba spacing', () => {
  assert.equal(normalizeColor('#FFF'), '#ffffff');
  assert.equal(normalizeColor('#0f08'), '#00ff0088');
  assert.equal(normalizeColor('rgba(0,0,0,.5)'), 'rgba(0, 0, 0, 0.5)');
  assert.equal(normalizeColor('rgb(34 197 94 / 50%)'), 'rgba(34, 197, 94, 0.5)');
  assert.equal(normalizeColor('var(--x)'), null);
});

test('extractColors ignores comments and reads gradient stops', () => {
  const source = '/* #deadbe */\n.a { color: #FFFFFF; background: linear-gradient(90deg, #111111, rgba(0, 0, 0, 0.5)); }';
  assert.deepEqual(extractColors(source), ['#ffffff', '#111111', 'rgba(0, 0, 0, 0.5)']);
});

test('extractUnsupportedColorFunctions reports non-sRGB syntax', () => {
  assert.deepEqual(extractUnsupportedColorFunctions('.a { color: oklch(0.5 0.1 20); }'), ['oklch(0.5 0.1 20)']);
  assert.deepEqual(extractUnsupportedColorFunctions('.a { color: color-mix(in srgb, #fff 50%, #000); }'), [
    'color-mix(in srgb, #fff 50%, #000)',
  ]);
  assert.deepEqual(extractUnsupportedColorFunctions('.a { color: #fff; }'), []);
});

test('approvedColors only allows literals written in the specification', () => {
  const approved = approvedColors({ brand: '#16a34a' });
  assert.ok(approved.has('#16a34a'));
  assert.ok(approved.has('#ffffff'), 'named white stays allowed');
  assert.ok(!approved.has('#abcdef'));
});

test('contrastRatio follows WCAG', () => {
  assert.equal(contrastRatio('#000000', '#ffffff').toFixed(2), '21.00');
  assert.equal(contrastRatio('#ffffff', '#16a34a').toFixed(2), '3.30');
});

test('the shipped specification is valid', () => {
  assert.deepEqual(validateSpec(spec), []);
});

test('the package is private and never published to npm', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.private, true);
  assert.equal(pkg.name, '@flaxia/design-language');
});

test('token drift reports missing, changed and extra tokens', () => {
  const { config } = miniApp();
  assert.deepEqual(runTokenDrift(config, miniSpec), []);
  const changed = structuredClone(miniSpec);
  changed.tokens.light['--bg-primary'] = '#fefefe';
  const issues = runTokenDrift(config, changed);
  assert.equal(issues.length, 1);
  assert.match(issues[0], /--bg-primary drifted/);
});

test('mirror blocks must repeat the design language values', () => {
  const { config } = miniApp();
  assert.deepEqual(runMirrors(config, miniSpec), []);
  const changed = structuredClone(miniSpec);
  changed.tokens.light['--bg-primary'] = '#fefefe';
  const issues = runMirrors(config, changed);
  assert.equal(issues.length, 1);
  assert.match(issues[0], /--color-bg-primary must equal --bg-primary/);
});

test('a mirror without a prefix compares raw token names', () => {
  const dir = fixture({
    'inline.css': ':root { --bg-primary: #ffffff; }\n',
    'design.config.json': JSON.stringify({
      baseline: 'baseline.json',
      mirrors: [{ file: 'inline.css', selector: ':root', prefix: '' }],
    }),
    'baseline.json': JSON.stringify({ colors: [] }),
  });
  const config = loadConfig(join(dir, 'design.config.json'));
  assert.deepEqual(runMirrors(config, miniSpec), []);
  writeFileSync(join(dir, 'inline.css'), ':root { --bg-primary: #fefefe; }\n');
  const issues = runMirrors(config, miniSpec);
  assert.equal(issues.length, 1);
  assert.match(issues[0], /--bg-primary must equal --bg-primary/);
});

test('the colour ratchet accepts baselined literals and rejects new ones', () => {
  const { dir, config } = miniApp();
  assert.deepEqual(runColorCheck(config, miniSpec).violations, []);
  writeFileSync(join(dir, 'components.css'), '.x { color: #123456; border-color: #abcdef; }\n');
  const result = runColorCheck(config, miniSpec);
  assert.deepEqual(result.violations, [{ file: 'components.css', color: '#abcdef' }]);
});

test('the colour ratchet reports stale baseline entries', () => {
  const { dir, config } = miniApp();
  writeFileSync(join(dir, 'components.css'), '.x { color: #ffffff; }\n');
  assert.deepEqual(runColorCheck(config, miniSpec).stale, ['components.css::#123456']);
});
