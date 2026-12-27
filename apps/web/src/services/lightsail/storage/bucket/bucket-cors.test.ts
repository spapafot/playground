import { describe, expect, it } from 'vitest';

import { formatCorsRules, parseCorsRules } from './bucket-cors';

const rule = { allowedMethods: ['GET'], allowedOrigins: ['*'] };
const documentOf = (...rules: unknown[]) => JSON.stringify({ rules });

describe('parseCorsRules', () => {
  it('should read what formatCorsRules writes', () => {
    // Arrange
    const rules = [
      { ...rule, id: 'pages', allowedHeaders: ['*'], exposeHeaders: ['ETag'], maxAgeSeconds: 300 },
      rule,
    ];

    // Act and assert
    expect(parseCorsRules(formatCorsRules(rules))).toEqual({ rules, errorText: null });
  });

  it('should take an empty editor as no rules', () => {
    expect(formatCorsRules([])).toBe('');
    expect(parseCorsRules(' \n')).toEqual({ rules: [], errorText: null });
  });

  it.each([
    ['a list without "rules"', JSON.stringify([rule]), /^Enter an object with a list of rules/],
    ['21 rules', documentOf(...Array.from({ length: 21 }, () => rule)), /at most 20 rules/],
    ['a rule that is no object', documentOf('GET'), 'Rule 1 must be a JSON object.'],
    ["S3's field names", documentOf(rule, { AllowedMethods: ['GET'] }), /^Rule 2 has the field "A/],
    ['a long id', documentOf({ ...rule, id: 'a'.repeat(256) }), /an "id" of 256 characters/],
    ['no methods', documentOf({ ...rule, allowedMethods: [] }), /^Rule 1 needs "allowedMethods"/],
    ['another method', documentOf({ ...rule, allowedMethods: ['get'] }), /has the method "get"/],
    ['no origins', documentOf({ allowedMethods: ['GET'] }), /^Rule 1 needs "allowedOrigins"/],
    ['one header as text', documentOf({ ...rule, exposeHeaders: 'ETag' }), /"exposeHeaders" as a/],
    ['a text as max age', documentOf({ ...rule, maxAgeSeconds: '5' }), /as a whole number/],
  ])('should explain what is wrong with %s', (_case, text, message) => {
    expect(parseCorsRules(text).errorText).toMatch(message);
  });

  it('should report text that is not JSON', () => {
    expect(parseCorsRules('{"rules": [').errorText).not.toBeNull();
  });
});
