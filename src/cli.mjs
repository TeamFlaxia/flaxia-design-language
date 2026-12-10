#!/usr/bin/env node
// flaxia-design [check|update] [--config design.config.json]
import { runCheck, writeBaseline } from './check.mjs';
import { loadConfig } from './config.mjs';
import { loadSpec } from './index.mjs';

function parseArgs(argv) {
  const command = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'check';
  const rest = command === argv[0] ? argv.slice(1) : argv;
  let config = 'design.config.json';
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--config') config = rest[i + 1];
    else if (rest[i].startsWith('--config=')) config = rest[i].slice('--config='.length);
  }
  return { command, config };
}

function report(title, issues, { warning = false } = {}) {
  const mark = issues.length === 0 ? 'ok' : warning ? 'warn' : 'FAIL';
  console.log(`  ${mark.padEnd(4)} ${title}${issues.length ? ` (${issues.length})` : ''}`);
  for (const issue of issues) console.log(`       - ${issue}`);
}

const { command, config: configPath } = parseArgs(process.argv.slice(2));

if (command === 'update') {
  const config = loadConfig(configPath);
  const spec = loadSpec(config.specPath ?? undefined);
  const count = writeBaseline(config, spec);
  console.log(`design: wrote ${config.baselinePath} (${count} baselined literals)`);
  process.exit(0);
}

if (command !== 'check') {
  console.error('usage: flaxia-design [check|update] [--config design.config.json]');
  process.exit(2);
}

const { spec, structure, drift, mirrors, colors } = runCheck(configPath);

console.log(`Flaxia design language ${spec.version}`);
report('spec structure', structure);
report('token drift', drift);
report('mirror blocks', mirrors);
report(
  'unapproved colour literals',
  colors.violations.map((violation) => `${violation.file}: ${violation.color} (add it to the design language or use a token)`),
);
report(
  'unsupported colour syntax',
  colors.unsupported.map((violation) => `${violation.file}: ${violation.color} (use HEX or rgb()/rgba())`),
);
report('stale baseline entries (run update to tighten)', colors.stale, { warning: true });
console.log(
  `  info scanned ${colors.stats.files} files, ${colors.stats.usages} colour usages (${colors.stats.unique} unique); ` +
    `${colors.stats.approved} approved literals, ${colors.stats.baselined} baselined`,
);

const failed = structure.length + drift.length + mirrors.length + colors.violations.length + colors.unsupported.length;
if (failed > 0) {
  console.error('design-language check failed');
  process.exit(1);
}
console.log('design-language check passed');
