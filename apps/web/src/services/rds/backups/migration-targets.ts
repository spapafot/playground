import type { EngineVersion, ServedEngine } from '../rds-types';
import type { Snapshot } from './backups-types';

const AURORA_ENGINES: Partial<Record<string, ServedEngine>> = {
  mysql: 'aurora-mysql',
  postgres: 'aurora-postgresql',
};
// Aurora Limitless needs a cluster of its own kind
const LIMITLESS_SUFFIX = '-limitless';

function compareVersions(left: string, right: string): number {
  return left.localeCompare(right, undefined, { numeric: true });
}

/** "13.23" of "13.23-rds.20260224": the version of the community edition. */
function communityVersion(version: string): string {
  return version.split('-')[0] ?? version;
}

/** "8.0" of MySQL "8.0.39", "16" of PostgreSQL "16.4". */
function majorVersionOf({ engine, engineVersion }: Snapshot): string {
  const partCount = engine === 'mysql' ? 2 : 1;
  return communityVersion(engineVersion ?? '')
    .split('.')
    .slice(0, partCount)
    .join('.');
}

/** The Aurora engine that a snapshot can become a cluster of, or null when there is none. */
export function auroraEngineOf(snapshot: Snapshot): ServedEngine | null {
  if (snapshot.kind !== 'instance') return null;
  return AURORA_ENGINES[snapshot.engine] ?? null;
}

/**
 * The Aurora versions that RDS migrates the snapshot to, oldest first. For PostgreSQL: the same
 * major version, with the same or a later minor version. For MySQL: the same or a later major
 * version. The catalog doesn't name the MySQL minor version that an Aurora version stands for.
 */
export function migrationTargets(
  snapshot: Snapshot,
  versions: readonly EngineVersion[],
): EngineVersion[] {
  const major = majorVersionOf(snapshot);
  const stored = communityVersion(snapshot.engineVersion ?? '');
  return versions
    .filter(({ version, majorVersion }) => {
      if (!majorVersion || version.endsWith(LIMITLESS_SUFFIX)) return false;
      if (snapshot.engine === 'mysql') return compareVersions(majorVersion, major) >= 0;
      return majorVersion === major && compareVersions(communityVersion(version), stored) >= 0;
    })
    .sort((left, right) => compareVersions(left.version, right.version));
}

/** The newest target of the snapshot's own major version, so that nobody upgrades by accident. */
export function preferredTarget(
  snapshot: Snapshot,
  targets: readonly EngineVersion[],
): EngineVersion | undefined {
  const major = majorVersionOf(snapshot);
  const sameMajor = targets.filter((target) => target.majorVersion === major);
  return sameMajor.at(-1) ?? targets.at(-1);
}
