import { screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  applicationsApiUrls,
  createAppClientDetail,
  TEST_CLIENT_ID,
} from '../../applications/applications-test-data';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import { createRiskSettings, plusPoolMock, securityApiUrls } from '../security-test-data';

const PAGE_PATH = `/cognito/user-pools/${TEST_POOL_ID}/security/threat-protection`;
const CLIENT_PATH = `/cognito/user-pools/${TEST_POOL_ID}/applications/app-clients/${TEST_CLIENT_ID}`;

async function openForm(user: UserEvent, path: string, editButton: string): Promise<void> {
  renderApp(path);
  await user.click(await screen.findByRole('button', { name: editButton }));
  await screen.findByRole('button', { name: 'Save changes' });
}

async function chooseOption(user: UserEvent, field: RegExp, option: RegExp): Promise<void> {
  await user.click(screen.getByRole('button', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('ThreatProtectionPage', () => {
  it('should offer the Plus plan to a user pool without it, and switch to it', async () => {
    // Arrange
    const user = userEvent.setup();
    const planUrl = `${cognitoApiUrls.userPool()}/feature-plan`;
    const fetchMock = mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [`PUT ${planUrl}`]: { status: 204 },
    });
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Switch to Plus' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Switch to Plus' }),
    );

    // Assert
    expect(screen.getByRole('heading', { name: /Switch to the Plus plan to use/ })).toBeVisible();
    expect(await screen.findByText(/switched to the Plus plan/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', planUrl)).toEqual([{ tier: 'PLUS' }]);
    expect(screen.queryByRole('button', { name: 'Edit risk responses' })).not.toBeInTheDocument();
  });

  it('should show the modes and the responses of a Plus user pool', async () => {
    mockApi({
      ...plusPoolMock({
        threatProtection: { standardAuthMode: 'ENFORCED', customAuthMode: 'AUDIT' },
      }),
      [securityApiUrls.riskSettings]: {
        body: {
          riskSettings: createRiskSettings({
            compromisedCredentials: { action: 'BLOCK', events: ['SIGN_IN'] },
            highRisk: { action: 'MFA_REQUIRED', notify: true },
            blockedIpRanges: ['203.0.113.0/24'],
          }),
        },
      },
    });

    renderApp(PAGE_PATH);

    expect(await screen.findByText('Full function')).toBeInTheDocument();
    expect(screen.getByText('Audit only')).toBeInTheDocument();
    expect(await screen.findByText('Require MFA, notify user')).toBeInTheDocument();
    expect(screen.getByText('203.0.113.0/24')).toBeInTheDocument();
    expect(screen.getAllByText('Cognito defaults')).toHaveLength(2);
  });
});

describe('EditEnforcementPage', () => {
  it('should send only the mode that changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...plusPoolMock({ threatProtection: { standardAuthMode: 'OFF', customAuthMode: 'AUDIT' } }),
      [securityApiUrls.riskSettings]: { body: { riskSettings: null } },
      [`PUT ${securityApiUrls.threatProtection}`]: { status: 204 },
    });
    await openForm(user, PAGE_PATH, 'Edit enforcement mode');
    const standard = within(screen.getByRole('radiogroup', { name: 'Standard authentication' }));
    const custom = within(screen.getByRole('radiogroup', { name: 'Custom authentication' }));
    expect(custom.getByRole('radio', { name: /No enforcement/ })).toBeDisabled();

    // Act
    await user.click(standard.getByRole('radio', { name: /Full function/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/Enforcement mode for user pool .* updated/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', securityApiUrls.threatProtection)).toEqual([
      { standardAuthMode: 'ENFORCED' },
    ]);
  });

  it('should show that standard authentication turns on custom authentication for good', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...plusPoolMock({ threatProtection: { standardAuthMode: 'OFF', customAuthMode: 'OFF' } }),
      [securityApiUrls.riskSettings]: { body: { riskSettings: null } },
      [`PUT ${securityApiUrls.threatProtection}`]: { status: 204 },
    });
    await openForm(user, PAGE_PATH, 'Edit enforcement mode');
    const standard = within(screen.getByRole('radiogroup', { name: 'Standard authentication' }));
    const custom = within(screen.getByRole('radiogroup', { name: 'Custom authentication' }));
    expect(screen.queryByText(/can't be turned off again/)).not.toBeInTheDocument();

    // Act
    await user.click(standard.getByRole('radio', { name: /Full function/ }));

    // Assert
    expect(custom.getByRole('radio', { name: /Audit only/ })).toBeChecked();
    expect(custom.getByRole('radio', { name: /No enforcement/ })).toBeDisabled();
    expect(screen.getByText(/can't be turned off again/)).toBeVisible();
    expect(screen.getByText(/This save sets custom authentication to Audit only/)).toBeVisible();

    await user.click(standard.getByRole('radio', { name: /No enforcement/ }));
    expect(custom.getByRole('radio', { name: /No enforcement/ })).toBeChecked();
    expect(screen.queryByText(/can't be turned off again/)).not.toBeInTheDocument();

    await user.click(standard.getByRole('radio', { name: /Audit only/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/Enforcement mode for user pool .* updated/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', securityApiUrls.threatProtection)).toEqual([
      { standardAuthMode: 'AUDIT' },
    ]);
  });
});

describe('EditRiskResponsesPage', () => {
  it('should send the changed settings, with the IP ranges the form was opened with', async () => {
    // Arrange
    const user = userEvent.setup();
    const riskSettings = createRiskSettings({ blockedIpRanges: ['203.0.113.0/24'] });
    const fetchMock = mockApi({
      ...plusPoolMock(),
      [securityApiUrls.riskSettings]: { body: { riskSettings } },
      [`PATCH ${securityApiUrls.riskSettings}`]: { status: 204 },
    });
    await openForm(user, PAGE_PATH, 'Edit risk responses');

    // Act
    const adaptive = within(
      screen.getByRole('radiogroup', { name: 'Adaptive authentication configuration' }),
    );
    await user.click(adaptive.getByRole('radio', { name: 'Custom' }));
    await chooseOption(user, /Low risk/, /Allow sign-in/);
    await user.click(screen.getByRole('button', { name: 'Add always-block range' }));
    await user.type(screen.getByLabelText('Always-block range 2'), 'everywhere');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/Enter a range in CIDR notation/)).toBeVisible();
    await user.clear(screen.getByLabelText('Always-block range 2'));
    await user.type(screen.getByLabelText('Always-block range 2'), '192.0.2.0/24');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/Risk responses for user pool .* updated/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', securityApiUrls.riskSettings)).toEqual([
      {
        lowRisk: { action: 'NO_ACTION', notify: false },
        mediumRisk: { action: 'BLOCK', notify: false },
        highRisk: { action: 'BLOCK', notify: false },
        blockedIpRanges: ['203.0.113.0/24', '192.0.2.0/24'],
        loaded: riskSettings,
      },
    ]);
  });

  it('should show why Cognito refused the sender of the notifications', async () => {
    // Arrange
    const user = userEvent.setup();
    const riskSettings = createRiskSettings({ highRisk: { action: 'BLOCK', notify: false } });
    const fetchMock = mockApi({
      ...plusPoolMock(),
      [securityApiUrls.riskSettings]: { body: { riskSettings } },
      [`PATCH ${securityApiUrls.riskSettings}`]: {
        status: 400,
        body: errorBody('InvalidEmailRoleAccessPolicyException', 'Cognito may not send emails.'),
      },
    });
    await openForm(user, PAGE_PATH, 'Edit risk responses');

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Notify user of a high risk sign-in' }));
    await user.type(screen.getByLabelText('FROM email address'), 'security@example.com');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Cognito may not send emails.')).toBeVisible();
    expect(screen.getByLabelText('FROM email address')).toHaveValue('security@example.com');
    expect(getRequestBodies(fetchMock, 'PATCH', securityApiUrls.riskSettings)).toMatchObject([
      {
        highRisk: { action: 'BLOCK', notify: true },
        notification: {
          sourceArn: 'arn:aws:ses:us-east-1:000000000000:identity/security@example.com',
          from: 'security@example.com',
        },
      },
    ]);
  });

  it('should save over a change made elsewhere only on a second try', async () => {
    // Arrange
    const user = userEvent.setup();
    const before = createRiskSettings({ highRisk: { action: 'MFA_REQUIRED', notify: false } });
    const after = createRiskSettings({ highRisk: null, blockedIpRanges: ['203.0.113.0/24'] });
    const fetchMock = mockApi({
      ...plusPoolMock(),
      ...changedElsewhere({
        read: securityApiUrls.riskSettings,
        save: `PATCH ${securityApiUrls.riskSettings}`,
        before: { riskSettings: before },
        after: { riskSettings: after },
      }),
    });
    await openForm(user, PAGE_PATH, 'Edit risk responses');

    // Act
    await chooseOption(user, /High risk/, /Block sign-in/);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/Save again to save yours \(High risk\)/)).toBeVisible();
    expect(screen.getByLabelText('Always-block range 1')).toHaveValue('203.0.113.0/24');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/Risk responses for user pool .* updated/)).toBeVisible();
    const highRisk = { action: 'BLOCK', notify: false };
    expect(getRequestBodies(fetchMock, 'PATCH', securityApiUrls.riskSettings)).toEqual([
      { highRisk, loaded: before },
      { highRisk, loaded: after },
    ]);
  });

  it('should send nothing without a change', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...plusPoolMock(),
      [securityApiUrls.riskSettings]: { body: { riskSettings: null } },
    });
    await openForm(user, PAGE_PATH, 'Edit risk responses');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /Threat protection/ }),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', securityApiUrls.riskSettings)).toEqual([]);
  });
});

describe('threat protection of an app client', () => {
  function clientMocks(clientSettings: ReturnType<typeof createRiskSettings> | null) {
    return {
      ...plusPoolMock(),
      [applicationsApiUrls.appClient()]: { body: { appClient: createAppClientDetail() } },
      [applicationsApiUrls.clientSecrets()]: { body: { clientSecrets: [] } },
      [securityApiUrls.riskSettings]: {
        body: { riskSettings: createRiskSettings({ blockedIpRanges: ['203.0.113.0/24'] }) },
      },
      [securityApiUrls.clientRiskSettings]: { body: { riskSettings: clientSettings } },
      [`PATCH ${securityApiUrls.clientRiskSettings}`]: { status: 204 },
      [`DELETE ${securityApiUrls.clientRiskSettings}`]: { status: 204 },
    };
  }

  it('should start the settings of an app client from the ones of its pool', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(clientMocks(null));
    await openForm(user, CLIENT_PATH, 'Edit threat protection');

    // Act
    await user.click(screen.getByRole('radio', { name: 'Use settings for this app client' }));
    const compromised = within(
      screen.getByRole('radiogroup', { name: 'Compromised credentials configuration' }),
    );
    await user.click(compromised.getByRole('radio', { name: 'Custom' }));
    await user.click(screen.getByRole('checkbox', { name: 'Sign-up' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Threat protection of lc-cog-apps-web updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', securityApiUrls.clientRiskSettings)).toEqual([
      {
        compromisedCredentials: { action: 'BLOCK', events: ['SIGN_IN', 'PASSWORD_CHANGE'] },
        blockedIpRanges: ['203.0.113.0/24'],
        loaded: createRiskSettings(),
      },
    ]);
  });

  it('should keep the SES identity of its pool', async () => {
    // Arrange
    const user = userEvent.setup();
    const notification = {
      sourceArn: 'arn:aws:ses:us-east-1:000000000000:identity/example.com',
      from: 'no-reply@example.com',
      replyTo: null,
      blockEmail: null,
      mfaEmail: null,
      noActionEmail: null,
    };
    const poolSettings = createRiskSettings({
      highRisk: { action: 'BLOCK', notify: true },
      notification,
    });
    const fetchMock = mockApi({
      ...clientMocks(null),
      [securityApiUrls.riskSettings]: { body: { riskSettings: poolSettings } },
    });
    await openForm(user, CLIENT_PATH, 'Edit threat protection');

    // Act
    await user.click(screen.getByRole('radio', { name: 'Use settings for this app client' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Threat protection of lc-cog-apps-web updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', securityApiUrls.clientRiskSettings)).toEqual([
      expect.objectContaining({ notification }),
    ]);
  });

  it('should ask for a setting, as Cognito keeps no empty configuration', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(clientMocks(null));
    await openForm(user, CLIENT_PATH, 'Edit threat protection');

    await user.click(screen.getByRole('radio', { name: 'Use settings for this app client' }));
    await user.click(screen.getByRole('button', { name: /^Remove/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/Choose at least one custom setting/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', securityApiUrls.clientRiskSettings)).toEqual([]);
  });

  it('should save again after the settings of the app client were cleared elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const before = createRiskSettings({ lowRisk: { action: 'NO_ACTION', notify: false } });
    const fetchMock = mockApi({
      ...clientMocks(before),
      ...changedElsewhere({
        read: securityApiUrls.clientRiskSettings,
        save: `PATCH ${securityApiUrls.clientRiskSettings}`,
        before: { riskSettings: before },
        after: { riskSettings: null },
      }),
    });
    await openForm(user, CLIENT_PATH, 'Edit threat protection');

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Notify user of a low risk sign-in' }));
    await user.type(screen.getByLabelText('FROM email address'), 'security@example.com');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/Save again to save yours/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Threat protection of lc-cog-apps-web updated.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PATCH', securityApiUrls.clientRiskSettings)[1],
    ).toMatchObject({
      lowRisk: { action: 'NO_ACTION', notify: true },
      loaded: createRiskSettings(),
    });
  });

  it('should clear the settings of an app client that follows its pool again', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(
      clientMocks(createRiskSettings({ lowRisk: { action: 'NO_ACTION', notify: false } })),
    );
    await openForm(user, CLIENT_PATH, 'Edit threat protection');

    await user.click(screen.getByRole('radio', { name: 'Use the settings of the user pool' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Threat protection of lc-cog-apps-web updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', securityApiUrls.clientRiskSettings)).toHaveLength(
      1,
    );
  });
});
