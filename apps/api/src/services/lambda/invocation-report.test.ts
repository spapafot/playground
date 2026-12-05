import { describe, expect, it } from 'vitest';
import { findReport, parseReportLine } from './invocation-report.js';

const REQUEST_ID = '7b189ecd-68c1-4923-96e7-9fbbf946453e';

describe('parseReportLine', () => {
  it('should read the fields the emulator writes', () => {
    // Arrange
    const line = `REPORT RequestId: ${REQUEST_ID}\tDuration: 4.47 ms\tBilled Duration: 5 ms\tMemory Size: 128 MB`;

    // Act
    const report = parseReportLine(line);

    // Assert
    expect(report).toEqual({
      requestId: REQUEST_ID,
      durationMs: 4.47,
      billedDurationMs: 5,
      memorySizeMb: 128,
      maxMemoryUsedMb: null,
      initDurationMs: null,
    });
  });

  it('should also read Max Memory Used and Init Duration as AWS writes them', () => {
    // Arrange
    const line = `REPORT RequestId: ${REQUEST_ID}\tDuration: 3.09 ms\tBilled Duration: 1509 ms\tMemory Size: 1024 MB\tMax Memory Used: 99 MB\tInit Duration: 1505.88 ms\t`;

    // Act
    const report = parseReportLine(line);

    // Assert
    expect(report?.maxMemoryUsedMb).toBe(99);
    expect(report?.initDurationMs).toBe(1505.88);
    expect(report?.billedDurationMs).toBe(1509);
  });

  it('should return null for a line that is not a REPORT line', () => {
    expect(parseReportLine(`END RequestId: ${REQUEST_ID}`)).toBeNull();
  });
});

describe('findReport', () => {
  it('should find the REPORT line at the end of a log tail', () => {
    // Arrange
    const tail = [
      `START RequestId: ${REQUEST_ID} Version: $LATEST`,
      'hello',
      `END RequestId: ${REQUEST_ID}`,
      `REPORT RequestId: ${REQUEST_ID}\tDuration: 5.00 ms\tBilled Duration: 5 ms\tMemory Size: 256 MB`,
      '',
    ].join('\n');

    // Act
    const report = findReport(tail);

    // Assert
    expect(report?.requestId).toBe(REQUEST_ID);
    expect(report?.memorySizeMb).toBe(256);
  });

  it('should return null when the tail was cut before the REPORT line', () => {
    expect(findReport('line 270 xxxx\nline 271 xxxx\n')).toBeNull();
  });
});
