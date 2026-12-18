const CSV_SPECIAL_CHARACTERS = /[",\r\n]/;

/** One CSV cell; quoted when it holds a comma, a quote or a line break (RFC 4180). */
function toCsvCell(value: string): string {
  return CSV_SPECIAL_CHARACTERS.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** A CSV document with a header line, rows in the same column order. */
export function toCsv(headers: readonly string[], rows: ReadonlyArray<readonly string[]>): string {
  return [headers, ...rows].map((row) => row.map(toCsvCell).join(',')).join('\r\n');
}

/**
 * A plain text table: columns padded to their widest value and separated by " | ", the way the
 * console's "ASCII" exports read. Line breaks inside values become spaces.
 */
export function toAsciiTable(
  headers: readonly string[],
  rows: ReadonlyArray<readonly string[]>,
): string {
  const flatRows = [headers, ...rows].map((row) => row.map((value) => value.replace(/\s+/g, ' ')));
  const widths = headers.map((_header, column) =>
    Math.max(...flatRows.map((row) => (row[column] ?? '').length)),
  );
  const lines = flatRows.map((row) =>
    row
      .map((value, column) => value.padEnd(widths[column] ?? 0))
      .join(' | ')
      .trimEnd(),
  );
  const divider = widths.map((width) => '-'.repeat(width)).join('-|-');
  return [lines[0], divider, ...lines.slice(1)].join('\n');
}

/** Saves text as a file through a temporary link; the object URL is released after the click. */
export function downloadTextFile(fileName: string, content: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const UNSAFE_FILE_NAME_CHARACTERS = /[^A-Za-z0-9._-]+/g;

/** A file name from a log group or stream name: "/aws/lambda/fn" becomes "aws-lambda-fn". */
export function toFileName(name: string, extension: string): string {
  const base = name.replace(UNSAFE_FILE_NAME_CHARACTERS, '-').replace(/^-+|-+$/g, '') || 'logs';
  return `${base}.${extension}`;
}
