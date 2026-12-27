import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail } from '../../cognito-test-data';
import {
  authenticationApiUrls,
  createMfaConfig,
  createSmsConfiguration,
  editPagePath,
  poolMocks,
  saveMock,
  sectionPath,
  TEST_SMS_ROLE_ARN,
} from '../authentication-test-data';

const METHODS_PATH = sectionPath('authentication/authentication-methods');
const SES_SENDER = {
  sendingAccount: 'DEVELOPER' as const,
  sourceArn: 'arn:aws:ses:us-east-1:000000000000:identity/noreply@example.com',
  from: 'Example App <noreply@example.com>',
  configurationSet: 'lc-cog-auth-set',
};
const SES_EMAIL = { ...SES_SENDER, replyToEmailAddress: 'help@example.com' };
const COGNITO_SENDER = {
  sendingAccount: 'COGNITO_DEFAULT' as const,
  sourceArn: null,
  from: null,
  configurationSet: null,
};
const DOMAIN_IDENTITY = 'arn:aws:ses:us-east-1:000000000000:identity/example.com';

function container(name: string): HTMLElement {
  const heading = screen.getByRole('heading', { level: 2, name });
  const element = heading.closest<HTMLElement>('[data-testid="settings-container"]');
  if (!element) throw new Error(`No container for ${name}`);
  return element;
}

describe('AuthenticationMethodsPage', () => {
  it('should show the default email, SMS, password policy and passkey settings', async () => {
    mockApi(poolMocks());

    renderApp(METHODS_PATH);

    expect(await screen.findByText('Send email with Cognito')).toBeVisible();
    expect(document.title).toBe('Authentication methods | lc-cog-test-pool | Cognito | us-east-1');
    expect(within(container('Email')).getByText('no-reply@verificationemail.com')).toBeVisible();
    expect(within(container('Email')).getByText('US East (N. Virginia)')).toBeVisible();
    expect(within(container('SMS')).getAllByText('-')).toHaveLength(4);
    const password = within(container('Password policy'));
    expect(password.getByText('8 character(s)')).toBeVisible();
    expect(password.getByText('7 day(s)')).toBeVisible();
    expect(password.getByText('Yes')).toBeVisible();
    expect(password.getByText('Contains at least 1 special character')).toBeVisible();
    expect(await within(container('Passkey')).findByText('Preferred')).toBeVisible();
    for (const label of ['Edit email', 'Edit SMS configuration', 'Edit password policy']) {
      expect(screen.getByRole('button', { name: label })).toBeVisible();
    }
  });

  it('should show SES email, the SMS role and the prefix domain of passkeys', async () => {
    mockApi(
      poolMocks(
        {
          emailConfiguration: SES_EMAIL,
          smsConfiguration: createSmsConfiguration(),
          domain: 'lc-cog-auth',
          passwordPolicy: {
            minimumLength: 12,
            requireUppercase: false,
            requireLowercase: false,
            requireNumbers: true,
            requireSymbols: false,
            temporaryPasswordValidityDays: 3,
            passwordHistorySize: 5,
          },
        },
        { webAuthn: { relyingPartyId: null, userVerification: 'required' } },
      ),
    );

    renderApp(METHODS_PATH);

    expect(await screen.findByText('Send email with Amazon SES')).toBeVisible();
    const email = within(container('Email'));
    expect(email.getByText('noreply@example.com')).toBeVisible();
    expect(email.getByText('Example App')).toBeVisible();
    expect(email.getByText('help@example.com')).toBeVisible();
    expect(within(container('SMS')).getByText(TEST_SMS_ROLE_ARN)).toBeVisible();
    expect(within(container('SMS')).getByText('Amazon SNS')).toBeVisible();
    expect(screen.getByText('Prevent reuse of 5 previous passwords')).toBeVisible();
    const passkey = within(container('Passkey'));
    expect(await passkey.findByText('Required')).toBeVisible();
    expect(passkey.getByText('Cognito prefix domain')).toBeVisible();
    expect(passkey.getByText('lc-cog-auth.auth.us-east-1.amazoncognito.com')).toBeVisible();
  });

  it('should show a missing pool', async () => {
    mockApi({
      [cognitoApiUrls.userPool()]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Gone'),
      },
    });

    renderApp(METHODS_PATH);

    expect(await screen.findByText('User pool not found')).toBeVisible();
  });

  it('should show a failed load with a retry button', async () => {
    mockApi({
      [cognitoApiUrls.userPool()]: { status: 500, body: errorBody('InternalError', 'Boom') },
    });

    renderApp(METHODS_PATH);

    expect(await screen.findByText('Failed to load user pool')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
  });
});

describe('EditEmailPage', () => {
  it('should switch to Amazon SES with a sender name and return with a flash', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('email-configuration') });
    renderApp(METHODS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Edit email' }));
    await screen.findByRole('heading', { level: 1, name: 'Edit email' });
    expect(document.title).toBe('Edit email | lc-cog-test-pool | Cognito | us-east-1');

    // Act
    await user.click(screen.getByRole('radio', { name: /Send email with Amazon SES/ }));
    await user.type(
      screen.getByRole('textbox', { name: 'FROM email address' }),
      'noreply@example.com',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'FROM sender name - optional' }),
      'Example App',
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Email configuration for user pool lc-cog-test-pool updated.'),
    ).toBeVisible();
    expect(
      await screen.findByRole('heading', { level: 1, name: /Authentication methods/ }),
    ).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('email-configuration')),
    ).toEqual([
      {
        sendingAccount: 'DEVELOPER',
        fromEmailAddress: 'noreply@example.com',
        fromSenderName: 'Example App',
        loaded: COGNITO_SENDER,
      },
    ]);
  });

  it('should save a reply-to address of a pool without a stored FROM address', async () => {
    // Arrange: Cognito also takes the ARN of a domain identity alone
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks({
        emailConfiguration: {
          sendingAccount: 'DEVELOPER',
          sourceArn: 'arn:aws:ses:us-east-1:000000000000:identity/example.com',
          from: null,
          replyToEmailAddress: null,
          configurationSet: null,
        },
      }),
      ...saveMock('email-configuration'),
    });
    renderApp(editPagePath('email'));

    // Act
    await user.type(
      await screen.findByRole('textbox', { name: /^REPLY-TO/ }),
      'support@example.com',
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Email configuration for user pool lc-cog-test-pool updated.');
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('email-configuration')),
    ).toEqual([{ replyToEmailAddress: 'support@example.com' }]);
  });

  it('should refuse an invalid FROM address without saving', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('email-configuration') });
    renderApp(editPagePath('email'));
    await user.click(await screen.findByRole('radio', { name: /Send email with Amazon SES/ }));
    await user.type(screen.getByRole('textbox', { name: 'FROM email address' }), 'not-an-address');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText('Enter an email address such as name@example.com.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('email-configuration')),
    ).toHaveLength(0);
  });

  it('should send only the changed Amazon SES setting', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks({ emailConfiguration: SES_EMAIL }),
      ...saveMock('email-configuration'),
    });
    renderApp(editPagePath('email'));
    const senderName = await screen.findByRole('textbox', { name: 'FROM sender name - optional' });
    await user.clear(senderName);

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { level: 1, name: /Authentication methods/ });
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('email-configuration')),
    ).toEqual([{ fromSenderName: null, loaded: SES_SENDER }]);
  });

  it('should switch to Cognito email without the Amazon SES settings', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks({ emailConfiguration: SES_EMAIL }),
      ...saveMock('email-configuration'),
    });
    renderApp(editPagePath('email'));
    await user.click(await screen.findByRole('radio', { name: /Send email with Cognito/ }));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { level: 1, name: /Authentication methods/ });
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('email-configuration')),
    ).toEqual([{ sendingAccount: 'COGNITO_DEFAULT', loaded: SES_SENDER }]);
  });

  it('should ask to turn off email MFA before the switch to Cognito email', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks(
        { emailConfiguration: SES_EMAIL },
        { mfaConfiguration: 'OPTIONAL', emailEnabled: true },
      ),
      ...saveMock('email-configuration'),
    });
    renderApp(editPagePath('email'));
    await user.click(await screen.findByRole('radio', { name: /Send email with Cognito/ }));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText(/Email MFA needs Amazon SES/)).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('email-configuration')),
    ).toHaveLength(0);
  });

  it('should switch to Cognito email once email MFA was turned off in another tab', async () => {
    // Arrange
    const user = userEvent.setup();
    let emailEnabled = true;
    const fetchMock = mockApi({
      ...poolMocks({ emailConfiguration: SES_EMAIL }),
      [authenticationApiUrls.mfaConfig()]: () => ({
        body: { mfaConfig: createMfaConfig({ mfaConfiguration: 'OPTIONAL', emailEnabled }) },
      }),
      ...saveMock('email-configuration'),
    });
    renderApp(editPagePath('email'));
    await user.click(await screen.findByRole('radio', { name: /Send email with Cognito/ }));
    await screen.findByText(/Email MFA needs Amazon SES/);

    // Act
    emailEnabled = false;
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: /Authentication methods/ });
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('email-configuration')),
    ).toEqual([{ sendingAccount: 'COGNITO_DEFAULT', loaded: SES_SENDER }]);
  });

  it('should put the sender back only on the second save after a change elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const saveUrl = authenticationApiUrls.setting('email-configuration');
    const pool = createUserPoolDetail({
      emailConfiguration: { ...SES_EMAIL, sourceArn: DOMAIN_IDENTITY },
    });
    const fetchMock = mockApi({
      ...poolMocks(),
      ...changedElsewhere({
        read: cognitoApiUrls.userPool(),
        save: `PUT ${saveUrl}`,
        before: { userPool: pool },
        after: {
          userPool: {
            ...pool,
            emailConfiguration: { ...COGNITO_SENDER, replyToEmailAddress: null },
          },
        },
      }),
    });
    renderApp(editPagePath('email'));
    const senderName = await screen.findByRole('textbox', { name: 'FROM sender name - optional' });
    await user.clear(senderName);
    await user.type(senderName, 'Shop');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/The email sender changed since/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: /Authentication methods/ });
    expect(getRequestBodies(fetchMock, 'PUT', saveUrl)).toEqual([
      { fromSenderName: 'Shop', loaded: { ...SES_SENDER, sourceArn: DOMAIN_IDENTITY } },
      {
        sendingAccount: 'DEVELOPER',
        sourceArn: DOMAIN_IDENTITY,
        fromEmailAddress: 'noreply@example.com',
        fromSenderName: 'Shop',
        configurationSet: 'lc-cog-auth-set',
        loaded: COGNITO_SENDER,
      },
    ]);
  });
});

describe('EditSmsPage', () => {
  it('should create a new IAM role named after the pool', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('sms-configuration') });
    renderApp(editPagePath('sms'));
    const externalId = await screen.findByRole('textbox', { name: 'External ID' });
    await user.clear(externalId);
    await user.type(externalId, 'lc-ext');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('SMS configuration for user pool lc-cog-test-pool updated.'),
    ).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('sms-configuration')),
    ).toEqual([
      {
        sendingService: 'SNS',
        role: { type: 'new', name: 'lc-cog-test-pool-SMS-Role' },
        externalId: 'lc-ext',
        snsRegion: 'us-east-1',
        loaded: null,
      },
    ]);
  });

  it('should save an existing role picked from the IAM roles', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks(),
      ...saveMock('sms-configuration'),
      [authenticationApiUrls.iamRoles]: {
        body: { roles: [{ roleName: 'lc-cog-auth-sms', arn: TEST_SMS_ROLE_ARN }] },
      },
    });
    renderApp(editPagePath('sms'));
    await user.click(await screen.findByRole('radio', { name: 'Use an existing IAM role' }));
    await user.click(screen.getByRole('button', { name: /Existing IAM role/ }));
    await user.click(await screen.findByRole('option', { name: /lc-cog-auth-sms/ }));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { level: 1, name: /Authentication methods/ });
    const [body] = getRequestBodies(
      fetchMock,
      'PUT',
      authenticationApiUrls.setting('sms-configuration'),
    );
    expect(body).toMatchObject({ role: { type: 'existing', arn: TEST_SMS_ROLE_ARN } });
  });

  it('should show the emulator refusing a role without the Cognito trust', async () => {
    const user = userEvent.setup();
    mockApi({
      ...poolMocks({ smsConfiguration: createSmsConfiguration() }),
      [authenticationApiUrls.iamRoles]: { body: { roles: [] } },
      [`PUT ${authenticationApiUrls.setting('sms-configuration')}`]: {
        status: 400,
        body: errorBody(
          'InvalidSmsRoleTrustRelationshipException',
          'Role does not have a trust relationship allowing Cognito to assume the role',
        ),
      },
    });
    renderApp(editPagePath('sms'));
    const externalId = await screen.findByRole('textbox', { name: 'External ID' });
    await user.clear(externalId);
    await user.type(externalId, 'other');

    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Role does not have a trust relationship allowing Cognito to assume the role',
    );
    expect(externalId).toHaveValue('other');
    expect(screen.getByRole('heading', { level: 1, name: 'Edit SMS configuration' })).toBeVisible();
  });

  it('should keep the Region and the missing external ID of a pool made elsewhere', async () => {
    const user = userEvent.setup();
    const smsConfiguration = createSmsConfiguration({ externalId: null, snsRegion: 'eu-west-1' });
    const fetchMock = mockApi({
      ...poolMocks({ smsConfiguration }),
      ...saveMock('sms-configuration'),
      [authenticationApiUrls.iamRoles]: {
        body: { roles: [{ roleName: 'other', arn: 'arn:aws:iam::000000000000:role/other' }] },
      },
    });
    renderApp(editPagePath('sms'));
    expect(await screen.findByRole('textbox', { name: 'External ID' })).toHaveValue('');
    expect(screen.getByRole('button', { name: /SNS Region/ })).toHaveTextContent('eu-west-1');
    await user.click(screen.getByRole('button', { name: /Existing IAM role/ }));
    await user.click(await screen.findByRole('option', { name: /other/ }));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { level: 1, name: /Authentication methods/ });
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('sms-configuration')),
    ).toEqual([
      {
        role: { type: 'existing', arn: 'arn:aws:iam::000000000000:role/other' },
        loaded: smsConfiguration,
      },
    ]);
  });

  it('should send only what changed for End User Messaging SMS', async () => {
    // Arrange
    const user = userEvent.setup();
    const smsConfiguration = createSmsConfiguration({
      sendingService: 'EUMS_SMS',
      snsRegion: null,
      originationIdentity: 'a stored sender',
      configurationSet: 'lc-set',
    });
    const fetchMock = mockApi({
      ...poolMocks({ smsConfiguration }),
      ...saveMock('sms-configuration'),
      [authenticationApiUrls.iamRoles]: { body: { roles: [] } },
    });
    renderApp(editPagePath('sms'));
    const configurationSet = await screen.findByRole('textbox', {
      name: 'Configuration set - optional',
    });
    expect(screen.getByRole('textbox', { name: /Origination identity/ })).toHaveValue(
      'a stored sender',
    );

    // Act
    await user.clear(configurationSet);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: /Authentication methods/ });
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('sms-configuration')),
    ).toEqual([{ configurationSet: null, loaded: smsConfiguration }]);
  });

  it('should refuse an origination identity that is no phone number or ARN', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('sms-configuration') });
    renderApp(editPagePath('sms'));
    await user.click(await screen.findByRole('radio', { name: /End User Messaging SMS/ }));
    await user.type(screen.getByRole('textbox', { name: /Origination identity/ }), 'my sender');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/Enter a phone number, such as/)).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('sms-configuration')),
    ).toEqual([]);
  });

  it('should save over a sending service that was switched elsewhere on the second save', async () => {
    // Arrange
    const user = userEvent.setup();
    const saveUrl = authenticationApiUrls.setting('sms-configuration');
    const pool = createUserPoolDetail({ smsConfiguration: createSmsConfiguration() });
    const fetchMock = mockApi({
      ...poolMocks(),
      ...changedElsewhere({
        read: cognitoApiUrls.userPool(),
        save: `PUT ${saveUrl}`,
        before: { userPool: pool },
        after: {
          userPool: {
            ...pool,
            smsConfiguration: createSmsConfiguration({ sendingService: 'EUMS_SMS' }),
          },
        },
      }),
      [authenticationApiUrls.iamRoles]: { body: { roles: [] } },
    });
    renderApp(editPagePath('sms'));
    const externalId = await screen.findByRole('textbox', { name: 'External ID' });
    await user.clear(externalId);
    await user.type(externalId, 'other');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/The SMS configuration changed since/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: /Authentication methods/ });
    expect(getRequestBodies(fetchMock, 'PUT', saveUrl)).toEqual([
      { externalId: 'other', loaded: createSmsConfiguration() },
      {
        sendingService: 'SNS',
        role: { type: 'existing', arn: TEST_SMS_ROLE_ARN },
        externalId: 'other',
        snsRegion: 'us-east-1',
        loaded: createSmsConfiguration({ sendingService: 'EUMS_SMS' }),
      },
    ]);
  });

  it('should show at the field that the name of the new role is taken', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'Role with name lc-cog-test-pool-SMS-Role already exists.';
    mockApi({
      ...poolMocks(),
      [`PUT ${authenticationApiUrls.setting('sms-configuration')}`]: {
        status: 409,
        body: errorBody('EntityAlreadyExistsException', message),
      },
    });
    renderApp(editPagePath('sms'));
    const roleName = await screen.findByRole('textbox', { name: 'IAM role name' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    const fieldError = await screen.findByText(/^A role with the name .* exists already\./);
    expect(fieldError).toBeVisible();
    expect(roleName).toBeInvalid();
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });
});

describe('EditPasswordPolicyPage', () => {
  it('should save a longer minimum and a password history', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('password-policy') });
    renderApp(editPagePath('passwordPolicy'));
    const minimumLength = await screen.findByRole('spinbutton', {
      name: 'Password minimum length',
    });

    // Act
    await user.clear(minimumLength);
    await user.type(minimumLength, '12');
    await user.click(
      screen.getByRole('checkbox', { name: /Contains at least 1 special character/ }),
    );
    await user.click(screen.getByRole('checkbox', { name: /Prevent use of previous passwords/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Password policy for user pool lc-cog-test-pool updated.'),
    ).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('password-policy')),
    ).toEqual([{ minimumLength: 12, requireSymbols: false, passwordHistorySize: 5 }]);
  });

  it('should open with a policy that was changed since the last page', async () => {
    // Arrange
    const user = userEvent.setup();
    let reads = 0;
    const policy = createUserPoolDetail().passwordPolicy;
    mockApi({
      ...poolMocks(),
      [cognitoApiUrls.userPool()]: () => {
        reads += 1;
        const passwordPolicy = { ...policy, minimumLength: reads === 1 ? 8 : 20 };
        return { body: { userPool: createUserPoolDetail({ passwordPolicy }) } };
      },
    });
    renderApp(METHODS_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit password policy' }));

    // Assert
    expect(await screen.findByRole('spinbutton', { name: 'Password minimum length' })).toHaveValue(
      20,
    );
  });

  it('should not send a setting that was changed elsewhere while the form was open', async () => {
    // Arrange
    const user = userEvent.setup();
    const policy = createUserPoolDetail().passwordPolicy;
    let saves = 0;
    const fetchMock = mockApi({
      ...poolMocks(),
      [cognitoApiUrls.userPool()]: () => {
        const passwordPolicy = { ...policy, requireNumbers: saves === 0 };
        return { body: { userPool: createUserPoolDetail({ passwordPolicy }) } };
      },
      [`PUT ${authenticationApiUrls.setting('password-policy')}`]: () => {
        saves += 1;
        return saves === 1
          ? { status: 500, body: errorBody('InternalError', 'Boom') }
          : { status: 204 };
      },
    });
    renderApp(editPagePath('passwordPolicy'));
    const minimumLength = await screen.findByRole('spinbutton', {
      name: 'Password minimum length',
    });
    await user.clear(minimumLength);
    await user.type(minimumLength, '12');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Boom');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: /Authentication methods/ });
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('password-policy')),
    ).toEqual([{ minimumLength: 12 }, { minimumLength: 12 }]);
  });

  it('should close without a request when nothing was changed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(poolMocks());
    renderApp(editPagePath('passwordPolicy'));

    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { level: 1, name: /Authentication methods/ });
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('password-policy')),
    ).toHaveLength(0);
  });

  it('should refuse a minimum length outside 6 to 99', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('password-policy') });
    renderApp(editPagePath('passwordPolicy'));
    const minimumLength = await screen.findByRole('spinbutton', {
      name: 'Password minimum length',
    });
    await user.clear(minimumLength);
    await user.type(minimumLength, '5');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText('Enter a whole number from 6 to 99.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('password-policy')),
    ).toHaveLength(0);
  });

  it('should not offer a password history on the Lite plan', async () => {
    mockApi(poolMocks({ tier: 'LITE' }));

    renderApp(editPagePath('passwordPolicy'));

    expect(
      await screen.findByRole('checkbox', { name: /Prevent use of previous passwords/ }),
    ).toBeDisabled();
    expect(screen.getByText(/Available on the Essentials and Plus plans/)).toBeVisible();
  });
});

describe('EditPasskeyPage', () => {
  it('should use a third-party domain when the pool has no Cognito domain', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('passkey') });
    renderApp(editPagePath('passkey'));
    expect(await screen.findByRole('radio', { name: /Cognito prefix domain/ })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Domain' })).toHaveAttribute(
      'href',
      sectionPath('branding/domain'),
    );

    // Act
    await user.click(screen.getByRole('radio', { name: /Required/ }));
    await user.type(screen.getByRole('textbox', { name: 'Relying party ID' }), 'example.com');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Passkey settings for user pool lc-cog-test-pool updated.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('passkey'))).toEqual([
      { userVerification: 'required', relyingPartyId: 'example.com' },
    ]);
  });

  it.each(['https://example.com', 'example.com:8443', 'my app.com'])(
    'should refuse %s as a relying party ID',
    async (relyingPartyId) => {
      const user = userEvent.setup();
      const fetchMock = mockApi({ ...poolMocks(), ...saveMock('passkey') });
      renderApp(editPagePath('passkey'));

      await user.type(
        await screen.findByRole('textbox', { name: 'Relying party ID' }),
        relyingPartyId,
      );
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      expect(screen.getByText(/Enter a domain name without a scheme/)).toBeVisible();
      expect(
        getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('passkey')),
      ).toHaveLength(0);
    },
  );

  it('should save the prefix domain host as the relying party ID', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks({ domain: 'lc-cog-auth' }), ...saveMock('passkey') });
    renderApp(editPagePath('passkey'));
    expect(await screen.findByRole('radio', { name: /Cognito prefix domain/ })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { level: 1, name: /Authentication methods/ });
    expect(getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('passkey'))).toEqual([
      {
        userVerification: 'preferred',
        relyingPartyId: 'lc-cog-auth.auth.us-east-1.amazoncognito.com',
      },
    ]);
  });

  it('should offer the custom domain of the pool', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks({ domain: 'lc-cog-auth', customDomain: 'auth.example.com' }),
      ...saveMock('passkey'),
    });
    renderApp(editPagePath('passkey'));
    await user.click(await screen.findByRole('radio', { name: /Custom domain/ }));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { level: 1, name: /Authentication methods/ });
    expect(getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('passkey'))).toEqual([
      { userVerification: 'preferred', relyingPartyId: 'auth.example.com' },
    ]);
  });

  it('should not take the prefix domain that the pool uses already for a change', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks(
        { domain: 'lc-cog-auth' },
        { webAuthn: { relyingPartyId: null, userVerification: 'preferred' } },
      ),
      ...saveMock('passkey'),
    });
    renderApp(editPagePath('passkey'));
    await user.click(await screen.findByRole('radio', { name: /Required/ }));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { level: 1, name: /Authentication methods/ });
    expect(getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('passkey'))).toEqual([
      { userVerification: 'required' },
    ]);
  });
});
