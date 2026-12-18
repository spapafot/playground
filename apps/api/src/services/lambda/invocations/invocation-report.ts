const REPORT_PREFIX = 'REPORT RequestId: ';
/** The JSON log format writes the report as a record of this type. */
export const JSON_REPORT_TYPE = 'platform.report';
const FIELD_SEPARATOR = '\t';
const FIELD_PATTERN = /^\s*([A-Za-z ]+):\s*([\d.]+)\s*(ms|MB)?\s*$/;

/** The figures Lambda writes in the report that ends every invocation's log. */
export interface InvocationReport {
  requestId: string;
  durationMs: number | null;
  billedDurationMs: number | null;
  memorySizeMb: number | null;
  maxMemoryUsedMb: number | null;
  /** Only on cold starts. */
  initDurationMs: number | null;
}

const FIELD_KEYS: Record<string, keyof Omit<InvocationReport, 'requestId'>> = {
  Duration: 'durationMs',
  'Billed Duration': 'billedDurationMs',
  'Memory Size': 'memorySizeMb',
  'Max Memory Used': 'maxMemoryUsedMb',
  'Init Duration': 'initDurationMs',
};

const JSON_METRIC_KEYS: Record<string, keyof Omit<InvocationReport, 'requestId'>> = {
  durationMs: 'durationMs',
  billedDurationMs: 'billedDurationMs',
  memorySizeMB: 'memorySizeMb',
  maxMemoryUsedMB: 'maxMemoryUsedMb',
  initDurationMs: 'initDurationMs',
};

function emptyReport(requestId: string): InvocationReport {
  return {
    requestId,
    durationMs: null,
    billedDurationMs: null,
    memorySizeMb: null,
    maxMemoryUsedMb: null,
    initDurationMs: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** {"type":"platform.report","record":{"requestId":"...","metrics":{"durationMs":7.1,...}}} */
function parseJsonReport(line: string): InvocationReport | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.type !== JSON_REPORT_TYPE || !isRecord(parsed.record)) {
    return null;
  }
  const { requestId, metrics } = parsed.record;
  if (typeof requestId !== 'string' || !requestId) return null;
  const report = emptyReport(requestId);
  for (const [name, value] of Object.entries(isRecord(metrics) ? metrics : {})) {
    const key = JSON_METRIC_KEYS[name];
    if (key && typeof value === 'number') report[key] = value;
  }
  return report;
}

/**
 * Reads one report, for example from the log tail of an invocation or a log event: a REPORT line
 * in the Text log format, or a platform.report record in the JSON log format.
 */
export function parseReportLine(line: string): InvocationReport | null {
  const trimmed = line.trim();
  if (trimmed.startsWith('{')) return parseJsonReport(trimmed);
  const start = line.indexOf(REPORT_PREFIX);
  if (start === -1) return null;

  const [requestIdField = '', ...fields] = line
    .slice(start + REPORT_PREFIX.length)
    .split(FIELD_SEPARATOR);
  const requestId = requestIdField.trim();
  if (!requestId) return null;

  const report = emptyReport(requestId);
  for (const field of fields) {
    const [, label = '', value = ''] = FIELD_PATTERN.exec(field) ?? [];
    const key = FIELD_KEYS[label.trim()];
    if (key) report[key] = Number(value);
  }
  return report;
}

/** Finds the last report in a log text such as the 4 KB tail Invoke returns. */
export function findReport(logText: string): InvocationReport | null {
  for (const line of logText.split(/\r?\n/).reverse()) {
    const report = parseReportLine(line);
    if (report) return report;
  }
  return null;
}
