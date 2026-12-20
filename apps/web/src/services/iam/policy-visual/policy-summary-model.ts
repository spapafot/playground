import {
  ACCESS_LEVEL_LABELS,
  ACCESS_LEVELS,
  type AccessLevel,
  type PolicyService,
} from './policy-actions-api';

export interface SummaryRow {
  service: string;
  /**
   * How the row counts towards "n of 25 services": one catalog service, every one ("*"), or none
   * (NotAction, and services the catalog does not know).
   */
  serviceCount: 'one' | 'all' | 'none';
  /** For example ["Full access"] or ["Full: List", "Limited: Write"]. */
  accessLevel: string[];
  resources: string[];
  conditions: string[];
}

export interface PolicySummary {
  allow: SummaryRow[];
  deny: SummaryRow[];
  /** How many services the catalog knows, for "Allow (1 of 25 services)". */
  catalogSize: number;
}

const ALL_RESOURCES = 'All resources';
const NO_CONDITION = 'None';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toStrings(value: unknown): string[] {
  const values = Array.isArray(value) ? value : value === undefined ? [] : [value];
  return values.map((item) => (typeof item === 'string' ? item : JSON.stringify(item)));
}

/** IAM action patterns ignore case; "*" stands for any text and "?" for one character. */
function toPattern(name: string): RegExp {
  const pattern = name
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replaceAll('*', '.*')
    .replaceAll('?', '.');
  return new RegExp(`^${pattern}$`, 'i');
}

function describeAccess(service: PolicyService, names: string[]): string[] {
  const patterns = names.map(toPattern);
  const full: AccessLevel[] = [];
  const limited: AccessLevel[] = [];
  for (const level of ACCESS_LEVELS) {
    const levelActions = service.actions.filter((action) => action.accessLevel === level);
    const matched = levelActions.filter((action) =>
      patterns.some((pattern) => pattern.test(action.name)),
    );
    if (matched.length === 0) continue;
    (matched.length === levelActions.length ? full : limited).push(level);
  }
  if (full.length === 0 && limited.length === 0) return [`Unknown actions: ${names.join(', ')}`];
  const levelsInService = ACCESS_LEVELS.filter((level) =>
    service.actions.some((action) => action.accessLevel === level),
  );
  if (limited.length === 0 && full.length === levelsInService.length) return ['Full access'];
  const label = (levels: AccessLevel[]) =>
    levels.map((level) => ACCESS_LEVEL_LABELS[level]).join(', ');
  return [
    ...(full.length > 0 ? [`Full: ${label(full)}`] : []),
    ...(limited.length > 0 ? [`Limited: ${label(limited)}`] : []),
  ];
}

function describeResources(statement: Record<string, unknown>): string[] {
  if (statement.NotResource !== undefined) {
    return [`All resources except ${toStrings(statement.NotResource).join(', ')}`];
  }
  const resources = toStrings(statement.Resource);
  if (resources.includes('*')) return [ALL_RESOURCES];
  return resources.length > 0 ? resources : ['-'];
}

function describeConditions(condition: unknown): string[] {
  if (!isRecord(condition)) return [NO_CONDITION];
  const lines = Object.entries(condition).flatMap(([operator, entries]) =>
    isRecord(entries)
      ? Object.entries(entries).map(
          ([key, values]) => `${key} ${operator} ${toStrings(values).join(', ')}`,
        )
      : [],
  );
  return lines.length > 0 ? lines : [NO_CONDITION];
}

function summarizeStatement(
  statement: Record<string, unknown>,
  catalog: PolicyService[],
): SummaryRow[] {
  const resources = describeResources(statement);
  const conditions = describeConditions(statement.Condition);
  if (statement.NotAction !== undefined) {
    const excluded = toStrings(statement.NotAction).join(', ');
    return [
      {
        service: 'All services',
        serviceCount: 'none',
        accessLevel: [`All actions except ${excluded}`],
        resources,
        conditions,
      },
    ];
  }
  const actions = toStrings(statement.Action);
  if (actions.includes('*')) {
    return [
      {
        service: 'All services',
        serviceCount: 'all',
        accessLevel: ['Full access'],
        resources,
        conditions,
      },
    ];
  }
  const namesByPrefix = new Map<string, string[]>();
  for (const action of actions) {
    const [prefix = '', name = ''] = action.split(':', 2);
    namesByPrefix.set(prefix.toLowerCase(), [
      ...(namesByPrefix.get(prefix.toLowerCase()) ?? []),
      name,
    ]);
  }
  return [...namesByPrefix].map(([prefix, names]) => {
    const service = catalog.find((entry) => entry.prefix === prefix);
    return {
      service: service?.name ?? prefix,
      serviceCount: service ? 'one' : 'none',
      accessLevel: service ? describeAccess(service, names) : names,
      resources,
      conditions,
    };
  });
}

function byService(first: SummaryRow, second: SummaryRow): number {
  return first.service.localeCompare(second.service);
}

/** The console's policy summary, or null for a document that is not valid JSON. */
export function summarizePolicy(document: string, catalog: PolicyService[]): PolicySummary | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(document);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const statements = (
    Array.isArray(parsed.Statement) ? parsed.Statement : [parsed.Statement]
  ).filter(isRecord);
  const rowsOf = (effect: string) =>
    statements
      .filter((statement) => statement.Effect === effect)
      .flatMap((statement) => summarizeStatement(statement, catalog))
      .sort(byService);
  return { allow: rowsOf('Allow'), deny: rowsOf('Deny'), catalogSize: catalog.length };
}

export function countServices(rows: SummaryRow[], catalogSize: number): number {
  if (rows.some((row) => row.serviceCount === 'all')) return catalogSize;
  return new Set(rows.filter((row) => row.serviceCount === 'one').map((row) => row.service)).size;
}
