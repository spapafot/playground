import { describe, expect, it } from 'vitest';

import { dataTypesFor, dataTypesForEdit, tierErrorOf, valueErrorOf } from './data-types';

describe('dataTypesFor', () => {
  it('should offer an image to a String only', () => {
    expect(dataTypesFor('String')).toContain('aws:ec2:image');
    expect(dataTypesFor('SecureString')).not.toContain('aws:ec2:image');
  });

  it('should offer a list only the data types of single items', () => {
    expect(dataTypesFor('StringList')).toEqual([
      'text',
      'aws:account:id',
      'email',
      'ipv4-address',
      'ipv6-address',
    ]);
  });
});

describe('dataTypesForEdit', () => {
  it('should keep an image an image', () => {
    expect(dataTypesForEdit('String', 'aws:ec2:image')).toEqual(['aws:ec2:image']);
    expect(dataTypesForEdit('String', 'text')).not.toContain('aws:ec2:image');
  });

  it('should show a stored data type that the type does not offer', () => {
    expect(dataTypesForEdit('StringList', 'boolean')).toContain('boolean');
  });
});

describe('tierErrorOf', () => {
  it('should ask for the advanced tier for a URL and for JSON', () => {
    expect(tierErrorOf('url', 'Standard')).toBeDefined();
    expect(tierErrorOf('url', 'Advanced')).toBeUndefined();
    expect(tierErrorOf('integer', 'Standard')).toBeUndefined();
  });
});

describe('valueErrorOf', () => {
  it.each([
    ['url', 'https://example.com/a?b=c'],
    ['json', '{"a": 1}'],
    ['json', '[]'],
    ['jsonc', '{\n  // the port\n  "url": "http://a//b", /* c */ "list": [1, 2,],\n}'],
    ['jsonc', '{"text": "a,}"}'],
    ['integer', 'left to the emulator'],
  ])('should accept a %s value %s', (dataType, value) => {
    expect(valueErrorOf(dataType, value)).toBeUndefined();
  });

  it.each([
    ['url', 'example.com'],
    ['url', 'https://ana:secret@example.com'],
    ['json', '"text"'],
    ['json', '{"a": 1} // comment'],
    ['jsonc', '{"a": }'],
  ])('should refuse the %s value %s', (dataType, value) => {
    expect(valueErrorOf(dataType, value)).toBeDefined();
  });
});
