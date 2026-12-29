import { describe, expect, it } from 'vitest';

import {
  describePolicy,
  EMPTY_POLICIES,
  type PoliciesDraft,
  toAwsPolicies,
  toPoliciesDraft,
  validatePolicies,
} from './parameter-policies';

const NOW = new Date('2026-12-29T10:00:00.000Z');

function stored(Type: string, Attributes: Record<string, string>) {
  return { type: Type, text: JSON.stringify({ Type, Version: '1.0', Attributes }), status: null };
}

describe('toPoliciesDraft', () => {
  it('should fill the fields and write the same policies again', () => {
    // Arrange
    const policies = [
      stored('Expiration', { Timestamp: '2027-03-01T10:30:00.000Z' }),
      stored('ExpirationNotification', { Before: '15', Unit: 'Days' }),
      stored('NoChangeNotification', { After: '20', Unit: 'Hours' }),
    ];

    // Act
    const draft = toPoliciesDraft(policies);

    // Assert
    expect(draft).toMatchObject({
      expiration: 'absolute',
      expiresAt: { date: '2027-03-01', time: '10:30:00' },
      notifications: [
        { type: 'ExpirationNotification', amount: '15', unit: 'Days' },
        { type: 'NoChangeNotification', amount: '20', unit: 'Hours' },
      ],
    });
    expect(toAwsPolicies(draft as PoliciesDraft)).toEqual([
      { Type: 'Expiration', Version: '1.0', Attributes: { Timestamp: '2027-03-01T10:30:00Z' } },
      {
        Type: 'ExpirationNotification',
        Version: '1.0',
        Attributes: { Before: '15', Unit: 'Days' },
      },
      { Type: 'NoChangeNotification', Version: '1.0', Attributes: { After: '20', Unit: 'Hours' } },
    ]);
  });

  it('should show an offset time in UTC', () => {
    const draft = toPoliciesDraft([
      stored('Expiration', { Timestamp: '2027-03-01T10:30:00+02:00' }),
    ]);

    expect(draft?.expiresAt).toEqual({ date: '2027-03-01', time: '08:30:00' });
  });

  it('should give up on a policy that has no fields', () => {
    expect(toPoliciesDraft([stored('Other', { After: '1', Unit: 'Days' })])).toBeNull();
    expect(toPoliciesDraft([stored('Expiration', { Timestamp: 'soon' })])).toBeNull();
    expect(toPoliciesDraft([{ type: 'Other', text: '{', status: null }])).toBeNull();
  });
});

describe('toAwsPolicies', () => {
  it('should count a relative time from now', () => {
    const policies = toAwsPolicies(
      { ...EMPTY_POLICIES, expiration: 'relative', expiresIn: { amount: '2', unit: 'Days' } },
      NOW,
    );

    expect(policies).toEqual([
      {
        Type: 'Expiration',
        Version: '1.0',
        Attributes: { Timestamp: '2026-12-31T10:00:00.000Z' },
      },
    ]);
  });

  it('should leave the empty first row out', () => {
    expect(toAwsPolicies(EMPTY_POLICIES)).toEqual([]);
  });
});

describe('validatePolicies', () => {
  it('should accept the form as it opens', () => {
    expect(validatePolicies(EMPTY_POLICIES)).toBeUndefined();
  });

  it('should ask for a time in the future', () => {
    const past = {
      ...EMPTY_POLICIES,
      expiration: 'absolute' as const,
      expiresAt: { date: '2020-01-01', time: '00:00:00' },
    };

    expect(validatePolicies(past)?.expiration).toContain('in the future');
    expect(
      validatePolicies({ ...past, expiresAt: { date: '2020-01-01', time: '' } })?.expiration,
    ).toBe('Enter a date and a time.');
  });

  it('should ask for an expiration for its notification, and for whole numbers', () => {
    const errors = validatePolicies({
      ...EMPTY_POLICIES,
      notifications: [
        { type: 'ExpirationNotification', amount: '1.5', unit: 'Days' },
        { type: null, amount: '2', unit: 'Days' },
        { type: 'NoChangeNotification', amount: '2', unit: 'Days' },
      ],
    });

    expect(errors?.notifications).toEqual([
      {
        type: 'This notification needs a parameter expiration.',
        amount: 'Enter a whole number from 1 to 999999.',
      },
      { type: 'Select a notification type.' },
      null,
    ]);
  });
});

describe('describePolicy', () => {
  it('should say what each policy does', () => {
    expect(describePolicy(stored('Expiration', { Timestamp: '2027-03-01T10:30:00Z' }))).toBe(
      'Deletes the parameter on Mon, 01 Mar 2027 10:30:00 GMT',
    );
    expect(describePolicy(stored('ExpirationNotification', { Before: '1', Unit: 'Days' }))).toBe(
      'Sends an event 1 day before the expiration',
    );
    expect(describePolicy(stored('NoChangeNotification', { After: '2', Unit: 'Hours' }))).toBe(
      'Sends an event when the parameter has not changed for 2 hours',
    );
  });
});
