import { describe, expect, it } from 'vitest';

import { createUserPoolDetail } from '../../cognito-test-data';
import {
  EMPTY_CREATE_USER_FORM,
  signInFieldsOf,
  toCreateUserInput,
  validateCreateUserForm,
} from './create-user-form';

const EMAIL_OR_PHONE_POOL = createUserPoolDetail({
  usernameAttributes: ['email', 'phone_number'],
  schemaAttributes: [],
});
const policy = EMAIL_OR_PHONE_POOL.passwordPolicy;

describe('create user form', () => {
  it('should need either an email address or a phone number in an email-or-phone pool', () => {
    const fields = signInFieldsOf(EMAIL_OR_PHONE_POOL, 'NONE');

    const errors = validateCreateUserForm(EMPTY_CREATE_USER_FORM, fields, policy);

    expect(fields).toMatchObject({
      hasUserName: false,
      emailRequired: false,
      phoneRequired: false,
    });
    expect(errors.email).toBe('Enter an email address or a phone number.');
  });

  it('should use the phone number as the user name when there is no email address', () => {
    const fields = signInFieldsOf(EMAIL_OR_PHONE_POOL, 'NONE');
    const form = {
      ...EMPTY_CREATE_USER_FORM,
      phoneNumber: ' +15555550100 ',
      phoneNumberVerified: true,
    };

    expect(validateCreateUserForm(form, fields, policy)).toEqual({
      userName: undefined,
      email: undefined,
      phoneNumber: undefined,
      password: undefined,
    });
    expect(toCreateUserInput(form, fields)).toEqual({
      userName: '+15555550100',
      phoneNumber: '+15555550100',
      phoneNumberVerified: true,
      invitation: 'NONE',
    });
  });

  it('should refuse a phone number without the country code', () => {
    const fields = signInFieldsOf(EMAIL_OR_PHONE_POOL, 'NONE');
    const form = { ...EMPTY_CREATE_USER_FORM, phoneNumber: '5555550100' };

    expect(validateCreateUserForm(form, fields, policy).phoneNumber).toMatch(/plus sign/);
  });

  it('should require an email attribute the schema marks as required', () => {
    const pool = createUserPoolDetail({ usernameAttributes: [] });

    expect(signInFieldsOf(pool, 'NONE')).toMatchObject({ hasUserName: true, emailRequired: true });
  });
});
