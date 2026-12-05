import type { FunctionAlias } from '../lambda-types';

const FULL_TRAFFIC_PERCENT = 100;

/** "1", or "1: 90%, 2: 10%" for a weighted alias, as the console's Versions column. */
export function formatAliasVersions(alias: FunctionAlias): string {
  const extras = Object.entries(alias.additionalVersionWeights);
  if (extras.length === 0) return alias.functionVersion;
  const extraTotal = extras.reduce((sum, [, weight]) => sum + weight, 0);
  const parts = [
    `${alias.functionVersion}: ${FULL_TRAFFIC_PERCENT - extraTotal}%`,
    ...extras.map(([version, weight]) => `${version}: ${weight}%`),
  ];
  return parts.join(', ');
}
