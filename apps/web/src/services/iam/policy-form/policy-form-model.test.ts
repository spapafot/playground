import { describe, expect, it } from 'vitest';

import {
  buildCreatePolicyInput,
  createDefaultValues,
  validateDocument,
  validatePolicyDetails,
} from './policy-form-model';

describe('policy form model', () => {
  describe('validateDocument', () => {
    it.each([
      ['an empty document', '  ', 'Enter a policy document.'],
      [
        'a document over 6144 characters',
        `"${'a'.repeat(6144)}"`,
        'The policy can have up to 6144 characters, not counting whitespace.',
      ],
    ])('should reject %s', (_case, document, message) => {
      expect(validateDocument(document)).toBe(message);
    });

    it('should report invalid JSON', () => {
      expect(validateDocument('{')).toMatch(/^Invalid JSON/);
    });

    it.each([
      [
        'a statement without actions in JSON',
        { Effect: 'Allow', Action: [], Resource: '*' },
        'json',
        'Statement 1 has no actions. Add an Action or NotAction element.',
      ],
      [
        'a statement without a service in Visual',
        { Effect: 'Allow', Action: [], Resource: [] },
        'visual',
        'Statement 1: choose a service.',
      ],
      [
        'a statement with all actions of a service in Visual',
        { Effect: 'Allow', Action: 'sqs:*', Resource: '*' },
        'visual',
        undefined,
      ],
      [
        'a statement with NotAction',
        { Effect: 'Allow', NotAction: 'iam:*', Resource: '*' },
        'json',
        undefined,
      ],
    ] as const)('should check %s', (_case, statement, mode, message) => {
      // Arrange
      const document = JSON.stringify({ Version: '2012-10-17', Statement: [statement] });

      // Act
      const error = validateDocument(document, mode);

      // Assert
      expect(error).toBe(message);
    });

    it('should not count whitespace towards the limit', () => {
      // Arrange
      const document = `{${' '.repeat(7000)}}`;

      // Act
      const error = validateDocument(document);

      // Assert
      expect(error).toBeUndefined();
    });
  });

  describe('validatePolicyDetails', () => {
    it.each([
      ['an empty name', '', 'Enter a policy name.'],
      ['a name with spaces', 'my policy', "Use alphanumeric and '+=,.@-_' characters."],
      [
        'a name over 128 characters',
        'p'.repeat(129),
        'The policy name can have up to 128 characters.',
      ],
    ])('should reject %s', (_case, policyName, message) => {
      expect(validatePolicyDetails({ ...createDefaultValues(), policyName }).policyName).toBe(
        message,
      );
    });
  });

  describe('buildCreatePolicyInput', () => {
    it('should trim the name and leave out an empty description and no tags', () => {
      // Arrange
      const values = { ...createDefaultValues(), policyName: ' orders ', description: ' ' };

      // Act
      const input = buildCreatePolicyInput(values);

      // Assert
      expect(input).toEqual({ policyName: 'orders', document: values.document });
    });
  });
});
