import { describe, expect, it } from 'vitest';

import { createExportDraft, validateExportDraft, type ExportDraft } from './export-form';

const NOW = new Date('2026-12-19T10:00:00Z');

function draftWith(changes: Partial<ExportDraft>): ExportDraft {
  return { ...createExportDraft('orders'), s3Uri: 's3://exports-bucket/orders/', ...changes };
}

function incrementalDraft(fromTime: string, toTime: string): ExportDraft {
  return draftWith({
    type: 'INCREMENTAL_EXPORT',
    fromTime: { date: '2026-12-19', time: fromTime },
    toTime: { date: '2026-12-19', time: toTime },
  });
}

describe('validateExportDraft', () => {
  it('should refuse a full export time in the future', () => {
    // Arrange
    const draft = draftWith({
      timeMode: 'specific',
      exportTime: { date: '2026-12-19', time: '10:05:00' },
    });

    // Act
    const errors = validateExportDraft(draft, true, NOW);

    // Assert
    expect(errors.exportTime).toBe("The export time can't be in the future.");
  });

  it('should accept a full export time in the past', () => {
    // Arrange
    const draft = draftWith({
      timeMode: 'specific',
      exportTime: { date: '2026-12-19', time: '09:30:00' },
    });

    // Act
    const errors = validateExportDraft(draft, true, NOW);

    // Assert
    expect(errors.exportTime).toBeUndefined();
  });

  it.each([
    ['ends in the future', '09:30:00', '10:30:00', "The export period can't end in the future."],
    [
      'ends before it starts',
      '09:30:00',
      '09:00:00',
      'The export period must end after it starts.',
    ],
    ['ends when it starts', '09:30:00', '09:30:00', 'The export period must end after it starts.'],
    [
      'is shorter than 15 minutes',
      '09:30:00',
      '09:40:00',
      'The export period must be at least 15 minutes.',
    ],
  ])('should refuse an incremental period that %s', (_case, fromTime, toTime, message) => {
    // Arrange
    const draft = incrementalDraft(fromTime, toTime);

    // Act
    const errors = validateExportDraft(draft, true, NOW);

    // Assert
    expect(errors.toTime).toBe(message);
  });

  it('should accept an incremental period of 15 minutes that ended in the past', () => {
    // Arrange
    const draft = incrementalDraft('09:00:00', '09:15:00');

    // Act
    const errors = validateExportDraft(draft, true, NOW);

    // Assert
    expect(errors.fromTime).toBeUndefined();
    expect(errors.toTime).toBeUndefined();
  });
});
