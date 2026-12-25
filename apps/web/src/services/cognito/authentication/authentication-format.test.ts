import { describe, expect, it } from 'vitest';

import { createUserPoolDetail } from '../cognito-test-data';
import {
  attributesToVerifyOption,
  deviceTrackingMode,
  formatSignInOptions,
  parseFromAddress,
  recoveryDeliveryMethod,
} from './authentication-format';
import { createMfaConfig } from './authentication-test-data';
import { relyingPartyDomain, toEmailView } from './methods/methods-format';

describe('formatSignInOptions', () => {
  it('should list the attributes that replace the user name', () => {
    const pool = createUserPoolDetail({ usernameAttributes: ['email', 'phone_number'] });

    expect(formatSignInOptions(pool)).toBe('Email, Phone number');
  });

  it('should list the user name first, then its aliases', () => {
    const pool = createUserPoolDetail({
      usernameAttributes: [],
      aliasAttributes: ['preferred_username', 'email'],
    });

    expect(formatSignInOptions(pool)).toBe('User name, Preferred user name, Email');
  });

  it('should show the user name alone without identifiers', () => {
    const pool = createUserPoolDetail({ usernameAttributes: [], aliasAttributes: [] });

    expect(formatSignInOptions(pool)).toBe('User name');
  });
});

describe('recoveryDeliveryMethod', () => {
  it.each([
    [['verified_email'], 'email-only'],
    [['verified_phone_number'], 'sms-only'],
    [['verified_email', 'verified_phone_number'], 'email-then-sms'],
    [['verified_phone_number', 'verified_email'], 'sms-then-email'],
    [['admin_only'], null],
  ])('should read %j as %s', (names, method) => {
    const pool = createUserPoolDetail({
      accountRecovery: names.map((name, index) => ({ name, priority: index + 1 })),
    });

    expect(recoveryDeliveryMethod(pool)).toBe(method);
  });
});

describe('deviceTrackingMode', () => {
  it('should map the device configuration to the three choices', () => {
    const remember = (onPrompt: boolean) =>
      createUserPoolDetail({
        deviceConfiguration: {
          challengeRequiredOnNewDevice: false,
          deviceOnlyRememberedOnUserPrompt: onPrompt,
        },
      });

    expect(deviceTrackingMode(createUserPoolDetail())).toBe('off');
    expect(deviceTrackingMode(remember(false))).toBe('always');
    expect(deviceTrackingMode(remember(true))).toBe('opt-in');
  });
});

describe('attributesToVerifyOption', () => {
  it('should map the auto-verified attributes to the console choice', () => {
    expect(attributesToVerifyOption(['email'])).toBe('email');
    expect(attributesToVerifyOption(['phone_number'])).toBe('phone_number');
    expect(attributesToVerifyOption(['phone_number', 'email'])).toBe('phone_number-or-email');
    expect(attributesToVerifyOption([])).toBeNull();
  });
});

describe('parseFromAddress', () => {
  it('should split a sender name from its address', () => {
    expect(parseFromAddress('Example App <noreply@example.com>', null)).toEqual({
      address: 'noreply@example.com',
      senderName: 'Example App',
    });
  });

  it('should fall back to the SES identity of the source ARN', () => {
    const arn = 'arn:aws:ses:us-east-1:000000000000:identity/noreply@example.com';

    expect(parseFromAddress(null, arn)).toEqual({
      address: 'noreply@example.com',
      senderName: null,
    });
  });
});

describe('toEmailView', () => {
  it("should show Cognito's own sender for Cognito email", () => {
    expect(toEmailView(createUserPoolDetail())).toMatchObject({
      provider: 'Send email with Cognito',
      sesRegion: 'US East (N. Virginia)',
      fromAddress: 'no-reply@verificationemail.com',
    });
  });
});

describe('relyingPartyDomain', () => {
  it('should use the prefix domain when passkeys have no relying party ID', () => {
    const pool = createUserPoolDetail({ domain: 'lc-cog-auth' });

    expect(relyingPartyDomain(pool, createMfaConfig())).toEqual({
      kind: 'prefix',
      host: 'lc-cog-auth.auth.us-east-1.amazoncognito.com',
    });
  });

  it('should report a relying party ID of another domain as third-party', () => {
    const mfaConfig = createMfaConfig({
      webAuthn: { relyingPartyId: 'example.com', userVerification: 'preferred' },
    });

    expect(relyingPartyDomain(createUserPoolDetail(), mfaConfig)).toEqual({
      kind: 'third-party',
      relyingPartyId: 'example.com',
    });
  });

  it.each([
    ['its relying party ID', { domain: 'lc-cog-auth' }, 'auth.example.com'],
    ['the only domain of the pool', { domain: null }, null],
  ])('should tell the custom domain as %s', (_case, domains, relyingPartyId) => {
    const pool = createUserPoolDetail({ ...domains, customDomain: 'auth.example.com' });
    const mfaConfig = createMfaConfig({
      webAuthn: { relyingPartyId, userVerification: 'preferred' },
    });

    expect(relyingPartyDomain(pool, mfaConfig)).toEqual({
      kind: 'custom',
      host: 'auth.example.com',
    });
  });

  it('should report no relying party without a domain or an ID', () => {
    expect(relyingPartyDomain(createUserPoolDetail(), createMfaConfig())).toBeNull();
  });
});
