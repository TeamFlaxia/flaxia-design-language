// Consumer configuration for the design-language checker.
//
// Every Flaxia repo keeps its own design.config.json (paths, theme blocks,
// scan scope, baseline) while the specification and the checker live here.
import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';

export const DEFAULT_CONFIG_NAME = 'design.config.json';

/**
 * Load design.config.json and resolve every path against the config's own
 * directory. Returns the raw config plus resolved `spec`, `baseline`,
 * `themes`, `scan` and `mirrors`.
 */
export function loadConfig(configPath = DEFAULT_CONFIG_NAME) {
  const absolute = resolve(configPath);
  const config = JSON.parse(readFileSync(absolute, 'utf8'));
  const root = dirname(absolute);
  const path = (value) => (isAbsolute(value) ? value : resolve(root, value));

  return {
    ...config,
    path: absolute,
    root,
    // null means "use the spec shipped with this package".
    specPath: config.spec ? path(config.spec) : null,
    baselinePath: path(config.baseline ?? 'design/color-baseline.json'),
    themes: Object.fromEntries(
      Object.entries(config.themes ?? {}).map(([theme, block]) => [theme, { ...block, path: path(block.file) }]),
    ),
    scan: (config.scan ?? []).map((pattern) => ({ pattern, absolute: path(pattern) })),
    mirrors: (config.mirrors ?? []).map((mirror) => ({ ...mirror, path: path(mirror.file) })),
  };
}
