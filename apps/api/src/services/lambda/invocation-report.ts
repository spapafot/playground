const REPORT_PREFIX = 'REPORT RequestId: ';
const FIELD_SEPARATOR = '\t';
const FIELD_PATTERN = /^\s*([A-Za-z ]+):\s*([\d.]+)\s*(ms|MB)?\s*$/;

/** The figures Lambda writes on the REPORT line that ends every invocation's log. */
export interface InvocationReport {
  requestId: string;
  durationMs: number | null;
  billedDurationMs: number | null;
  memorySizeMb: number | null;
  /** Lambda writes it on AWS; the emulator leaves it out. */
  maxMemoryUsedMb: number | null;
  /** Only on cold starts, and not written by the emulator. */
  initDurationMs: number | null;
}

const FIELD_KEYS: Record<string, keyof Omit<InvocationReport, 'requestId'>> = {
  Duration: 'durationMs',
  'Billed Duration': 'billedDurationMs',
  'Memory Size': 'memorySizeMb',
  'Max Memory Used': 'maxMemoryUsedMb',
  'Init Duration': 'initDurationMs',
};

/** Reads one REPORT line, for example from the log tail of an invocation or a log event. */
export function parseReportLine(line: string): InvocationReport | null {
  const start = line.indexOf(REPORT_PREFIX);
  if (start === -1) return null;

  const [requestIdField = '', ...fields] = line
    .slice(start + REPORT_PREFIX.length)
    .split(FIELD_SEPARATOR);
  const requestId = requestIdField.trim();
  if (!requestId) return null;

  const report: InvocationReport = {
    requestId,
    durationMs: null,
    billedDurationMs: null,
    memorySizeMb: null,
    maxMemoryUsedMb: null,
    initDurationMs: null,
  };
  for (const field of fields) {
    const [, label = '', value = ''] = FIELD_PATTERN.exec(field) ?? [];
    const key = FIELD_KEYS[label.trim()];
    if (key) report[key] = Number(value);
  }
  return report;
}

/** Finds the last REPORT line in a log text such as the 4 KB tail Invoke returns. */
export function findReport(logText: string): InvocationReport | null {
  for (const line of logText.split(/\r?\n/).reverse()) {
    const report = parseReportLine(line);
    if (report) return report;
  }
  return null;
}
