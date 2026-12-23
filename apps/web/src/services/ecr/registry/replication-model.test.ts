import { describe, expect, it } from 'vitest';

import { formatDestination, validateDestinations } from './replication-model';

const OWN_ID = '000000000000';
const OTHER_ID = '111122223333';

describe('replication model', () => {
  it('should refuse the source registry and a repeated destination', () => {
    // Act
    const errors = validateDestinations(
      [
        { region: 'us-east-1', registryId: OWN_ID },
        { region: 'eu-west-1', registryId: OWN_ID },
        { region: 'eu-west-1', registryId: ` ${OWN_ID}` },
      ],
      OWN_ID,
    );

    // Assert
    expect(errors.map(({ region }) => region)).toEqual([
      'This is the source registry. Choose another Region or another account.',
      null,
      'This destination is already in the rule.',
    ]);
  });

  it('should ask for a Region and a full account ID', () => {
    expect(
      validateDestinations(
        [
          { region: '', registryId: OWN_ID },
          { region: 'eu-west-1', registryId: '12' },
        ],
        OWN_ID,
      ),
    ).toEqual([
      { region: 'Choose a Region.', registryId: null },
      { region: null, registryId: 'Enter a 12-digit account ID.' },
    ]);
  });

  it('should accept the same Region in another account', () => {
    expect(validateDestinations([{ region: 'us-east-1', registryId: OTHER_ID }], OWN_ID)).toEqual([
      { region: null, registryId: null },
    ]);
  });

  it('should name the account only when it is another one', () => {
    expect(formatDestination({ region: 'eu-west-1', registryId: OWN_ID }, OWN_ID)).toBe(
      'Europe (Ireland) eu-west-1',
    );
    expect(formatDestination({ region: 'eu-west-1', registryId: OTHER_ID }, OWN_ID)).toBe(
      `Europe (Ireland) eu-west-1, account ${OTHER_ID}`,
    );
  });
});
