import { describe, expect, it } from 'vitest';

import { suggestChangeSetName, validateDescription, validateName } from './names';

describe('validateName', () => {
  it.each([
    ['shop', null],
    ['Shop-2', null],
    ['', 'Enter a stack name.'],
    ['2-shops', 'must begin with a letter'],
    ['my_shop', 'only letters, numbers and hyphens'],
    ['x'.repeat(129), 'up to 128 characters'],
  ])('should check "%s"', (name, message) => {
    const error = validateName(name, 'stack');

    if (message === null) expect(error).toBeNull();
    else expect(error).toContain(message);
  });
});

describe('suggestChangeSetName', () => {
  it('should suggest a valid name that begins with the one of the stack', () => {
    expect(suggestChangeSetName('shop')).toMatch(/^shop-[0-9a-f]{8}$/);
    expect(validateName(suggestChangeSetName('x'.repeat(128)), 'change set')).toBeNull();
  });
});

describe('validateDescription', () => {
  it('should accept up to 1024 characters', () => {
    expect(validateDescription('x'.repeat(1024))).toBeNull();
    expect(validateDescription('x'.repeat(1025))).toContain('up to 1024 characters');
  });
});
