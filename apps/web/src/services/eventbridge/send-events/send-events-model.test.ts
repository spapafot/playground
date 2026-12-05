import { describe, expect, it } from 'vitest';

import {
  buildSendResultFlash,
  createEntryDraft,
  formatEntryError,
  hasEntryErrors,
  toEventEntryInput,
  toSentEventRows,
  validateEntry,
} from './send-events-model';

function createValidEntry() {
  return {
    ...createEntryDraft('default'),
    source: 'my.application',
    detailType: 'OrderCreated',
    detail: '{"orderId":1}',
  };
}

describe('validateEntry', () => {
  it('should accept an entry with a bus, source, detail type and object detail', () => {
    // Arrange
    const entry = createValidEntry();

    // Act
    const errors = validateEntry(entry);

    // Assert
    expect(hasEntryErrors(errors)).toBe(false);
  });

  it('should ask for the required fields of a new entry', () => {
    // Arrange
    const entry = { ...createEntryDraft(''), detail: '' };

    // Act
    const errors = validateEntry(entry);

    // Assert
    expect(errors).toEqual({
      eventBusName: 'Choose an event bus.',
      source: 'Enter an event source.',
      detailType: 'Enter a detail type.',
      detail: 'Enter the event detail.',
      resources: {},
    });
  });

  it('should reject sources that start with aws.', () => {
    // Arrange
    const entry = { ...createValidEntry(), source: 'aws.s3' };

    // Act
    const errors = validateEntry(entry);

    // Assert
    expect(errors.source).toBe('The event source can\'t start with "aws.".');
  });

  it('should reject a detail that is valid JSON but not an object', () => {
    // Arrange
    const entry = { ...createValidEntry(), detail: '[1, 2]' };

    // Act
    const errors = validateEntry(entry);

    // Assert
    expect(errors.detail).toBe('The event detail must be a JSON object.');
  });

  it('should flag empty resource rows by index', () => {
    // Arrange
    const entry = { ...createValidEntry(), resources: ['arn:aws:s3:::bucket', '  '] };

    // Act
    const errors = validateEntry(entry);

    // Assert
    expect(errors.resources).toEqual({ 1: 'Enter a resource ARN.' });
  });
});

describe('toEventEntryInput', () => {
  it('should trim the text fields and leave out resources when there are none', () => {
    // Arrange
    const entry = { ...createValidEntry(), source: ' my.application ', detailType: ' Order ' };

    // Act
    const input = toEventEntryInput(entry);

    // Assert
    expect(input).toEqual({
      eventBusName: 'default',
      source: 'my.application',
      detailType: 'Order',
      detail: '{"orderId":1}',
    });
  });

  it('should send the resources when the entry has some', () => {
    // Arrange
    const entry = { ...createValidEntry(), resources: ['arn:aws:s3:::bucket'] };

    // Act
    const input = toEventEntryInput(entry);

    // Assert
    expect(input.resources).toEqual(['arn:aws:s3:::bucket']);
  });
});

describe('send results', () => {
  it('should pair each entry with its result by position', () => {
    // Arrange
    const inputs = [toEventEntryInput(createValidEntry()), toEventEntryInput(createValidEntry())];
    const result = {
      failedEntryCount: 1,
      entries: [
        { eventId: 'event-1', errorCode: null, errorMessage: null },
        { eventId: null, errorCode: 'MalformedDetail', errorMessage: 'Detail is malformed.' },
      ],
    };

    // Act
    const rows = toSentEventRows(inputs, result);

    // Assert
    expect(rows.map((row) => row.entryNumber)).toEqual([1, 2]);
    expect(formatEntryError(rows[0]!.result)).toBe('-');
    expect(formatEntryError(rows[1]!.result)).toBe('MalformedDetail: Detail is malformed.');
  });

  it('should report success for one and for several events', () => {
    // Arrange
    const result = { failedEntryCount: 0, entries: [] };

    // Act
    const singleFlash = buildSendResultFlash(1, result);
    const multipleFlash = buildSendResultFlash(3, result);

    // Assert
    expect(singleFlash).toEqual({ type: 'success', content: '1 event sent.' });
    expect(multipleFlash).toEqual({ type: 'success', content: '3 events sent.' });
  });

  it('should report how many events failed', () => {
    // Arrange
    const result = { failedEntryCount: 2, entries: [] };

    // Act
    const flash = buildSendResultFlash(3, result);

    // Assert
    expect(flash).toEqual({ type: 'error', content: '2 of 3 events failed.' });
  });
});
