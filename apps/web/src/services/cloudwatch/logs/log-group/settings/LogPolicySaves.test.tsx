import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../../test/changed-elsewhere';
import {
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiResponse,
} from '../../../../../test/test-utils';
import { createLogGroupDetail, LAMBDA_GROUP_NAME, logsApiUrls } from '../../logs-test-data';
import {
  createIndexPolicy,
  createSettingsDetail,
  logSettingsApiUrls as urls,
} from './log-settings-test-data';
import type { DataProtectionPolicy } from './log-settings-types';

const GROUP_PATH = `/cloudwatch/log-groups/${encodeURIComponent(LAMBDA_GROUP_NAME)}`;
const POLICY_URL = urls.dataProtection(LAMBDA_GROUP_NAME);
const INDEX_POLICY_URL = urls.indexPolicy(LAMBDA_GROUP_NAME);
const TRANSFORMER_URL = urls.transformer(LAMBDA_GROUP_NAME);

function mockGroup(extra: Parameters<typeof mockApi>[0] | Record<string, MockApiResponse>) {
  return mockApi({
    [`GET ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}`]: {
      body: { logGroup: createLogGroupDetail(LAMBDA_GROUP_NAME) },
    },
    [logsApiUrls.logStreams(LAMBDA_GROUP_NAME)]: { body: { logStreams: [], nextToken: null } },
    [logsApiUrls.logGroups]: { body: { logGroups: [] } },
    [urls.settings(LAMBDA_GROUP_NAME)]: {
      body: { settings: createSettingsDetail(LAMBDA_GROUP_NAME) },
    },
    ...extra,
  });
}

function createPolicy(overrides: Partial<DataProtectionPolicy> = {}): DataProtectionPolicy {
  return {
    dataIdentifiers: ['EmailAddress', 'EmployeeId'],
    auditLogGroupName: null,
    lastUpdatedTime: null,
    document: '{"Name":"opened"}',
    ...overrides,
  };
}

async function openEditor(user: ReturnType<typeof userEvent.setup>, tab: string) {
  renderApp(`${GROUP_PATH}?tab=${tab}`);
  await user.click(await screen.findByRole('button', { name: 'Edit' }));
  return screen.findByRole('dialog');
}

describe('data protection policy edit', () => {
  it('should show the new values next to the typed ones after a change elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const changed = createPolicy({ auditLogGroupName: '/audit', document: '{"Name":"changed"}' });
    const fetchMock = mockGroup(
      changedElsewhere({
        read: `GET ${POLICY_URL}`,
        save: `PUT ${POLICY_URL}`,
        before: { policy: createPolicy() },
        after: { policy: changed },
        saved: { status: 200, body: { policy: changed } },
      }),
    );
    const dialog = await openEditor(user, 'data-protection');
    expect(within(dialog).getByText(/also covers EmployeeId/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: /Managed data identifiers/ }));
    await user.click(await screen.findByRole('option', { name: 'IP address' }));

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await within(dialog).findByText(
        'The data protection policy changed since you opened this page',
      ),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/^The data protection policy of .* was saved\.$/)).toBeVisible();
    const dataIdentifiers = ['EmailAddress', 'IpAddress'];
    expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toEqual([
      { dataIdentifiers, auditLogGroupName: null, loaded: '{"Name":"opened"}' },
      { dataIdentifiers, auditLogGroupName: '/audit', loaded: '{"Name":"changed"}' },
    ]);
  });

  it('should create the policy again when it was deleted elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup(
      changedElsewhere({
        read: `GET ${POLICY_URL}`,
        save: `PUT ${POLICY_URL}`,
        before: { policy: createPolicy() },
        after: { policy: null },
        saved: { status: 200, body: { policy: createPolicy() } },
      }),
    );
    const dialog = await openEditor(user, 'data-protection');
    await user.click(within(dialog).getByRole('button', { name: /Managed data identifiers/ }));
    await user.click(await screen.findByRole('option', { name: 'IP address' }));

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText(/The policy was deleted/)).toBeVisible();
    expect(within(dialog).queryByText(/also covers/)).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/^The data protection policy of .* was saved\.$/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)[1]).toEqual({
      dataIdentifiers: ['EmailAddress', 'IpAddress'],
      auditLogGroupName: null,
      loaded: null,
    });
  });

  it('should send nothing when the policy is unchanged', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ [`GET ${POLICY_URL}`]: { body: { policy: createPolicy() } } });
    const dialog = await openEditor(user, 'data-protection');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toEqual([]);
  });
});

describe('field index policy edit', () => {
  it('should send the opened fields along and name the fields with a type', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      [urls.fieldIndexes(LAMBDA_GROUP_NAME)]: {
        body: { indexPolicy: createIndexPolicy(['requestId'], ['level']), fieldIndexes: [] },
      },
      [`PUT ${INDEX_POLICY_URL}`]: { status: 204 },
    });
    const dialog = await openEditor(user, 'field-indexes');
    expect(within(dialog).getByText(/also indexes level/)).toBeVisible();

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add field' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Field 2' }), 'user');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/^The field index policy of .* was saved\.$/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', INDEX_POLICY_URL)).toEqual([
      { fields: ['requestId', 'user'], loaded: ['requestId'] },
    ]);
  });
});

describe('transformer edit', () => {
  it('should create the transformer again when it was deleted elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const processors = [{ parseJSON: {} }];
    const typed = [{ parseJSON: { source: '@message' } }];
    const fetchMock = mockGroup(
      changedElsewhere({
        read: `GET ${TRANSFORMER_URL}`,
        save: `PUT ${TRANSFORMER_URL}`,
        before: { transformer: { processors, creationTime: null, lastModifiedTime: null } },
        after: { transformer: null },
      }),
    );
    const dialog = await openEditor(user, 'transformer');
    await user.click(within(dialog).getByRole('button', { name: 'JSON' }));
    const editor = await within(dialog).findByRole('textbox', { name: 'Processors' });
    fireEvent.change(editor, { target: { value: JSON.stringify(typed) } });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText(/The transformer was deleted/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/^The transformer of .* was saved\.$/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', TRANSFORMER_URL)[1]).toEqual({
      processors: typed,
      loaded: null,
    });
  });

  it('should keep the typed processors after a change elsewhere and save again', async () => {
    // Arrange
    const user = userEvent.setup();
    const opened = [{ parseJSON: {} }];
    const elsewhere = [{ parseJSON: {} }, { trimString: { withKeys: ['user'] } }];
    const typed = [{ parseJSON: { source: '@message' } }];
    const times = { creationTime: null, lastModifiedTime: null };
    const fetchMock = mockGroup(
      changedElsewhere({
        read: `GET ${TRANSFORMER_URL}`,
        save: `PUT ${TRANSFORMER_URL}`,
        before: { transformer: { processors: opened, ...times } },
        after: { transformer: { processors: elsewhere, ...times } },
      }),
    );
    const dialog = await openEditor(user, 'transformer');
    await user.click(within(dialog).getByRole('button', { name: 'JSON' }));
    const editor = await within(dialog).findByRole('textbox', { name: 'Processors' });
    fireEvent.change(editor, { target: { value: JSON.stringify(typed) } });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await within(dialog).findByText('The transformer changed since you opened this page'),
    ).toBeVisible();
    expect(editor).toHaveValue(JSON.stringify(typed));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/^The transformer of .* was saved\.$/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', TRANSFORMER_URL)).toEqual([
      { processors: typed, loaded: opened },
      { processors: typed, loaded: elsewhere },
    ]);
  });
});
