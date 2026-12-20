import type { MetricSeries } from '../../../../components/MetricChart';
import { insightsTimestampToIso } from './insights-model';
import type { QueryResult } from './insights-types';
import { splitCommands } from './query-commands';

/** More bars than this would not be readable; the chart says how many it leaves out. */
export const MAX_BAR_GROUPS = 50;
const BIN_EXPRESSION = /^bin\s*\(/i;
const ALIAS_PATTERN = /^(.*?)\s+as\s+(\S+)$/i;
const BY_CLAUSE = /\sby\s+([\s\S]+)$/i;
const NO_GROUP_VALUE = '-';

interface GroupField {
  name: string;
  isBin: boolean;
}

export type QueryChart =
  | { kind: 'line'; series: MetricSeries[] }
  | {
      kind: 'bar';
      categories: string[];
      series: { title: string; values: Array<number | null> }[];
      hiddenGroups: number;
    };

/** Splits on commas outside parentheses: "bin(5m), level" is two expressions. */
function splitExpressions(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const character of text) {
    if (character === '(') depth += 1;
    if (character === ')') depth -= 1;
    if (character === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += character;
  }
  parts.push(current.trim());
  return parts.filter((part) => part.length > 0);
}

/** The fields the last stats command groups by; a field is named by its alias or expression. */
export function statsGroupFields(queryText: string): GroupField[] | null {
  const statsCommand = splitCommands(queryText)
    .filter((command) => /^stats\s/i.test(command))
    .at(-1);
  if (!statsCommand) return null;
  const byClause = BY_CLAUSE.exec(statsCommand)?.[1];
  if (!byClause) return [];
  return splitExpressions(byClause).map((expression) => {
    const alias = ALIAS_PATTERN.exec(expression);
    const source = alias?.[1]?.trim() ?? expression;
    return { name: alias?.[2] ?? expression, isBin: BIN_EXPRESSION.test(source) };
  });
}

function toNumber(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function seriesTitle(groupLabel: string, aggregate: string, aggregateCount: number): string {
  if (!groupLabel) return aggregate;
  return aggregateCount > 1 ? `${groupLabel} ${aggregate}` : groupLabel;
}

function lineChart(
  result: QueryResult,
  binField: string,
  otherGroups: string[],
  aggregates: string[],
) {
  const seriesByTitle = new Map<string, MetricSeries>();
  for (const record of result.records) {
    const timestamp = insightsTimestampToIso(record[binField] ?? '');
    if (!timestamp) continue;
    const groupLabel = otherGroups.map((field) => record[field] ?? NO_GROUP_VALUE).join(', ');
    for (const aggregate of aggregates) {
      const value = toNumber(record[aggregate]);
      if (value === null) continue;
      const title = seriesTitle(groupLabel, aggregate, aggregates.length);
      const series = seriesByTitle.get(title) ?? { id: title, label: title, points: [] };
      series.points.push({ timestamp, value });
      seriesByTitle.set(title, series);
    }
  }
  const series = [...seriesByTitle.values()].map((entry) => ({
    ...entry,
    points: entry.points.sort((first, second) => first.timestamp.localeCompare(second.timestamp)),
  }));
  return series.length > 0 ? ({ kind: 'line', series } as const) : null;
}

function barChart(result: QueryResult, groups: string[], aggregates: string[]): QueryChart | null {
  if (groups.length === 0) {
    const record = result.records[0] ?? {};
    return {
      kind: 'bar',
      categories: aggregates,
      series: [{ title: 'Value', values: aggregates.map((field) => toNumber(record[field])) }],
      hiddenGroups: 0,
    };
  }
  const records = result.records.slice(0, MAX_BAR_GROUPS);
  return {
    kind: 'bar',
    categories: records.map((record) =>
      groups.map((field) => record[field] ?? NO_GROUP_VALUE).join(', '),
    ),
    series: aggregates.map((aggregate) => ({
      title: aggregate,
      values: records.map((record) => toNumber(record[aggregate])),
    })),
    hiddenGroups: Math.max(0, result.records.length - MAX_BAR_GROUPS),
  };
}

/**
 * The Visualization tab's chart: a line per series over time for `stats ... by bin()`, bars for
 * other stats. Null when the query has no stats command or the results hold no numbers.
 */
export function toQueryChart(queryText: string, result: QueryResult): QueryChart | null {
  const groups = statsGroupFields(queryText);
  if (groups === null || result.records.length === 0) return null;
  const groupNames = groups.map((group) => group.name);
  const aggregates = result.fields.filter((field) => !groupNames.includes(field));
  if (aggregates.length === 0) return null;
  const binField = groups.find((group) => group.isBin)?.name;
  if (binField) {
    const otherGroups = groupNames.filter((name) => name !== binField);
    return lineChart(result, binField, otherGroups, aggregates);
  }
  return barChart(result, groupNames, aggregates);
}
