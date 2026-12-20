import { describe, expect, it } from 'vitest';

import {
  draftFromProcessor,
  draftsFromProcessors,
  emptyProcessorDraft,
  processorErrors,
  toProcessor,
} from './transformer-processors';

describe('transformer processors', () => {
  it('should leave out empty optional settings and unticked boxes', () => {
    // Arrange
    const draft = emptyProcessorDraft('parseKeyValue');
    draft.values.fieldDelimiter = ' ';
    draft.values.keyValueDelimiter = ':';

    // Act
    const processor = toProcessor(draft);

    // Assert
    expect(processor).toEqual({ parseKeyValue: { fieldDelimiter: ' ', keyValueDelimiter: ':' } });
  });

  it('should turn comma-separated text into lists and entries into objects', () => {
    // Arrange
    const deleteKeys = emptyProcessorDraft('deleteKeys');
    deleteKeys.values.withKeys = 'password, token ,';
    const addKeys = emptyProcessorDraft('addKeys');
    addKeys.entries = [{ key: 'env', value: 'prod', overwriteIfExists: true }];

    // Act
    const processors = [toProcessor(deleteKeys), toProcessor(addKeys)];

    // Assert
    expect(processors).toEqual([
      { deleteKeys: { withKeys: ['password', 'token'] } },
      { addKeys: { entries: [{ key: 'env', value: 'prod', overwriteIfExists: true }] } },
    ]);
  });

  it('should read saved processors back into the form', () => {
    // Arrange
    const processors = [
      { grok: { match: '%{WORD:verb}' } },
      { dateTimeConverter: { source: 'when', target: 'ts', matchPatterns: ['yyyy', 'MM'] } },
      { renameKeys: { entries: [{ key: 'user', renameTo: 'name' }] } },
    ];

    // Act
    const drafts = draftsFromProcessors(processors);

    // Assert
    expect(drafts?.map(toProcessor)).toEqual(processors);
  });

  it('should refuse processors or settings the form does not cover', () => {
    expect(draftFromProcessor({ parseVPC: {} })).toBeNull();
    expect(draftFromProcessor({ parseJSON: { unknownSetting: 'x' } })).toBeNull();
    expect(draftFromProcessor({ addKeys: { entries: 'not a list' } })).toBeNull();
  });

  it('should name the missing setting and a first processor that is not a parser', () => {
    // Arrange
    const grok = emptyProcessorDraft('grok');
    const trim = emptyProcessorDraft('trimString');

    // Act
    const errors = processorErrors([trim, grok]);

    // Assert
    expect(errors).toEqual({
      0: 'Enter at least one value for Keys.',
      1: 'Enter Match.',
    });
    expect(processorErrors([emptyProcessorDraft('addKeys')])).toEqual({
      0: 'Enter Key.',
    });
    const filledTrim = { ...trim, values: { withKeys: 'level' } };
    expect(processorErrors([filledTrim])[0]).toBe(
      'The first processor must be a parser, such as Parse JSON or Grok.',
    );
  });
});
