import { describe, expect, it } from 'vitest';

import type { SchemaAttribute } from '../../cognito-types';
import { diffUserAttributes, editableAttributes } from './user-attribute-changes';

function schemaAttribute(overrides: Partial<SchemaAttribute> & { name: string }): SchemaAttribute {
  return {
    dataType: 'String',
    required: false,
    mutable: true,
    developerOnly: false,
    minimum: null,
    maximum: null,
    ...overrides,
  };
}

describe('editableAttributes', () => {
  it('should leave out sub, immutable and developer-only attributes', () => {
    const schema = [
      schemaAttribute({ name: 'sub', mutable: false }),
      schemaAttribute({ name: 'email' }),
      schemaAttribute({ name: 'custom:team', mutable: false }),
      schemaAttribute({ name: 'dev:custom:secret', developerOnly: true }),
    ];

    expect(editableAttributes(schema).map((attribute) => attribute.name)).toEqual(['email']);
  });
});

describe('diffUserAttributes', () => {
  it('should send new and changed values and the names that were removed', () => {
    const original = [
      { name: 'email', value: 'ana@example.com' },
      { name: 'given_name', value: 'Ana' },
      { name: 'family_name', value: 'Lima' },
    ];
    const edited = [
      { name: 'email', value: 'ana@example.com' },
      { name: 'given_name', value: 'Anna' },
      { name: 'nickname', value: 'an' },
    ];

    expect(diffUserAttributes(original, edited)).toEqual({
      attributes: [
        { name: 'given_name', value: 'Anna' },
        { name: 'nickname', value: 'an' },
      ],
      removedAttributeNames: ['family_name'],
    });
  });

  it('should find no changes when nothing was edited', () => {
    const attributes = [{ name: 'email', value: 'ana@example.com' }];

    expect(diffUserAttributes(attributes, [...attributes])).toEqual({
      attributes: [],
      removedAttributeNames: [],
    });
  });
});
