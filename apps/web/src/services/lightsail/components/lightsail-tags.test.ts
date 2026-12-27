import { describe, expect, it } from 'vitest';

import { fromTagMap } from '../../../utils/tags';
import { toLightsailTagMap, toTagInputs } from './lightsail-tags';

describe('lightsail-tags', () => {
  it('should turn a key-only tag into an empty value and back', () => {
    const tags = toLightsailTagMap([
      { key: 'web', value: null },
      { key: 'env', value: 'prod' },
    ]);

    expect(tags).toEqual({ web: '', env: 'prod' });
    expect(toTagInputs(fromTagMap(tags))).toEqual([{ key: 'web' }, { key: 'env', value: 'prod' }]);
  });

  it('should trim keys before sending them', () => {
    expect(toTagInputs([{ key: ' team ', value: 'a' }])).toEqual([{ key: 'team', value: 'a' }]);
  });
});
