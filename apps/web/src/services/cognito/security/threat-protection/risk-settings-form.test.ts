import { describe, expect, it } from 'vitest';

import { createRiskSettings } from '../security-test-data';
import type { RiskNotification } from '../security-types';
import { hasErrors, toFormValue, toRiskSettings, validateRiskSettings } from './risk-settings-form';

const POOL_ARN = 'arn:aws:cognito-idp:us-east-1:000000000000:userpool/us-east-1_abc';
const DOMAIN_IDENTITY = 'arn:aws:ses:us-east-1:000000000000:identity/example.com';
const NOTIFICATION: RiskNotification = {
  sourceArn: DOMAIN_IDENTITY,
  from: 'Security <security@example.com>',
  replyTo: null,
  blockEmail: { subject: 'Blocked', htmlBody: '<b>Blocked</b>', textBody: null },
  mfaEmail: null,
  noActionEmail: null,
};
const NOTIFYING = createRiskSettings({
  lowRisk: { action: 'NO_ACTION', notify: false },
  mediumRisk: { action: 'MFA_REQUIRED', notify: false },
  highRisk: { action: 'BLOCK', notify: true },
  notification: NOTIFICATION,
});

describe('toRiskSettings', () => {
  it.each([
    ['the defaults', createRiskSettings()],
    ['settings with a notification', NOTIFYING],
    [
      'a notification without a FROM address',
      { ...NOTIFYING, notification: { ...NOTIFICATION, from: null } },
    ],
    ['a response that notifies without a stored sender', { ...NOTIFYING, notification: null }],
    [
      'a notification that no response uses',
      { ...NOTIFYING, highRisk: { action: 'BLOCK' as const, notify: false } },
    ],
  ])('should give back %s when the user changes nothing', (_title, settings) => {
    expect(toRiskSettings(toFormValue(settings), settings, POOL_ARN)).toEqual(settings);
  });

  it('should keep the identity of the domain when only the sender name changes', () => {
    const value = toFormValue(NOTIFYING);
    value.notification.senderName = 'Example';

    const { notification } = toRiskSettings(value, NOTIFYING, POOL_ARN);

    expect(notification).toMatchObject({
      sourceArn: DOMAIN_IDENTITY,
      from: 'Example <security@example.com>',
    });
  });

  it('should name the identity of a new FROM address', () => {
    const value = toFormValue(NOTIFYING);
    value.notification = { ...value.notification, fromAddress: 'new@example.com', senderName: '' };

    const { notification } = toRiskSettings(value, NOTIFYING, POOL_ARN);

    expect(notification).toMatchObject({
      sourceArn: 'arn:aws:ses:us-east-1:000000000000:identity/new@example.com',
      from: 'new@example.com',
    });
  });

  it('should drop the notification with the last custom response', () => {
    const value = { ...toFormValue(NOTIFYING), lowRisk: null, mediumRisk: null, highRisk: null };

    expect(toRiskSettings(value, NOTIFYING, POOL_ARN)).toEqual(createRiskSettings());
  });
});

describe('validateRiskSettings', () => {
  const DEFAULTS = createRiskSettings();

  it('should ask for a response that does not get weaker as the risk rises', () => {
    const settings = { ...NOTIFYING, lowRisk: { action: 'BLOCK' as const, notify: false } };

    const errors = validateRiskSettings(toFormValue(settings), NOTIFYING);

    expect(hasErrors(errors)).toBe(true);
    expect(errors.levels).toEqual({
      mediumRisk: 'Choose a response that is at least as restrictive as the one for low risk.',
    });
  });

  it('should ask for a sender once a response notifies the user', () => {
    const errors = validateRiskSettings(
      toFormValue({ ...NOTIFYING, notification: null }),
      DEFAULTS,
    );

    expect(errors.fromAddress).toBe('Enter an email address.');
  });

  it('should check the subject and the length of a custom message', () => {
    const value = toFormValue(NOTIFYING);
    value.notification.mfaEmail = { subject: ' ', htmlBody: null, textBody: null };
    value.notification.blockEmail = { subject: 'Blocked', htmlBody: 'short', textBody: null };

    const { templates } = validateRiskSettings(value, NOTIFYING);

    expect(templates.mfaEmail).toMatchObject({
      subject: 'Enter 1 to 140 characters.',
      htmlBody: 'Enter an HTML or a plaintext message.',
    });
    expect(templates.blockEmail?.htmlBody).toBe('Enter 6 to 20,000 characters.');
  });

  it('should pass stored settings that it would not take as new ones', () => {
    // Another tool can save each of these: a weaker response for a higher risk, a notification
    // without a sender or from a whole domain, and a range that is none
    const block = { action: 'BLOCK', notify: true } as const;
    const stored = createRiskSettings({
      lowRisk: block,
      highRisk: { action: 'NO_ACTION', notify: false },
      mediumRisk: block,
      blockedIpRanges: ['everywhere'],
    });
    const fromDomain = { ...stored, notification: { ...NOTIFICATION, from: null } };

    for (const settings of [stored, fromDomain]) {
      const value = toFormValue(settings);
      value.allowedIpRanges = ['192.0.2.0/24'];

      expect(hasErrors(validateRiskSettings(value, settings))).toBe(false);
      expect(toRiskSettings(value, settings, POOL_ARN)).toEqual({
        ...settings,
        allowedIpRanges: ['192.0.2.0/24'],
      });
    }
  });
});
