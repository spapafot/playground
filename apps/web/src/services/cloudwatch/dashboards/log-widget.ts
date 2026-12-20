/** One leading "SOURCE '<log group>' |" of a dashboard Logs Insights query. */
const SOURCE_PATTERN = /^\s*SOURCE\s+(['"])([^'"]+)\1\s*\|/i;

export interface LogWidgetQuery {
  logGroupNames: string[];
  /** The query without its SOURCE commands. */
  queryString: string;
}

/**
 * Splits "SOURCE 'a' | SOURCE 'b' | fields ..." into the log groups and the rest. The emulator
 * scans no log group named in a SOURCE command, so the groups go to StartQuery as a parameter.
 */
export function splitLogWidgetQuery(query: string): LogWidgetQuery {
  const logGroupNames: string[] = [];
  let rest = query;
  let match = SOURCE_PATTERN.exec(rest);
  while (match) {
    logGroupNames.push(match[2] ?? '');
    rest = rest.slice(match[0].length);
    match = SOURCE_PATTERN.exec(rest);
  }
  return { logGroupNames, queryString: rest.trim() };
}

/** The query as the console stores it: one SOURCE command per log group, then the query. */
export function joinLogWidgetQuery(logGroupNames: readonly string[], queryString: string): string {
  return [...logGroupNames.map((name) => `SOURCE '${name}'`), queryString.trim()].join(' | ');
}
