import { describe, expect, it } from 'vitest';

import {
  changeApplicationType,
  createInitialSetupForm,
  type SetupFormState,
  toSetupInput,
  validateReturnUrl,
  validateSetupForm,
} from './setup-form';

const SUFFIX = 'abc123';

function createForm(overrides: Partial<SetupFormState> = {}): SetupFormState {
  return { ...createInitialSetupForm(SUFFIX), signInIdentifiers: ['email'], ...overrides };
}

describe('validateReturnUrl', () => {
  it.each([
    '',
    'https://',
    'https://example.com/callback',
    'http://localhost:3000/cb',
    'http://127.0.0.1',
    'http://[::1]:8080',
    'myapp://example',
  ])('should accept %j', (url) => {
    expect(validateReturnUrl(url)).toBeNull();
  });

  it.each([
    ['http://example.com', 'Amazon Cognito requires HTTPS over HTTP'],
    ['https://example.com/#top', 'Must not contain a fragment.'],
    ['example.com', 'Enter a URL such as'],
    [`https://example.com/${'a'.repeat(1024)}`, 'between 1 and 1024 characters'],
  ])('should refuse %j', (url, message) => {
    expect(validateReturnUrl(url)).toContain(message);
  });
});

describe('changeApplicationType', () => {
  it('should rename a default name after the new type', () => {
    const form = changeApplicationType(createInitialSetupForm(SUFFIX), 'spa', SUFFIX);

    expect(form.applicationName).toBe('My SPA app - abc123');
  });

  it('should keep a name the user typed', () => {
    const form = changeApplicationType(createForm({ applicationName: 'orders' }), 'mobile', SUFFIX);

    expect(form.applicationName).toBe('orders');
  });
});

describe('validateSetupForm', () => {
  it('should skip the sign-in rules and the return URL for machine-to-machine apps', () => {
    const errors = validateSetupForm(
      createForm({
        applicationType: 'machine-to-machine',
        signInIdentifiers: [],
        returnUrl: 'http://example.com',
      }),
    );

    expect(errors).toEqual({});
  });

  it('should still check the name of a machine-to-machine app', () => {
    const errors = validateSetupForm(
      createForm({ applicationType: 'machine-to-machine', applicationName: 'm2m (prod)' }),
    );

    expect(errors.applicationName).toContain('Names may only contain');
  });
});

describe('toSetupInput', () => {
  it('should leave the return URL out when the field still holds only the scheme', () => {
    expect(toSetupInput(createForm()).returnUrl).toBeUndefined();
  });

  it('should drop the sign-in options of a machine-to-machine app', () => {
    const input = toSetupInput(
      createForm({
        applicationType: 'machine-to-machine',
        requiredAttributes: ['name'],
        returnUrl: 'https://example.com',
      }),
    );

    expect(input).toEqual({
      applicationType: 'machine-to-machine',
      applicationName: 'My web app - abc123',
      signInIdentifiers: [],
      selfRegistration: false,
      requiredAttributes: [],
    });
  });
});
