import { describe, expect, it } from 'vitest';

import { removedTagKeys, toTagDrafts, toTagInputs } from './lightsail-tags';

describe('lightsail-tags', () => {
  it('should turn a key-only tag into a row with an empty value and back', () => {
    const drafts = toTagDrafts([
      { key: 'web', value: null },
      { key: 'env', value: 'prod' },
    ]);

    expect(drafts).toEqual([
      { key: 'web', value: '' },
      { key: 'env', value: 'prod' },
    ]);
    expect(toTagInputs(drafts)).toEqual([{ key: 'web' }, { key: 'env', value: 'prod' }]);
  });

  it('should trim keys before sending them', () => {
    expect(toTagInputs([{ key: ' team ', value: 'a' }])).toEqual([{ key: 'team', value: 'a' }]);
  });

  it('should remove only the keys the rows no longer hold', () => {
    const previous = [
      { key: 'web', value: null },
      { key: 'env', value: 'prod' },
    ];

    expect(removedTagKeys(previous, [{ key: 'env', value: 'test' }])).toEqual(['web']);
  });
});
