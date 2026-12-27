#!/usr/bin/env node
// flaxia-design [check|update] [--config design.config.json] [--strict] [--format json] [--force]
import { checkFailed, runCheck, writeBaseline } from './check.mjs';
import { loadConfig } from './config.mjs';
import { loadSpec } from './index.mjs';

const USAGE = 'usage: flaxia-design [check|update] [--config design.config.json] [--strict] [--format json] [--force]';

function usageError(message) {
  console.error(message);
  console.error(USAGE);
  process.exit(2);
}

function parseArgs(argv) {
  const hasCommand = argv[0] && !argv[0].startsWith('--');
  const command = hasCommand ? argv[0] : 'check';
  const rest = hasCommand ? argv.slice(1) : argv;
  let config = 'design.config.json';
  let strict = false;
  let force = false;
  let format = 'text';
  let formatSpecified = false;

  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === '--config') {
      const value = rest[++i];
      if (!value) return { error: '--config needs a path' };
      config = value;
    } else if (arg.startsWith('--config=')) {
      config = arg.slice('--config='.length);
    } else if (arg === '--strict') {
      strict = true;
    } else if (arg === '--force') {
      force = true;
    } else if (arg === '--format') {
      const value = rest[++i];
      if (!value) return { error: '--format needs a value' };
      format = value;
      formatSpecified = true;
    } else if (arg.startsWith('--format=')) {
      format = arg.slice('--format='.length);
      formatSpecified = true;
    } else {
      return { error: `unknown option: ${arg}` };
    }
  }

  return { command, config, strict, force, format, formatSpecified };
}

function report(title, issues, { warning = false } = {}) {
  const mark = issues.length === 0 ? 'ok' : warning ? 'warn' : 'FAIL';
  console.log(`  ${mark.padEnd(4)} ${title}${issues.length ? ` (${issues.length})` : ''}`);
  for (const issue of issues) console.log(`       - ${issue}`);
}

const parsed = parseArgs(process.argv.slice(2));
if (parsed.error) usageError(parsed.error);

const { command, config: configPath, strict, force, format, formatSpecified } = parsed;

if (!['check', 'update'].includes(command)) usageError(`unknown command: ${command}`);
if (!['text', 'json'].includes(format)) usageError(`unknown format: ${format}`);

if (command === 'update') {
  if (strict || formatSpecified) usageError('update accepts only --config and --force');
  const config = loadConfig(configPath);
  const spec = loadSpec(config.specPath ?? undefined);
  try {
    const count = writeBaseline(config, spec, { force });
    console.log(`design: wrote ${config.baselinePath} (${count} baselined literals)`);
  } catch (error) {
    if (error.code === 'BASELINE_GROWTH') {
      console.error(`design: baseline update refused: ${error.message}`);
      console.error('design: review the new literals, add them to design-language.json or the CSS, then re-run with --force only if approved');
      process.exit(2);
    }
    throw error;
  }
  process.exit(0);
}

const result = runCheck(configPath);
const { spec, structure, drift, mirrors, colors } = result;
const failed = checkFailed(result, { strict });

if (format === 'json') {
  console.log(
    JSON.stringify({
      ok: !failed,
      specVersion: spec.version,
      structure,
      drift,
      mirrors,
      colors: {
        violations: colors.violations,
        stale: colors.stale,
        unsupported: colors.unsupported,
        stats: colors.stats,
      },
    }),
  );
  process.exit(failed ? 1 : 0);
}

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
report('stale baseline entries (run update to tighten)', colors.stale, { warning: !strict });
console.log(
  `  info scanned ${colors.stats.files} files, ${colors.stats.usages} colour usages (${colors.stats.unique} unique); ` +
    `${colors.stats.approved} approved literals, ${colors.stats.baselined} baselined`,
);

if (failed) {
  console.error('design-language check failed');
  process.exit(1);
}
console.log('design-language check passed');
