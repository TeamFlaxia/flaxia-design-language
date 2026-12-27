import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkFailed, expandPattern, writeBaseline } from '../src/check.mjs';
import { loadConfig } from '../src/config.mjs';
import { extractColorsForFile } from '../src/extract.mjs';
import { extractUnsupportedColorFunctions, loadSpec } from '../src/index.mjs';

const temporaryDirs = [];
const originalCwd = process.cwd();
const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const cliPath = join(packageRoot, 'src', 'cli.mjs');

after(() => {
  process.chdir(originalCwd);
  for (const dir of temporaryDirs) rmSync(dir, { recursive: true, force: true });
});

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'flaxia-extract-'));
  temporaryDirs.push(dir);
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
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

test('extractColorsForFile keeps CSS behaviour and reports unsupported syntax', () => {
  const source =
    '/* #deadbe */\n.a { color: #FFFFFF; background: linear-gradient(90deg, #111111, rgba(0,0,0,.5)); border-color: hsl(0 0% 0%); }';
  const { colors, unsupported } = extractColorsForFile(source, 'app.css');
  assert.deepEqual(colors, ['#ffffff', '#111111', 'rgba(0, 0, 0, 0.5)']);
  assert.deepEqual(unsupported, ['hsl(0 0% 0%)']);
});

test('extractColorsForFile strips HTML comments', () => {
  const source = '<!-- #deadbe -->\n<div style="color: #123456"></div>';
  assert.deepEqual(extractColorsForFile(source, 'index.html').colors, ['#123456']);
});

test('extractColorsForFile reads svelte style blocks, style attrs and SVG attributes only', () => {
  const source = `
<!-- #111111 -->
<script>
  const ignored = '#222222';
  const fakeStyle = 'style="fill: #333333"';
</script>
<div style="color: #abcdef; border: 1px solid rgba(0, 0, 0, 0.5);">#444444</div>
<svg><path fill="#555555" stroke="#666666" stroke-color="#777777" /></svg>
<style>
  /* #888888 */
  .x { color: #999999; background: oklch(0.5 0.1 20); }
</style>
`;
  const { colors, unsupported } = extractColorsForFile(source, 'Post.svelte');
  assert.deepEqual(colors.sort(), ['#555555', '#666666', '#777777', '#999999', '#abcdef', 'rgba(0, 0, 0, 0.5)']);
  assert.deepEqual(unsupported, ['oklch(0.5 0.1 20)']);
  for (const leaked of ['#111111', '#222222', '#333333', '#444444', '#888888']) {
    assert.ok(!colors.includes(leaked), `${leaked} must not be extracted`);
  }
});

test('extractColorsForFile reads TS/JS colour strings conservatively', () => {
  const source = `
const plain = '#123456';
const anchor = 'href="#abc"';
const style = 'color: #abcdef; background: linear-gradient(90deg, #222222, rgb(1 2 3 / 50%))';
const svelteStyle = \`style="fill: #333333"\`;
const mixed = 'background: color-mix(in srgb, #444444 50%, white)';
// 'color: #555555'
`;
  const { colors, unsupported } = extractColorsForFile(source, 'component.ts');
  assert.deepEqual(colors.sort(), ['#222222', '#333333', '#444444', '#abcdef', 'rgba(1, 2, 3, 0.5)']);
  for (const ignored of ['#123456', '#abc', '#555555']) {
    assert.ok(!colors.includes(ignored), `${ignored} must not be extracted`);
  }
  assert.deepEqual(unsupported, ['color-mix(in srgb, #444444 50%, white)']);
});

test('extractColorsForFile treats a non-colour string as nothing', () => {
  const result = extractColorsForFile("const message = '#123456'; const label = 'hello';", 'logic.mjs');
  assert.deepEqual(result, { colors: [], unsupported: [] });
});

test('extractColorsForFile ignores HTML numeric character references in TS/JS strings', () => {
  const source = `
const chevron = 'color: &#8249;';
const close = 'background: &#10005; border: none';
const hexEntity = 'fill: &#x2039;';
const real = 'color: #8249aa; background: #abc';
const adjacent = 'color:&#8249; #123456';
`;
  const { colors } = extractColorsForFile(source, 'icons.ts');
  assert.deepEqual(colors.sort(), ['#123456', '#8249aa', '#aabbcc']);
  for (const leaked of ['#8249', '#10005', '#2039']) {
    assert.ok(!colors.includes(leaked), `${leaked} must not be extracted`);
  }
});

test('extractColorsForFile ignores numeric entities in HTML while keeping real colours', () => {
  const source = '<p title="&#8249; &#10005; &#x2039;">#123456</p><div style="color: #abcdef;">&#8249;</div>';
  assert.deepEqual(extractColorsForFile(source, 'page.html').colors, ['#123456', '#abcdef']);
});

test('extractColorsForFile ignores numeric entities in Svelte markup and styles', () => {
  const source = `
<div style="color: #123456; background-image: url(&#8249;)">&#10005; &#x2039;</div>
<style>
  .icon::before { content: "&#8249;"; color: #abcdef; }
</style>
`;
  const { colors } = extractColorsForFile(source, 'Page.svelte');
  assert.deepEqual(colors.sort(), ['#123456', '#abcdef']);
});

test('extractColorsForFile ignores numeric entities in CSS content strings', () => {
  const source = '.icon::before { content: "&#8249;"; color: #123456; }';
  assert.deepEqual(extractColorsForFile(source, 'icons.css').colors, ['#123456']);
});

test('extractColorsForFile falls back to CSS extraction for unknown extensions', () => {
  const result = extractColorsForFile('.x { color: #123456; }', 'notes.txt');
  assert.deepEqual(result.colors, ['#123456']);
});

test('color-mix is reported as unsupported colour syntax', () => {
  assert.deepEqual(
    extractUnsupportedColorFunctions('.a { background: color-mix(in srgb, #fff 50%, rgb(0 0 0 / 50%)); }'),
    ['color-mix(in srgb, #fff 50%, rgb(0 0 0 / 50%))'],
  );
});

test('leading-wildcard patterns scan the CWD-relative tree instead of /', () => {
  const dir = fixture({ 'a.svelte': '<div />', 'nested/b.svelte': '<div />', 'c.css': '.x {}' });
  process.chdir(dir);
  try {
    const files = expandPattern('*.svelte').map((file) => file.replaceAll('\\', '/')); // relative to cwd
    assert.deepEqual(files.sort(), ['a.svelte']);
  } finally {
    process.chdir(originalCwd);
  }
});

test('baseline update refuses new entries and allows shrinking', () => {
  const dir = fixture({
    'components.css': '.x { color: #123456; }\n',
    'design.config.json': JSON.stringify({ baseline: 'baseline.json', scan: ['components.css'] }),
    'baseline.json': JSON.stringify({ colors: ['components.css::#123456'] }),
  });
  const config = loadConfig(join(dir, 'design.config.json'));

  writeFileSync(join(dir, 'components.css'), '.x { color: #123456; border-color: #abcdef; }\n');
  assert.throws(
    () => writeBaseline(config, miniSpec),
    (error) => {
      assert.equal(error.code, 'BASELINE_GROWTH');
      assert.deepEqual(error.newEntries, ['components.css::#abcdef']);
      return true;
    },
  );
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'baseline.json'), 'utf8')).colors, ['components.css::#123456']);

  writeBaseline(config, miniSpec, { force: true });
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'baseline.json'), 'utf8')).colors, [
    'components.css::#123456',
    'components.css::#abcdef',
  ]);

  writeFileSync(join(dir, 'components.css'), '.x { color: #abcdef; }\n');
  writeBaseline(config, miniSpec);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'baseline.json'), 'utf8')).colors, ['components.css::#abcdef']);
});

test('checkFailed honours strict stale baseline entries', () => {
  const result = {
    structure: [],
    drift: [],
    mirrors: [],
    colors: { violations: [], stale: ['components.css::#123456'], unsupported: [], stats: {} },
  };
  assert.equal(checkFailed(result), false);
  assert.equal(checkFailed(result, { strict: true }), true);
  const withViolation = structuredClone(result);
  withViolation.colors.stale = [];
  withViolation.colors.violations = [{ file: 'components.css', color: '#abcdef' }];
  assert.equal(checkFailed(withViolation), true);
});

function runCli(args) {
  return spawnSync(process.execPath, [cliPath, ...args], { encoding: 'utf8' });
}

test('CLI update refuses growth with exit 2 and accepts --force', () => {
  const dir = fixture({
    'spec.json': JSON.stringify(miniSpec),
    'components.css': '.x { color: #123456; border-color: #abcdef; }\n',
    'baseline.json': JSON.stringify({ colors: ['components.css::#123456'] }),
    'design.config.json': JSON.stringify({ spec: 'spec.json', baseline: 'baseline.json', scan: ['components.css'] }),
  });
  const configPath = join(dir, 'design.config.json');

  const refused = runCli(['update', '--config', configPath]);
  assert.equal(refused.status, 2, refused.stderr);
  assert.match(refused.stderr, /refused/i);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'baseline.json'), 'utf8')).colors, ['components.css::#123456']);

  const forced = runCli(['update', '--config', configPath, '--force']);
  assert.equal(forced.status, 0, forced.stderr);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'baseline.json'), 'utf8')).colors, [
    'components.css::#123456',
    'components.css::#abcdef',
  ]);
});

function themeCss(spec) {
  const block = (selector, tokens) =>
    `${selector} {\n${Object.entries(tokens)
      .map(([name, value]) => `  ${name}: ${value};`)
      .join('\n')}\n}\n`;
  return block(':root', spec.tokens.light) + block(':root[data-theme="dark"]', spec.tokens.dark);
}

test('CLI check supports --strict and --format json', () => {
  const spec = loadSpec();
  const dir = fixture({
    'theme.css': themeCss(spec),
    'components.css': '.x { color: #ffffff; }\n',
    'baseline.json': JSON.stringify({ colors: ['components.css::#123456'] }),
    'design.config.json': JSON.stringify({
      baseline: 'baseline.json',
      themes: {
        light: { file: 'theme.css', selector: ':root' },
        dark: { file: 'theme.css', selector: ':root[data-theme="dark"]' },
      },
      scan: ['components.css'],
      mirrors: [],
    }),
  });
  const configPath = join(dir, 'design.config.json');

  const normal = runCli(['check', '--config', configPath]);
  assert.equal(normal.status, 0, normal.stdout + normal.stderr);

  const strict = runCli(['check', '--config', configPath, '--strict']);
  assert.equal(strict.status, 1, strict.stdout + strict.stderr);

  const json = runCli(['check', '--config', configPath, '--strict', '--format', 'json']);
  assert.equal(json.status, 1);
  const payload = JSON.parse(json.stdout);
  assert.equal(payload.ok, false);
  assert.equal(payload.specVersion, spec.version);
  assert.deepEqual(payload.structure, []);
  assert.deepEqual(payload.drift, []);
  assert.deepEqual(payload.mirrors, []);
  assert.deepEqual(payload.colors.stale, ['components.css::#123456']);
  assert.deepEqual(payload.colors.violations, []);
  assert.deepEqual(payload.colors.unsupported, []);
  assert.equal(typeof payload.colors.stats.files, 'number');
});
