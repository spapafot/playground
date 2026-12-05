import { describe, expect, it } from 'vitest';

import {
  documentTypeOf,
  emptyDocumentSource,
  encodeBase64,
  parsePolicyDefinition,
  readDocument,
  validateDocumentSource,
  validatePolicyName,
} from './policy-form';

// "Café" as UTF-8 (43 61 66 C3 A9), base64-encoded
const CAFE_UTF8_BASE64 = 'Q2Fmw6k=';

describe('policy form', () => {
  it('should encode bytes larger than one chunk as base64', () => {
    // Arrange
    const bytes = new Uint8Array(70_000).map((_value, index) => index % 256);

    // Act
    const encoded = encodeBase64(bytes);

    // Assert
    expect(Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0))).toEqual(bytes);
  });

  it('should send typed text as a UTF-8 .txt document', async () => {
    // Act
    const document = await readDocument({
      ...emptyDocumentSource(),
      inputType: 'text',
      text: 'Café',
    });

    // Assert
    expect(document).toEqual({
      name: 'source-content.txt',
      contentType: 'txt',
      contentBase64: CAFE_UTF8_BASE64,
      description: undefined,
    });
  });

  it.each([
    ['rules.pdf', '', 'pdf'],
    ['RULES.TXT', '', 'txt'],
    ['rules', 'application/pdf', 'pdf'],
    ['rules.docx', '', null],
  ])('should read the type of %s', (name, type, expected) => {
    expect(documentTypeOf(new File(['x'], name, { type }))).toBe(expected);
  });

  it('should refuse a file that is not a PDF or a text document', () => {
    expect(
      validateDocumentSource({ ...emptyDocumentSource(), file: new File(['x'], 'rules.docx') })
        .file,
    ).toBe('Choose a .pdf or .txt file.');
  });

  it('should refuse a name with characters Bedrock does not allow', () => {
    expect(validatePolicyName('HR rules')).toBeUndefined();
    expect(validatePolicyName('HR/rules')).toBe(
      'Valid characters are a-z, A-Z, 0-9, _ (underscore), - (hyphen) and space.',
    );
  });

  describe('parsePolicyDefinition', () => {
    it('should take the definition of an exported policy version', () => {
      expect(parsePolicyDefinition(JSON.stringify({ policyDefinition: { rules: [] } }))).toEqual({
        rules: [],
      });
    });

    it('should take a file that is the definition itself', () => {
      expect(parsePolicyDefinition('{"types":[],"variables":[]}')).toEqual({
        types: [],
        variables: [],
      });
    });

    it.each([
      ['not json', 'The file is not valid JSON.'],
      ['{"name":"x"}', 'The file holds no policy definition with types, variables or rules.'],
      ['{"rules":"x"}', 'The file holds no policy definition with types, variables or rules.'],
    ])('should refuse %s', (text, message) => {
      expect(() => parsePolicyDefinition(text)).toThrow(message);
    });
  });
});
