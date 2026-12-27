#!/usr/bin/env node
// Lint the bundled agent skills and the README metadata in this repo.
// Dependency free so it can run as `node scripts/lint.mjs` before packing.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MAX_SENTENCE_LENGTH = 140;
export const DOMAIN_SKILL = 'flaxia-design';

export function parseFrontmatter(text) {
  const normalized = text.replaceAll('\r\n', '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split('\n')) {
    const kv = line.match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (kv) fields[kv[1]] = kv[2].replace(/^"(.*)"$/, '$1').trim();
  }
  return { fields, body: normalized.slice(match[0].length) };
}

export function stripCode(text) {
  return text
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .replace(/^([ \t]*)(```|~~~)[\s\S]*?^\1\2[ \t]*$/gm, '')
    .replace(/<!--[\s\S]*?-->/g, '');
}

// Strip inline code and link targets for prose measurements.
export function proseOnly(text) {
  return stripCode(text)
    .replace(/^[ \t]*>[ \t]?/gm, '')
    .replace(/`[^`\n]*`/g, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '');
}

function collectSentences(chunk, out) {
  const flat = chunk.replace(/\s+/g, ' ').trim();
  if (!flat) return;
  for (const japanese of flat.split(/(?<=[。！？])/)) {
    for (const raw of japanese.split(/(?<=[.!?])["')*]*\s+(?=[A-Z`*"'(\[])/)) {
      const sentence = raw.trim();
      if (!sentence) continue;
      out.push({ text: sentence, length: [...sentence].length });
    }
  }
}

export function sentences(text) {
  const out = [];
  const blocks = proseOnly(text).split(
    /\n\s*\n|\n(?=\s*(?:[-*]|\d+\.)\s)|\n(?=\|)|\n(?=#)/,
  );
  for (const block of blocks) {
    if (/^\s*\|/.test(block)) {
      for (const cell of block.split('|')) collectSentences(cell, out);
    } else {
      collectSentences(block.replace(/^\s*(?:[-*]|\d+\.|#+|>)\s+/, ''), out);
    }
  }
  return out;
}

export function punctuationProblems(text) {
  const problems = [];
  const prose = proseOnly(text);
  prose.split('\n').forEach((line, index) => {
    if (/\u2014/.test(line)) problems.push({ line: index + 1, message: 'em dash is not allowed' });
    if (/[\u2018\u2019\u201C\u201D]/.test(line)) problems.push({ line: index + 1, message: 'curly quote is not allowed' });
    if (/\b[A-Za-z0-9-]+, [A-Za-z0-9-]+, (?:and|or) [A-Za-z0-9-]+/.test(line)) {
      problems.push({ line: index + 1, message: 'serial comma is not allowed' });
    }
  });
  return problems;
}

export function headingProblems(text) {
  const problems = [];
  stripCode(text)
    .split('\n')
    .forEach((line) => {
      const match = line.match(/^(#{1,6})\s+(.*)$/);
      if (!match) return;
      const title = match[2].replace(/`[^`]*`/g, '').trim();
      const words = title.split(/\s+/).filter(Boolean);
      // Only flag ASCII Title Case headings; Japanese and plain headings pass.
      if (words.length < 4) return;
      if (!words.some((word) => /[A-Za-z]/.test(word))) return;
      const capitalized = words.slice(1).filter((word) => /^[A-Z][a-z]+$/.test(word));
      if (capitalized.length >= words.length - 2) {
        problems.push(`heading is not sentence case: "${match[2]}"`);
      }
    });
  return problems;
}

function walkMarkdown(dir) {
  if (!existsSync(dir)) return [];
  const files = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...walkMarkdown(path));
    else if (name.endsWith('.md')) files.push(path);
  }
  return files;
}

function headingSlugs(text) {
  return new Set(
    stripCode(text)
      .split('\n')
      .filter((line) => /^#{1,6}\s/.test(line))
      .map((line) =>
        line
          .replace(/^#+\s+/, '')
          .replace(/`[^`]*`/g, '')
          .trim()
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s_-]/gu, '')
          .replace(/\s+/g, '-'),
      ),
  );
}

function beforeYouFinishTable(body) {
  const match = body.match(/^## Before you finish\s*\n+((?:\|.*(?:\n|$))+)/m);
  return match ? match[1].trim().split('\n') : null;
}

function tableColumnCount(line) {
  return line.split('|').length - 2;
}

export function lint(root = process.cwd()) {
  const errors = [];
  const fail = (file, message) => errors.push(`${file}: ${message}`);
  const read = (path) => readFileSync(join(root, path), 'utf8');
  const readmePath = 'README.md';
  const specPath = 'design-language.json';

  if (!existsSync(join(root, readmePath))) {
    return [`${readmePath}: missing README.md`];
  }
  if (!existsSync(join(root, specPath))) {
    return [`${specPath}: missing design-language.json`];
  }
  const readme = readFileSync(join(root, readmePath), 'utf8');
  const spec = JSON.parse(readFileSync(join(root, specPath), 'utf8'));

  // Spec version must match the version line in the README overview.
  const versionLine = readme.match(/^-\s*バージョン[:：]\s*(\d+\.\d+\.\d+)\s*$/m);
  if (!versionLine) fail(readmePath, 'missing overview line "- バージョン: X.Y.Z"');
  else if (versionLine[1] !== spec.version) {
    fail(readmePath, `version ${versionLine[1]} must match design-language.json version ${spec.version}`);
  }

  const skillsRoot = join(root, 'skills');
  if (!existsSync(skillsRoot)) return [...errors, 'skills/: missing skills directory'];
  const skillNames = readdirSync(skillsRoot)
    .filter((name) => statSync(join(skillsRoot, name)).isDirectory())
    .sort();

  for (const name of skillNames) {
    const dir = `skills/${name}`;
    const entry = `${dir}/SKILL.md`;
    if (!existsSync(join(root, entry))) {
      fail(dir, 'missing SKILL.md');
      continue;
    }
    const text = readFileSync(join(root, entry), 'utf8');
    const fm = parseFrontmatter(text);
    if (!fm) {
      fail(entry, 'missing frontmatter');
      continue;
    }
    const { fields, body } = fm;
    if (fields.name !== name) fail(entry, `frontmatter name "${fields.name}" must match directory "${name}"`);
    if (!fields.description) fail(entry, 'missing description');

    const h1 = body.match(/^# (.+)$/m);
    if (!h1) fail(entry, 'missing H1');
    else if (/[:\u2014`]/.test(h1[1])) fail(entry, `H1 must be a plain name: "${h1[1]}"`);

    const userInvoked = fields['disable-model-invocation'] === 'true';

    const readmePrefix = `- [**${name}**](skills/${name}/SKILL.md): `;
    const readmeLine = readme.split('\n').find((line) => line.startsWith(readmePrefix));
    if (!readmeLine) {
      fail(readmePath, `missing line for skill "${name}": ${readmePrefix}<description>`);
    } else {
      const actual = readmeLine.slice(readmePrefix.length).replace(/\*\*/g, '');
      const expected = fields.description + (userInvoked ? ' User-invoked.' : '');
      if (actual !== expected) {
        fail(readmePath, `line for "${name}" must read: ${expected}`);
      }
    }

    if (name === DOMAIN_SKILL) {
      if (!/^## Reporting\s*$/m.test(body)) fail(entry, 'domain skill needs a `## Reporting` section');
      if (!body.includes('(reporting.md)')) fail(entry, 'domain skill must link reporting.md');
      if (!existsSync(join(root, dir, 'reporting.md'))) fail(dir, 'domain skill needs reporting.md');
    }

    const table = beforeYouFinishTable(body);
    if (name === DOMAIN_SKILL && !table) {
      fail(entry, 'domain skill needs a `## Before you finish` table');
    }
    if (table) {
      const headerCols = tableColumnCount(table[0]);
      if (headerCols !== 2) fail(entry, '`Before you finish` table must have exactly two columns');
      for (const row of table) {
        if (tableColumnCount(row) !== 2) {
          fail(entry, '`Before you finish` rows must all have exactly two columns');
          break;
        }
      }
    }

    const skillDirAbs = join(root, dir);
    const files = walkMarkdown(skillDirAbs);
    const linked = new Set([resolve(skillDirAbs, 'SKILL.md')]);

    for (const file of files) {
      const rel = relative(root, file).replaceAll('\\', '/');
      const content = readFileSync(file, 'utf8');
      const linkSource = stripCode(content).replace(/`[^`\n]*`/g, '');
      for (const match of linkSource.matchAll(/\]\(([^)\s]+)\)/g)) {
        const target = match[1];
        if (/^(https?:|mailto:)/.test(target)) continue;
        const [rawPath, rawHash] = target.split('#');
        const pathPart = decodeURIComponent(rawPath);
        const dest = pathPart ? resolve(dirname(file), pathPart) : file;
        if (dest !== skillDirAbs && !dest.startsWith(`${skillDirAbs}/`) && !dest.startsWith(`${skillDirAbs}\\`)) {
          fail(rel, `link leaves the skill directory: ${target}`);
          continue;
        }
        if (!existsSync(dest)) {
          fail(rel, `broken link: ${target}`);
          continue;
        }
        if (dest !== file) linked.add(dest);
        if (rawHash) {
          const hash = decodeURIComponent(rawHash).toLowerCase();
          if (!headingSlugs(readFileSync(dest, 'utf8')).has(hash)) {
            fail(rel, `broken anchor: ${target}`);
          }
        }
      }

      for (const problem of punctuationProblems(content)) {
        fail(rel, `${problem.message} (line ${problem.line})`);
      }
      for (const problem of headingProblems(content)) {
        fail(rel, problem);
      }
      for (const sentence of sentences(content)) {
        if (sentence.length > MAX_SENTENCE_LENGTH) {
          fail(rel, `sentence is ${sentence.length} chars (max ${MAX_SENTENCE_LENGTH}): ${sentence.text.slice(0, 60)}...`);
        }
      }
    }

    for (const file of files) {
      if (!linked.has(resolve(file))) {
        fail(relative(root, file).replaceAll('\\', '/'), 'supporting file is not linked from anywhere in its skill');
      }
    }
  }

  for (const line of readme.split('\n')) {
    const match = line.match(/^- \[\*\*([^*]+)\*\*\]\(skills\//);
    if (match && !skillNames.includes(match[1])) {
      fail(readmePath, `lists a skill with no directory: ${match[1]}`);
    }
  }

  return errors;
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const errors = lint(root);
  if (errors.length > 0) {
    for (const error of errors) console.error(`lint: ${error}`);
    console.error(`lint: failed (${errors.length} errors)`);
    process.exit(1);
  }
  console.log('lint: ok');
}
