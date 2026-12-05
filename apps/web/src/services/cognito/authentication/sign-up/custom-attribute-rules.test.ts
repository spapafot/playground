import { describe, expect, it } from 'vitest';

import {
  type CustomAttributeDraft,
  emptyCustomAttributeDraft,
  hasCustomAttributeErrors,
  toCustomAttributeInput,
  validateCustomAttributes,
} from './custom-attribute-rules';

function draft(overrides: Partial<CustomAttributeDraft>): CustomAttributeDraft {
  return { ...emptyCustomAttributeDraft(), name: 'tenant', ...overrides };
}

describe('validateCustomAttributes', () => {
  it('should accept a valid String and Number attribute', () => {
    const errors = validateCustomAttributes(
      [draft({ maximum: '64' }), draft({ name: 'level', dataType: 'Number', minimum: '-5' })],
      [],
    );

    expect(hasCustomAttributeErrors(errors)).toBe(false);
  });

  it.each([
    ['an empty name', draft({ name: ' ' }), 'name', 'Enter a name.'],
    ['a name above 20 characters', draft({ name: 'a'.repeat(21) }), 'name', 'Up to 20 characters.'],
    ['a name with a space', draft({ name: 'a b' }), 'name', 'The name cannot contain spaces.'],
    [
      'a String length above 2048',
      draft({ maximum: '2049' }),
      'maximum',
      'Enter a length from 0 to 2048.',
    ],
    [
      'a decimal limit',
      draft({ dataType: 'Number', minimum: '0.5' }),
      'minimum',
      'Enter a whole number.',
    ],
    [
      'a min above the max',
      draft({ minimum: '10', maximum: '5' }),
      'maximum',
      'The max cannot be below the min.',
    ],
  ] as const)('should refuse %s', (_label, attribute, field, message) => {
    const [errors] = validateCustomAttributes([attribute], []);

    expect(errors?.[field]).toBe(message);
  });

  it('should refuse a name that the pool or another row already has', () => {
    const errors = validateCustomAttributes(
      [draft({}), draft({ name: 'plan' }), draft({ name: 'plan' })],
      ['tenant'],
    );

    expect(errors.map((error) => error.name)).toEqual([
      'Each custom attribute needs its own name.',
      'Each custom attribute needs its own name.',
      'Each custom attribute needs its own name.',
    ]);
  });

  it('should ignore limits on types without limits', () => {
    const [errors] = validateCustomAttributes([draft({ dataType: 'Boolean', maximum: 'x' })], []);

    expect(errors).toEqual({ name: undefined });
  });
});

describe('toCustomAttributeInput', () => {
  it('should send empty limits as null and drop the limits of a DateTime', () => {
    expect(toCustomAttributeInput(draft({ minimum: ' ', maximum: '64 ' }))).toEqual({
      name: 'tenant',
      dataType: 'String',
      mutable: true,
      minimum: null,
      maximum: '64',
    });
    expect(
      toCustomAttributeInput(draft({ dataType: 'DateTime', maximum: '64' })).maximum,
    ).toBeNull();
  });
});
