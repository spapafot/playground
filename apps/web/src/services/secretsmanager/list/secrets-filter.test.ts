import { describe, expect, it } from 'vitest';

import { createSecretSummary } from '../secretsmanager-test-data';
import { matchesSecret } from './secrets-filter';

const secret = createSecretSummary('prod/orders', {
  description: 'Orders database',
  tags: { Team: 'Payments' },
  owningService: 'rds',
  primaryRegion: 'eu-west-1',
});

describe('matchesSecret', () => {
  it.each([
    ['name', 'PROD/ORD'],
    ['description', 'orders data'],
    ['tag key', 'team'],
    ['tag value', 'payments'],
    ['owning service', 'RDS'],
    ['primary Region', 'eu-west'],
  ])('should match on the %s case-insensitively', (_field, filteringText) => {
    // Act
    const matches = matchesSecret(secret, filteringText);

    // Assert
    expect(matches).toBe(true);
  });

  it('should not match when no field holds the text', () => {
    // Act
    const matches = matchesSecret(secret, 'billing');

    // Assert
    expect(matches).toBe(false);
  });
});
