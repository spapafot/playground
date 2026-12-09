import { GenerateAccessLogsCommand } from '@aws-sdk/client-amplify';
import type { AmplifyContext } from '../amplify-context.js';
import { getTextFromEmulator } from '../deployments/emulator-requests.js';

const QUOTE = '"';
const SEPARATOR = ',';

/** One row of the Access logs table. */
export interface AccessLogEntryDto {
  /** YYYY-MM-DD. */
  date: string;
  /** HH:mm:ss, UTC. */
  time: string;
  hostHeader: string;
  /** The HTTP status code as text. */
  status: string;
  /** URL-encoded, as CloudFront logs it. */
  userAgent: string;
}

export interface AccessLogsDto {
  entries: AccessLogEntryDto[];
  /** The CSV as generated, for "Download". */
  csv: string;
}

export interface AccessLogsInput {
  domainName: string;
  startTime: Date;
  endTime: Date;
}

/** Splits one CSV line, with RFC 4180 quoting ("" is a quote inside a quoted field). */
function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < line.length; index++) {
    const character = line[index];
    if (quoted) {
      if (character === QUOTE && line[index + 1] === QUOTE) {
        field += QUOTE;
        index++;
      } else if (character === QUOTE) {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === QUOTE) {
      quoted = true;
    } else if (character === SEPARATOR) {
      fields.push(field);
      field = '';
    } else {
      field += character;
    }
  }
  return [...fields, field];
}

/**
 * The CloudFront standard log columns the table shows, found by their header names
 * (date, time, x-host-header or cs(Host), sc-status, cs(User-Agent)).
 */
export function parseAccessLogCsv(csv: string): AccessLogEntryDto[] {
  const [header, ...rows] = csv.split(/\r?\n/).filter((line) => line.trim() !== '');
  if (!header) return [];
  const columns = splitCsvLine(header).map((name) => name.trim().toLowerCase());
  const columnIndex = (...names: string[]) =>
    names.map((name) => columns.indexOf(name)).find((index) => index >= 0) ?? -1;
  const indexes = {
    date: columnIndex('date'),
    time: columnIndex('time'),
    hostHeader: columnIndex('x-host-header', 'cs(host)'),
    status: columnIndex('sc-status'),
    userAgent: columnIndex('cs(user-agent)'),
  };
  return rows.map((row) => {
    const fields = splitCsvLine(row);
    const value = (index: number) => (index >= 0 ? (fields[index] ?? '') : '');
    return {
      date: value(indexes.date),
      time: value(indexes.time),
      hostHeader: value(indexes.hostHeader),
      status: value(indexes.status),
      userAgent: value(indexes.userAgent),
    };
  });
}

/**
 * GenerateAccessLogs answers a pre-signed URL to the CSV; the API reads it (from the emulator
 * host only) so the URL never reaches the browser. The emulator does not implement the
 * operation yet (501).
 */
export async function generateAccessLogs(
  context: AmplifyContext,
  appId: string,
  input: AccessLogsInput,
): Promise<AccessLogsDto> {
  const { logUrl } = await context
    .amplify()
    .send(new GenerateAccessLogsCommand({ appId, ...input }));
  if (!logUrl) return { entries: [], csv: '' };
  const csv = await getTextFromEmulator(
    context.emulatorHttp(),
    context.emulatorEndpoint,
    logUrl,
    'access log',
  );
  return { entries: parseAccessLogCsv(csv), csv };
}
