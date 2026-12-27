import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  changedTwiceElsewhere,
  countNewRoles,
  doubleClickAroundAnswer,
  nameNewRole,
  NEW_ROLE_KEPT_TEXT,
  NEW_ROLE_ROUTES,
} from '../../components/bedrock-component-test-utils';
import {
  API,
  createLoggingConfig,
  LOG_GROUP_NAME,
  LOG_GROUPS,
  ROLE_ARN,
} from '../customization-test-data';

const PAGE = '/bedrock/settings';
const ALL_DATA_TYPES = { text: true, image: true, embedding: true, video: true, audio: false };

function mockSettingsApi(
  loggingConfig: unknown = null,
  routes: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    [`GET ${API.logging}`]: { body: { loggingConfig } },
    [`GET ${API.dataRetention}`]: { body: { dataRetention: { mode: 'default' } } },
    [`PUT ${API.logging}`]: { status: 204 },
    [`DELETE ${API.logging}`]: { status: 204 },
    [API.logGroups]: { body: { logGroups: LOG_GROUPS } },
    [API.serviceRoles]: {
      body: {
        roles: [
          {
            name: 'lc-customization-role',
            arn: ROLE_ARN,
            servicePrincipals: ['bedrock.amazonaws.com'],
            createdAt: null,
          },
        ],
      },
    },
    [`POST ${API.serviceRoles}`]: {
      status: 201,
      body: {
        role: {
          name: 'lc-logging-role',
          arn: ROLE_ARN,
          servicePrincipals: ['bedrock.amazonaws.com'],
          createdAt: null,
        },
      },
    },
    ...routes,
  });
}

describe('SettingsPage', () => {
  it('should show the model permissions and logging turned off with Save settings disabled', async () => {
    // Arrange
    mockSettingsApi();

    // Act
    renderApp(PAGE);

    // Assert
    const toggle = await screen.findByRole('checkbox', { name: /Model invocation logging/ });
    expect(toggle).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Save settings' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Manage IAM policies' })).toHaveAttribute(
      'href',
      '/iam/policies',
    );
    expect(screen.getByRole('link', { name: 'IAM policies' })).toHaveAttribute(
      'href',
      '/iam/policies',
    );
    expect(screen.getByRole('link', { name: 'Knowledge Base' })).toHaveAttribute(
      'href',
      '/bedrock/knowledge-bases',
    );
    expect(screen.queryByText('Select the logging destinations')).toBeNull();
    expect(document.title).toBe('Settings | Amazon Bedrock | us-east-1');
  });

  it('should ask for the S3 location before it saves', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: /Model invocation logging/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    // Assert
    expect(screen.getByText('Enter the S3 location for the logs.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', API.logging)).toHaveLength(0);
  });

  it('should turn logging on with S3 only and the chosen data types', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: /Model invocation logging/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Video/ }));
    await user.type(
      screen.getByRole('textbox', { name: 'S3 location' }),
      's3://lc-logs/invocations',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    // Assert
    expect(await screen.findByText('Model invocation logging settings saved.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', API.logging)).toEqual([
      {
        s3Uri: 's3://lc-logs/invocations',
        cloudWatch: null,
        dataTypes: { ...ALL_DATA_TYPES, video: false },
        loaded: null,
      },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(0);
  });

  it('should create the role and save CloudWatch Logs with the chosen log group', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: /Model invocation logging/ }));
    await user.click(screen.getByRole('radio', { name: 'CloudWatch Logs only' }));
    await user.click(screen.getByRole('button', { name: /Log group name/ }));
    await user.click(await screen.findByRole('option', { name: LOG_GROUP_NAME }));
    const roleName = screen.getByRole('textbox', { name: /Service role name/ });
    await user.clear(roleName);
    await user.type(roleName, 'lc-logging-role');
    await user.type(
      screen.getByRole('textbox', { name: 'S3 bucket for large data delivery' }),
      's3://lc-logs/large',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    // Assert
    expect(await screen.findByText('Model invocation logging settings saved.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toEqual([
      { roleName: 'lc-logging-role' },
    ]);
    expect(getRequestBodies(fetchMock, 'PUT', API.logging)).toEqual([
      {
        s3Uri: null,
        cloudWatch: {
          logGroupName: LOG_GROUP_NAME,
          roleArn: ROLE_ARN,
          largeDataS3Uri: 's3://lc-logs/large',
        },
        dataTypes: ALL_DATA_TYPES,
        loaded: null,
      },
    ]);
  });

  it('should name the new role that stayed when a save over newer settings is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi(null, {
      ...changedElsewhere({
        read: `GET ${API.logging}`,
        save: `PUT ${API.logging}`,
        before: { loggingConfig: null },
        after: { loggingConfig: createLoggingConfig({ s3Uri: 's3://lc-other/logs' }) },
      }),
      ...NEW_ROLE_ROUTES,
      'DELETE /api/bedrock/service-roles/lc-new-role': {
        status: 409,
        body: errorBody('DeleteConflict', 'It is attached.'),
      },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: /Model invocation logging/ }));
    await user.click(screen.getByRole('radio', { name: 'CloudWatch Logs only' }));
    await user.click(screen.getByRole('button', { name: /Log group name/ }));
    await user.click(await screen.findByRole('option', { name: LOG_GROUP_NAME }));
    await nameNewRole(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    // Assert
    expect(await screen.findByText('S3 location: s3://lc-other/logs')).toBeInTheDocument();
    const leftover = 'The new service role lc-new-role could not be deleted again: It is attached.';
    expect((await screen.findAllByText(leftover))[0]).toBeVisible();
    expect(countNewRoles(fetchMock)).toEqual({ made: 1, deleted: 1 });
  });

  it('should delete the new role again when a save is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    const refusal = 'The log group policy refuses the logs.';
    const fetchMock = mockSettingsApi(null, {
      [`PUT ${API.logging}`]: { status: 400, body: errorBody('ValidationException', refusal) },
      ...NEW_ROLE_ROUTES,
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: /Model invocation logging/ }));
    await user.click(screen.getByRole('radio', { name: 'CloudWatch Logs only' }));
    await user.click(screen.getByRole('button', { name: /Log group name/ }));
    await user.click(await screen.findByRole('option', { name: LOG_GROUP_NAME }));
    await nameNewRole(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    // Assert
    expect((await screen.findAllByText(refusal))[0]).toBeVisible();
    expect(countNewRoles(fetchMock)).toEqual({ made: 1, deleted: 1 });
  });

  it('should keep the new role when the settings may have been saved', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi(null, {
      [`PUT ${API.logging}`]: {
        status: 503,
        body: errorBody('EMULATOR_UNREACHABLE', 'No answer.'),
      },
      ...NEW_ROLE_ROUTES,
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: /Model invocation logging/ }));
    await user.click(screen.getByRole('radio', { name: 'CloudWatch Logs only' }));
    await user.click(screen.getByRole('button', { name: /Log group name/ }));
    await user.click(await screen.findByRole('option', { name: LOG_GROUP_NAME }));
    await nameNewRole(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    // Assert
    const message = `No answer. ${NEW_ROLE_KEPT_TEXT}`;
    expect((await screen.findAllByText(message))[0]).toBeVisible();
    expect(countNewRoles(fetchMock)).toEqual({ made: 1, deleted: 0 });
  });

  it('should show the saved configuration and turn logging off', async () => {
    // Arrange
    const user = userEvent.setup();
    const saved = createLoggingConfig({
      cloudWatch: { logGroupName: LOG_GROUP_NAME, roleArn: ROLE_ARN, largeDataS3Uri: null },
      dataTypes: { ...ALL_DATA_TYPES, image: false },
    });
    const fetchMock = mockSettingsApi(saved);
    renderApp(PAGE);
    const toggle = await screen.findByRole('checkbox', { name: /Model invocation logging/ });
    expect(toggle).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Both S3 and CloudWatch Logs' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /^Image/ })).not.toBeChecked();
    expect(screen.getByRole('textbox', { name: 'S3 location' })).toHaveValue(
      's3://lc-logs/invocations',
    );
    expect(screen.getByRole('button', { name: /Log group name/ })).toHaveTextContent(
      LOG_GROUP_NAME,
    );
    expect(screen.getByRole('button', { name: 'Save settings' })).toBeDisabled();

    // Act
    await user.click(toggle);
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    // Assert
    expect(await screen.findByText('Model invocation logging turned off.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', API.logging)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'PUT', API.logging)).toHaveLength(0);
  });

  it('should keep the typed values and save over logging that was turned off elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const opened = createLoggingConfig();
    const fetchMock = mockSettingsApi(opened, {
      ...changedElsewhere({
        read: `GET ${API.logging}`,
        save: `PUT ${API.logging}`,
        before: { loggingConfig: opened },
        after: { loggingConfig: null },
      }),
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: /^Video/ }));
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    await screen.findByText(/Logging is off now/);
    const video = screen.getByRole('checkbox', { name: /^Video/ });

    // Act
    const isStillUnchecked = !(video as HTMLInputElement).checked;
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    // Assert
    expect(isStillUnchecked).toBe(true);
    expect(await screen.findByText('Model invocation logging settings saved.')).toBeVisible();
    const input = { ...opened, dataTypes: { ...ALL_DATA_TYPES, video: false } };
    expect(getRequestBodies(fetchMock, 'PUT', API.logging)).toEqual([
      { ...input, loaded: opened },
      { ...input, loaded: null },
    ]);
  });

  it('should name the settings that were turned on elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    mockSettingsApi(null, {
      ...changedElsewhere({
        read: `GET ${API.logging}`,
        save: `PUT ${API.logging}`,
        before: { loggingConfig: null },
        after: { loggingConfig: createLoggingConfig({ s3Uri: 's3://lc-other/logs' }) },
      }),
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: /Model invocation logging/ }));
    await user.type(screen.getByRole('textbox', { name: 'S3 location' }), 's3://lc-logs/mine');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    // Assert
    expect(await screen.findByText('S3 location: s3://lc-other/logs')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'S3 location' })).toHaveValue('s3://lc-logs/mine');
  });

  it('should not save over a second change elsewhere with the end of a double click', async () => {
    // Arrange
    const user = userEvent.setup();
    const theirs = (s3Uri: string) => ({ loggingConfig: createLoggingConfig({ s3Uri }) });
    const fetchMock = mockSettingsApi(null, {
      ...changedTwiceElsewhere({
        read: `GET ${API.logging}`,
        save: `PUT ${API.logging}`,
        states: [{ loggingConfig: null }, theirs('s3://lc-first/a'), theirs('s3://lc-second/b')],
        saved: { status: 204 },
      }),
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: /Model invocation logging/ }));
    await user.type(screen.getByRole('textbox', { name: 'S3 location' }), 's3://lc-logs/mine');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    await screen.findByText('S3 location: s3://lc-first/a');

    // Act
    await doubleClickAroundAnswer('Save settings', 'S3 location: s3://lc-second/b');

    // Assert
    expect(getRequestBodies(fetchMock, 'PUT', API.logging)).toHaveLength(2);
    expect(screen.getByText('S3 location: s3://lc-second/b')).toBeInTheDocument();
  });

  it('should show a refused save above the button', async () => {
    // Arrange
    const user = userEvent.setup();
    mockSettingsApi(createLoggingConfig(), {
      [`PUT ${API.logging}`]: {
        status: 400,
        body: errorBody('ValidationException', 'The bucket policy refuses the logs.'),
      },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: /^Video/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    // Assert
    expect(await screen.findByText('The bucket policy refuses the logs.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /^Video/ })).not.toBeChecked();
  });

  it('should enable Save settings only while the form differs from the saved state', async () => {
    // Arrange
    const user = userEvent.setup();
    mockSettingsApi(createLoggingConfig());
    renderApp(PAGE);
    const text = await screen.findByRole('checkbox', { name: /^Text/ });
    const save = screen.getByRole('button', { name: 'Save settings' });

    // Act
    await user.click(text);
    const enabledAfterChange = !(save as HTMLButtonElement).disabled;
    await user.click(text);

    // Assert
    expect(enabledAfterChange).toBe(true);
    expect(save).toBeDisabled();
    expect(within(screen.getByRole('main')).queryByText('No log groups')).toBeNull();
  });

  describe('data retention', () => {
    const modeSelect = () => screen.findByRole('button', { name: /Account data retention mode/ });
    // Next to "Save settings" of the logging form
    const saveButton = () => screen.getByRole('button', { name: 'Save' });

    async function pickMode(user: ReturnType<typeof userEvent.setup>, label: RegExp) {
      await user.click(await modeSelect());
      await user.click(await screen.findByRole('option', { name: label }));
    }

    it('should show the stored mode and offer no save before it changes', async () => {
      // Arrange
      const user = userEvent.setup();
      mockSettingsApi();
      renderApp(PAGE);

      // Act
      const shown = await modeSelect();
      const disabledAtFirst = (saveButton() as HTMLButtonElement).disabled;
      await pickMode(user, /^AWS review/);
      const enabledAfterChange = !(saveButton() as HTMLButtonElement).disabled;
      await pickMode(user, /^Default/);

      // Assert
      expect(shown).toHaveTextContent('Default');
      expect([disabledAtFirst, enabledAfterChange]).toEqual([true, true]);
      expect(saveButton()).toBeDisabled();
    });

    it('should save the chosen mode', async () => {
      // Arrange
      const user = userEvent.setup();
      let mode = 'default';
      const fetchMock = mockSettingsApi(null, {
        [`GET ${API.dataRetention}`]: () => ({ body: { dataRetention: { mode } } }),
        [`PUT ${API.dataRetention}`]: () => {
          mode = 'none';
          return { status: 204 };
        },
      });
      renderApp(PAGE);

      // Act
      await pickMode(user, /^No data retention/);
      await user.click(saveButton());

      // Assert
      expect(await screen.findByText('Data retention settings saved.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', API.dataRetention)).toEqual([{ mode: 'none' }]);
      expect(await modeSelect()).toHaveTextContent('No data retention');
      expect(saveButton()).toBeDisabled();
    });

    it('should keep the chosen mode and say why a save was refused', async () => {
      // Arrange
      const user = userEvent.setup();
      mockSettingsApi(null, {
        [`PUT ${API.dataRetention}`]: {
          status: 403,
          body: errorBody('AccessDeniedException', 'The mode may not be changed.'),
        },
      });
      renderApp(PAGE);

      // Act
      await pickMode(user, /^Share with provider/);
      await user.click(saveButton());

      // Assert
      expect(await screen.findByText('The mode may not be changed.')).toBeInTheDocument();
      expect(await modeSelect()).toHaveTextContent('Share with provider');
      expect(saveButton()).toBeEnabled();
    });

    it('should show a mode that this console does not know as it is stored', async () => {
      // Arrange
      mockSettingsApi(null, {
        [`GET ${API.dataRetention}`]: { body: { dataRetention: { mode: 'region_only' } } },
      });

      // Act
      renderApp(PAGE);

      // Assert
      expect(await modeSelect()).toHaveTextContent('region_only');
    });
  });
});
