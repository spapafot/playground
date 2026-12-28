import { describe, expect, it } from 'vitest';

import { MAX_PHRASES, toVocabularyValues, validateVocabularyForm } from './vocabulary-form';

function valuesWith(phraseCount: number) {
  const phrases = Array.from({ length: phraseCount }, (_, index) => ({
    text: `phrase ${index}`,
    displayAsText: null,
  }));
  return toVocabularyValues(
    'medical-en',
    { description: null, language: 'EN', phrases },
    's3://lc-results/',
  );
}

describe('validateVocabularyForm', () => {
  it('should refuse more phrases than a request can hold', () => {
    expect(validateVocabularyForm(valuesWith(MAX_PHRASES)).phraseCount).toBeNull();
    expect(validateVocabularyForm(valuesWith(MAX_PHRASES + 1)).phraseCount).toBe(
      'You can add up to 100 phrases.',
    );
  });

  it('should keep a longer stored list editable, but not let it grow', () => {
    const storedCount = MAX_PHRASES + 50;
    expect(validateVocabularyForm(valuesWith(storedCount), storedCount).phraseCount).toBeNull();
    expect(validateVocabularyForm(valuesWith(storedCount + 1), storedCount).phraseCount).toBe(
      'You can add up to 100 phrases.',
    );
  });

  it('should refuse a list without phrases and a blank or long phrase', () => {
    const values = {
      ...valuesWith(0),
      phrases: [
        { text: ' ', displayAsText: '' },
        { text: 'a'.repeat(257), displayAsText: 'b'.repeat(257) },
      ],
    };

    expect(validateVocabularyForm(valuesWith(0)).phraseCount).toBe('Add at least one phrase.');
    expect(validateVocabularyForm(values).phrases).toEqual([
      { text: 'Enter a word or a phrase.', displayAsText: null },
      { text: 'Max of 256 characters.', displayAsText: 'Max of 256 characters.' },
    ]);
  });
});
