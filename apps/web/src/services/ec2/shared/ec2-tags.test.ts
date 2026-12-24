import { describe, expect, it } from 'vitest';

import { validateEc2Tags } from './ec2-tags';

const EMOJI = '\u{1F600}';

describe('validateEc2Tags', () => {
  it('should accept a key of 127 characters and refuse a longer one', () => {
    const keys = ['k'.repeat(127), EMOJI.repeat(127), 'k'.repeat(128)];

    expect(validateEc2Tags(keys.map((key) => ({ key, value: '' })))).toEqual([
      null,
      null,
      'Tag keys can have up to 127 characters.',
    ]);
  });

  it('should keep the rules of every tag', () => {
    expect(validateEc2Tags([{ key: '', value: '' }])).toEqual(['Enter a tag key.']);
  });
});
