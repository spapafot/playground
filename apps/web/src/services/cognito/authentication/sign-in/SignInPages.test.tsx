import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  authenticationApiUrls,
  createMfaConfig,
  createSmsConfiguration,
  editPagePath,
  poolMocks,
  saveMock,
  sectionPath,
} from '../authentication-test-data';

const SES_EMAIL = {
  sendingAccount: 'DEVELOPER' as const,
  sourceArn: 'arn:aws:ses:us-east-1:000000000000:identity/shop@example.com',
  from: 'shop@example.com',
  replyToEmailAddress: null,
  configurationSet: null,
};
const NO_MFA = { enforcement: 'OFF', authenticatorApps: false, email: false };
const SIGN_IN_PATH = sectionPath('authentication/sign-in');

function container(name: string): HTMLElement {
  const heading = screen.getByRole('heading', { level: 2, name });
  const element = heading.closest<HTMLElement>('[data-testid="settings-container"]');
  if (!element) throw new Error(`No container for ${name}`);
  return element;
}

function savedBodies(fetchMock: Parameters<typeof getRequestBodies>[0], part: string): unknown[] {
  return getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting(part));
}

describe('SignInPage', () => {
  it('should show the default sign-in settings of a new pool', async () => {
    mockApi(poolMocks());

    renderApp(SIGN_IN_PATH);

    expect(await screen.findByRole('heading', { level: 1, name: /Sign-in/ })).toBeVisible();
    expect(document.title).toBe('Sign-in | lc-cog-test-pool | Cognito | us-east-1');
    expect(within(container('Cognito user pool sign-in')).getByText('Email')).toBeVisible();
    const choices = within(container('Options for choice-based sign-in'));
    expect(choices.getByText('Inactive')).toBeVisible();
    expect(choices.getByText('Password')).toBeVisible();
    expect(
      await within(container('Multi-factor authentication')).findByText('No MFA'),
    ).toBeVisible();
    expect(within(container('Device tracking')).getByText("Don't remember")).toBeVisible();
    const recovery = within(container('User account recovery'));
    expect(recovery.getByText('Enabled')).toBeVisible();
    expect(recovery.getByText('Email if available, otherwise SMS')).toBeVisible();
    expect(within(container('ACR configuration')).getByText('urn:cognito:loa:4')).toBeVisible();
    expect(await within(container('Session tracking')).findByText('Disabled')).toBeVisible();
  });

  it('should show configured sign-in settings', async () => {
    mockApi(
      poolMocks(
        {
          usernameAttributes: [],
          aliasAttributes: ['email', 'phone_number'],
          allowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP', 'WEB_AUTHN'],
          mfaConfiguration: 'OPTIONAL',
          deviceConfiguration: {
            challengeRequiredOnNewDevice: false,
            deviceOnlyRememberedOnUserPrompt: true,
          },
          accountRecovery: [{ name: 'admin_only', priority: 1 }],
          acrConfiguration: { '2': 'urn:example:loa:2' },
        },
        { mfaConfiguration: 'OPTIONAL', authenticatorAppsEnabled: true, emailEnabled: true },
      ),
    );

    renderApp(SIGN_IN_PATH);

    expect(await screen.findByText('User name, Email, Phone number')).toBeVisible();
    const choices = within(container('Options for choice-based sign-in'));
    expect(choices.getByText('Active')).toBeVisible();
    expect(choices.getByText('Email message one-time password')).toBeVisible();
    expect(choices.getByText('Passkey')).toBeVisible();
    const mfa = within(container('Multi-factor authentication'));
    expect(await mfa.findByText('Optional MFA')).toBeVisible();
    expect(mfa.getByText('Authenticator apps')).toBeVisible();
    expect(mfa.getByText('Email message')).toBeVisible();
    expect(screen.getByText('User opt-in')).toBeVisible();
    expect(within(container('User account recovery')).getByText('Disabled')).toBeVisible();
    expect(screen.getByText('urn:example:loa:2')).toBeVisible();
    expect(screen.getByText('urn:cognito:loa:1')).toBeVisible();
  });
});

describe('EditChoiceBasedSignInPage', () => {
  it('should add email one-time passwords and keep password sign-in', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('sign-in-factors') });
    renderApp(SIGN_IN_PATH);
    await user.click(
      await screen.findByRole('button', { name: 'Edit options for choice-based sign-in' }),
    );
    const password = await screen.findByRole('checkbox', { name: /^Password/ });
    expect(password).toBeChecked();
    expect(password).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /SMS message one-time password/ })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /Passkey/ })).toBeDisabled();

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Email message one-time password/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Choice-based sign-in for user pool lc-cog-test-pool updated.'),
    ).toBeVisible();
    expect(savedBodies(fetchMock, 'sign-in-factors')).toEqual([
      { allowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP'], loaded: ['PASSWORD'] },
    ]);
  });

  it('should offer SMS and passkeys once the pool has an SMS configuration and a domain', async () => {
    mockApi(poolMocks({ smsConfiguration: createSmsConfiguration(), domain: 'lc-cog-auth' }));

    renderApp(editPagePath('choiceBasedSignIn'));

    expect(
      await screen.findByRole('checkbox', { name: /SMS message one-time password/ }),
    ).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: /Passkey/ })).toBeEnabled();
  });

  it('should explain that a Lite pool cannot use choice-based sign-in', async () => {
    mockApi(poolMocks({ tier: 'LITE' }));

    renderApp(editPagePath('choiceBasedSignIn'));

    expect(
      await screen.findByText('Choice-based sign-in is not available on the Lite plan'),
    ).toBeVisible();
    expect(
      screen.getByRole('checkbox', { name: /Email message one-time password/ }),
    ).toBeDisabled();
  });
});

describe('EditMfaPage', () => {
  it('should save optional MFA with authenticator apps and email', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks({ emailConfiguration: SES_EMAIL }),
      ...saveMock('mfa'),
    });
    renderApp(editPagePath('mfa'));
    await user.click(await screen.findByRole('radio', { name: /Optional MFA/ }));
    expect(screen.getByRole('checkbox', { name: /SMS message/ })).not.toBeChecked();

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Authenticator apps/ }));
    await user.click(screen.getByRole('checkbox', { name: /Email message/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(
        'Multi-factor authentication for user pool lc-cog-test-pool updated.',
      ),
    ).toBeVisible();
    expect(savedBodies(fetchMock, 'mfa')).toEqual([
      { enforcement: 'OPTIONAL', authenticatorApps: true, email: true, loaded: NO_MFA },
    ]);
  });

  it('should ask for an MFA method before requiring MFA', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('mfa') });
    renderApp(editPagePath('mfa'));
    await user.click(await screen.findByRole('radio', { name: /Require MFA/ }));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText('Choose at least one MFA method.')).toBeVisible();
    expect(savedBodies(fetchMock, 'mfa')).toHaveLength(0);
  });

  it('should count SMS as a method while the pool has an SMS configuration', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks({ smsConfiguration: createSmsConfiguration() }, { smsEnabled: true }),
      ...saveMock('mfa'),
    });
    renderApp(editPagePath('mfa'));
    await user.click(await screen.findByRole('radio', { name: /Require MFA/ }));
    expect(screen.getByRole('checkbox', { name: /SMS message/ })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { level: 1, name: /Sign-in/ });
    expect(savedBodies(fetchMock, 'mfa')).toEqual([{ enforcement: 'ON', loaded: NO_MFA }]);
  });

  it('should say that the methods go off with MFA and send only the enforcement', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks({}, { mfaConfiguration: 'ON', authenticatorAppsEnabled: true }),
      ...saveMock('mfa'),
    });
    renderApp(editPagePath('mfa'));
    await user.click(await screen.findByRole('checkbox', { name: /Authenticator apps/ }));
    expect(screen.queryByText(/Turning off MFA also turns off its methods/)).toBeNull();
    await user.click(screen.getByRole('radio', { name: /No MFA/ }));
    expect(screen.getByText(/Turning off MFA also turns off its methods/)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { level: 1, name: /Sign-in/ });
    expect(savedBodies(fetchMock, 'mfa')).toEqual([
      { enforcement: 'OFF', loaded: { enforcement: 'ON', authenticatorApps: true, email: false } },
    ]);
  });

  it('should save the enforcement with its methods after they were changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const before = createMfaConfig({
      mfaConfiguration: 'OPTIONAL',
      authenticatorAppsEnabled: true,
    });
    const after = { ...before, authenticatorAppsEnabled: false, emailEnabled: true };
    const fetchMock = mockApi({
      ...poolMocks(),
      ...changedElsewhere({
        read: authenticationApiUrls.mfaConfig(),
        save: `PUT ${authenticationApiUrls.setting('mfa')}`,
        before: { mfaConfig: before },
        after: { mfaConfig: after },
      }),
    });
    renderApp(editPagePath('mfa'));
    await user.click(await screen.findByRole('radio', { name: /Require MFA/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/Multi-factor authentication changed since/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: /Sign-in/ });
    expect(savedBodies(fetchMock, 'mfa')).toEqual([
      {
        enforcement: 'ON',
        loaded: { enforcement: 'OPTIONAL', authenticatorApps: true, email: false },
      },
      {
        enforcement: 'ON',
        authenticatorApps: true,
        email: false,
        loaded: { enforcement: 'OPTIONAL', authenticatorApps: false, email: true },
      },
    ]);
  });

  it('should not offer email MFA while the pool sends its email with Cognito', async () => {
    const user = userEvent.setup();
    mockApi(poolMocks());
    renderApp(editPagePath('mfa'));

    await user.click(await screen.findByRole('radio', { name: /Optional MFA/ }));

    expect(screen.getByRole('checkbox', { name: /Email message/ })).toBeDisabled();
    const requirement = screen.getByText(/Requires Amazon SES as the email provider/);
    expect(within(requirement).getByRole('link', { name: 'Authentication methods' })).toBeVisible();
  });

  it('should drop a stored email method that Cognito cannot send when MFA goes on', async () => {
    // Arrange: an update elsewhere turned MFA off and put the sender back to Cognito
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks({}, { authenticatorAppsEnabled: true, emailEnabled: true }),
      ...saveMock('mfa'),
    });
    renderApp(editPagePath('mfa'));

    // Act
    await user.click(await screen.findByRole('radio', { name: /Optional MFA/ }));
    expect(screen.getByRole('checkbox', { name: /Email message/ })).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: /Sign-in/ });
    expect(savedBodies(fetchMock, 'mfa')).toEqual([
      {
        enforcement: 'OPTIONAL',
        email: false,
        loaded: { enforcement: 'OFF', authenticatorApps: true, email: true },
      },
    ]);
  });

  it('should let the user turn off email MFA of a pool that sends with Cognito', async () => {
    const user = userEvent.setup();
    mockApi(
      poolMocks(
        { smsConfiguration: createSmsConfiguration() },
        { mfaConfiguration: 'OPTIONAL', smsEnabled: true, emailEnabled: true },
      ),
    );
    renderApp(editPagePath('mfa'));

    const email = await screen.findByRole('checkbox', { name: /Email message/ });
    expect(email).toBeChecked();
    await user.click(email);

    expect(email).not.toBeChecked();
  });

  it('should not offer email MFA on the Lite plan', async () => {
    const user = userEvent.setup();
    mockApi(poolMocks({ tier: 'LITE' }));
    renderApp(editPagePath('mfa'));

    await user.click(await screen.findByRole('radio', { name: /Optional MFA/ }));

    expect(screen.getByRole('checkbox', { name: /Email message/ })).toBeDisabled();
  });
});

describe('EditDeviceTrackingPage', () => {
  it('should remember devices on the user opt-in', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('device-tracking') });
    renderApp(editPagePath('deviceTracking'));

    await user.click(await screen.findByRole('radio', { name: /User opt-in/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText('Device tracking for user pool lc-cog-test-pool updated.'),
    ).toBeVisible();
    expect(savedBodies(fetchMock, 'device-tracking')).toEqual([{ mode: 'opt-in' }]);
  });
});

describe('EditSessionTrackingPage', () => {
  const trackingRoute = authenticationApiUrls.setting('session-tracking');
  const tracking = (isEnabled: boolean, maxSessionsPerUser = 20) => ({
    [trackingRoute]: { body: { sessionTracking: { isEnabled, maxSessionsPerUser } } },
  });

  it('should turn tracking on with a limit after checking it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('session-tracking') });
    renderApp(editPagePath('sessionTracking'));
    await user.click(await screen.findByRole('checkbox', { name: /Track the sessions of users/ }));
    const limit = screen.getByRole('spinbutton', {
      name: 'Maximum active token sessions per user',
    });
    await user.clear(limit);
    await user.type(limit, '101');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Enter a whole number from 1 to 100.')).toBeVisible();
    expect(savedBodies(fetchMock, 'session-tracking')).toEqual([]);

    // Act
    await user.clear(limit);
    await user.type(limit, '5');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Session tracking for user pool lc-cog-test-pool updated.'),
    ).toBeVisible();
    expect(savedBodies(fetchMock, 'session-tracking')).toEqual([
      { isEnabled: true, maxSessionsPerUser: 5 },
    ]);
  });

  it('should send only that tracking is off when it is turned off', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks(),
      ...tracking(true, 5),
      ...saveMock('session-tracking'),
    });
    renderApp(editPagePath('sessionTracking'));

    await user.click(await screen.findByRole('checkbox', { name: /Track the sessions of users/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByText('Session tracking for user pool lc-cog-test-pool updated.');
    expect(savedBodies(fetchMock, 'session-tracking')).toEqual([{ isEnabled: false }]);
  });

  it.each([
    { state: 'off', isEnabled: false },
    { state: 'on', isEnabled: true },
  ])('should lock the setting on the Lite plan while tracking is $state', async ({ isEnabled }) => {
    mockApi({
      ...poolMocks({ tier: 'LITE' }),
      [trackingRoute]: {
        body: { sessionTracking: { isEnabled, maxSessionsPerUser: 20 } },
      },
    });

    renderApp(editPagePath('sessionTracking'));

    expect(
      await screen.findByRole('checkbox', { name: /Track the sessions of users/ }),
    ).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Feature plan' })).toBeVisible();
    for (const limit of screen.queryAllByRole('spinbutton')) expect(limit).toBeDisabled();
  });
});

describe('EditAccountRecoveryPage', () => {
  it('should send recovery messages by SMS only', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('account-recovery') });
    renderApp(editPagePath('accountRecovery'));

    await user.click(await screen.findByRole('radio', { name: 'SMS only' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByText('User account recovery for user pool lc-cog-test-pool updated.');
    expect(savedBodies(fetchMock, 'account-recovery')).toEqual([
      { enabled: true, deliveryMethod: 'sms-only' },
    ]);
  });

  it('should leave recovery to administrators when self-service recovery is off', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('account-recovery') });
    renderApp(editPagePath('accountRecovery'));

    await user.click(
      await screen.findByRole('checkbox', { name: /Enable self-service account recovery/ }),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { level: 1, name: /Sign-in/ });
    expect(savedBodies(fetchMock, 'account-recovery')).toEqual([{ enabled: false }]);
  });
});

describe('EditAcrPage', () => {
  it('should save a custom value for one level', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('acr-configuration') });
    renderApp(editPagePath('acr'));

    await user.type(await screen.findByRole('textbox', { name: 'Level 2' }), 'urn:example:loa:2');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByText('ACR configuration for user pool lc-cog-test-pool updated.');
    expect(savedBodies(fetchMock, 'acr-configuration')).toEqual([
      { levels: { '2': 'urn:example:loa:2' } },
    ]);
  });

  it('should put a level back to its default value', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks({ acrConfiguration: { '1': 'urn:example:one', '3': 'urn:example:three' } }),
      ...saveMock('acr-configuration'),
    });
    renderApp(editPagePath('acr'));

    await user.clear(await screen.findByRole('textbox', { name: 'Level 3' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByText('ACR configuration for user pool lc-cog-test-pool updated.');
    expect(savedBodies(fetchMock, 'acr-configuration')).toEqual([{ levels: { '3': null } }]);
  });

  it('should refuse a value with a space', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('acr-configuration') });
    renderApp(editPagePath('acr'));
    await user.type(await screen.findByRole('textbox', { name: 'Level 1' }), 'not a uri');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      screen.getByText('Use printable characters without spaces, quotation marks or backslashes.'),
    ).toBeVisible();
    expect(savedBodies(fetchMock, 'acr-configuration')).toHaveLength(0);
  });
});
