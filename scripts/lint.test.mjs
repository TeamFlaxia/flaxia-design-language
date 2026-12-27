import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { lint, parseFrontmatter } from './lint.mjs';

const temporaryDirs = [];

after(() => {
  for (const dir of temporaryDirs) rmSync(dir, { recursive: true, force: true });
});

function makeRepo(overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'flaxia-lint-'));
  temporaryDirs.push(dir);
  const files = {
    'design-language.json': JSON.stringify({ version: '1.0.0' }),
    'README.md': [
      '# Fixture',
      '',
      '- バージョン: 1.0.0',
      '- [**demo**](skills/demo/SKILL.md): 説明文。',
      '',
    ].join('\n'),
    'skills/demo/SKILL.md': [
      '---',
      'name: demo',
      'description: 説明文。',
      '---',
      '# Demo',
      '',
      '本文。',
      '',
      '## Before you finish',
      '',
      '| 検出パターン | 修正 |',
      '| --- | --- |',
      '| hex | token |',
      '',
      '## Reporting',
      '',
      '詳細は [reporting.md](reporting.md)。',
      '',
    ].join('\n'),
    'skills/demo/reporting.md': '# 報告\n\n短い文。\n',
    ...overrides,
  };
  for (const [name, content] of Object.entries(files)) {
    if (content === null) continue;
    const path = join(dir, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return dir;
}

test('parseFrontmatter reads fields and body', () => {
  const parsed = parseFrontmatter('---\nname: demo\ndescription: "説明。"\ndisable-model-invocation: true\n---\n# Demo\n\n本文。\n');
  assert.equal(parsed.fields.name, 'demo');
  assert.equal(parsed.fields.description, '説明。');
  assert.equal(parsed.fields['disable-model-invocation'], 'true');
  assert.match(parsed.body, /^# Demo/);
  assert.equal(parseFrontmatter('no frontmatter'), null);
});

test('a valid fixture passes lint', () => {
  assert.deepEqual(lint(makeRepo()), []);
});

test('README skill line mismatch is detected', () => {
  const dir = makeRepo({
    'README.md': '# Fixture\n\n- バージョン: 1.0.0\n- [**demo**](skills/demo/SKILL.md): 別の説明。\n',
  });
  const errors = lint(dir);
  assert.ok(errors.some((error) => /must read: 説明文。/.test(error)), errors.join('\n'));
});

test('README lists a skill without a directory', () => {
  const dir = makeRepo({
    'README.md':
      '# Fixture\n\n- バージョン: 1.0.0\n- [**demo**](skills/demo/SKILL.md): 説明文。\n- [**ghost**](skills/ghost/SKILL.md): 幽霊。\n',
  });
  const errors = lint(dir);
  assert.ok(errors.some((error) => /lists a skill with no directory: ghost/.test(error)), errors.join('\n'));
});

test('Before you finish table must have exactly two columns', () => {
  const dir = makeRepo({
    'skills/demo/SKILL.md': [
      '---',
      'name: demo',
      'description: 説明文。',
      '---',
      '# Demo',
      '',
      '## Before you finish',
      '',
      '| 検出パターン | 修正 | メモ |',
      '| --- | --- | --- |',
      '| hex | token | x |',
      '',
      '## Reporting',
      '',
      '[reporting.md](reporting.md)',
      '',
    ].join('\n'),
  });
  const errors = lint(dir);
  assert.ok(errors.some((error) => /exactly two columns/.test(error)), errors.join('\n'));
});

test('broken local links and anchors are detected', () => {
  const dir = makeRepo({
    'skills/demo/SKILL.md': [
      '---',
      'name: demo',
      'description: 説明文。',
      '---',
      '# Demo',
      '',
      '## Before you finish',
      '',
      '| 検出パターン | 修正 |',
      '| --- | --- |',
      '| hex | token |',
      '',
      '## Reporting',
      '',
      '[reporting.md](missing.md) と [reporting.md](reporting.md#no-such-heading)。',
      '',
    ].join('\n'),
    'skills/demo/extra.md': '# Extra\n\n本文。\n',
  });
  const errors = lint(dir);
  assert.ok(errors.some((error) => /broken link: missing\.md/.test(error)), errors.join('\n'));
  assert.ok(errors.some((error) => /broken anchor: reporting\.md#no-such-heading/.test(error)), errors.join('\n'));
  assert.ok(errors.some((error) => /supporting file is not linked/.test(error)), errors.join('\n'));
});

test('README version must match design-language.json version', () => {
  const dir = makeRepo({
    'README.md': '# Fixture\n\n- バージョン: 2.0.0\n- [**demo**](skills/demo/SKILL.md): 説明文。\n',
  });
  const errors = lint(dir);
  assert.ok(
    errors.some((error) => /version 2\.0\.0 must match design-language\.json version 1\.0\.0/.test(error)),
    errors.join('\n'),
  );
});

test('prose rules reject em dash, curly quotes and long sentences', () => {
  const dir = makeRepo({
    'skills/demo/reporting.md': `# 報告\n\n禁止 — の記号と “引用”。\n\n${'長'.repeat(141)}。\n`,
  });
  const errors = lint(dir);
  assert.ok(errors.some((error) => /em dash/.test(error)), errors.join('\n'));
  assert.ok(errors.some((error) => /curly quote/.test(error)), errors.join('\n'));
  assert.ok(errors.some((error) => /max 140/.test(error)), errors.join('\n'));
});
