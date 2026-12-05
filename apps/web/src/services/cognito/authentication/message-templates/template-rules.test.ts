import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TEMPLATES,
  validateEmailCodeMessage,
  validateEmailLinkMessage,
  validateInvitationEmailMessage,
  validateInvitationSmsMessage,
  validateSmsCodeMessage,
  validateSubject,
} from './template-rules';

describe('template rules', () => {
  it("should accept every one of Cognito's default messages", () => {
    expect(validateSubject(DEFAULT_TEMPLATES.verificationEmailSubject)).toBeUndefined();
    expect(validateEmailCodeMessage(DEFAULT_TEMPLATES.verificationEmailMessage)).toBeUndefined();
    expect(validateEmailLinkMessage(DEFAULT_TEMPLATES.verificationLinkMessage)).toBeUndefined();
    expect(validateSmsCodeMessage(DEFAULT_TEMPLATES.verificationSmsMessage)).toBeUndefined();
    expect(
      validateInvitationEmailMessage(DEFAULT_TEMPLATES.invitationEmailMessage),
    ).toBeUndefined();
    expect(validateInvitationSmsMessage(DEFAULT_TEMPLATES.invitationSmsMessage)).toBeUndefined();
    expect(validateSmsCodeMessage(DEFAULT_TEMPLATES.mfaSmsMessage)).toBeUndefined();
  });

  it('should ask for a subject of at most 140 characters', () => {
    expect(validateSubject('  ')).toBe('Enter a subject.');
    expect(validateSubject('x'.repeat(141))).toBe('Up to 140 characters.');
  });

  it('should ask for the code placeholder and 6 to 140 characters in an SMS', () => {
    expect(validateSmsCodeMessage('Your code is here')).toBe('The message must contain {####}.');
    expect(validateSmsCodeMessage('{###}')).toBe('Enter 6 to 140 characters.');
    expect(validateSmsCodeMessage(`{####}${'x'.repeat(135)}`)).toBe('Enter 6 to 140 characters.');
  });

  it('should accept any link text but not the code placeholder as a link', () => {
    expect(validateEmailLinkMessage('Select {##Confirm my address##}')).toBeUndefined();
    expect(validateEmailLinkMessage('Your code is {####}')).toBe(
      'The message must contain a link placeholder such as {##Verify Email##}.',
    );
  });

  it('should ask for both invitation placeholders', () => {
    expect(validateInvitationEmailMessage('Hello there, welcome')).toBe(
      'The message must contain {username} and {####}.',
    );
    expect(validateInvitationSmsMessage('Hello {username}')).toBe(
      'The message must contain {####}.',
    );
  });
});
