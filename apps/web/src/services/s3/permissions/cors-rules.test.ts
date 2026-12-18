import { describe, expect, it } from 'vitest';

import { getCorsRulesError } from './cors-rules';

describe('getCorsRulesError', () => {
  it('should accept rules with methods, origins and the optional members', () => {
    // Arrange
    const rules = [
      {
        ID: 'web',
        AllowedMethods: ['GET', 'HEAD'],
        AllowedOrigins: ['https://www.example.com'],
        AllowedHeaders: ['*'],
        ExposeHeaders: ['ETag'],
        MaxAgeSeconds: 3000,
      },
    ];

    // Act
    const error = getCorsRulesError(rules);

    // Assert
    expect(error).toBeNull();
  });

  it('should name the rule that misses AllowedOrigins in plain words', () => {
    // Arrange
    const rules = [{ AllowedMethods: ['GET'], AllowedOrigins: ['*'] }, { AllowedMethods: ['GET'] }];

    // Act
    const error = getCorsRulesError(rules);

    // Assert
    expect(error).toBe(
      'Rule 2 needs "AllowedOrigins", a list such as ["https://www.example.com"].',
    );
  });

  it('should refuse unknown members, methods S3 lacks and a fractional max age', () => {
    // Arrange
    const base = { AllowedMethods: ['GET'], AllowedOrigins: ['*'] };

    // Act
    const errors = [
      getCorsRulesError([{ ...base, AllowedOrigin: ['*'] }]),
      getCorsRulesError([{ ...base, AllowedMethods: ['PATCH'] }]),
      getCorsRulesError([{ ...base, MaxAgeSeconds: 1.5 }]),
      getCorsRulesError(['GET']),
    ];

    // Assert
    expect(errors).toEqual([
      'Rule 1 has "AllowedOrigin", which CORS rules don\'t have.',
      'Rule 1 has the method "PATCH". Use GET, PUT, POST, DELETE or HEAD.',
      'Rule 1 needs "MaxAgeSeconds" as a whole number.',
      'Rule 1 must be a JSON object.',
    ]);
  });
});
