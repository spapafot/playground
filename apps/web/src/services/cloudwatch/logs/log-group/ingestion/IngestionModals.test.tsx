import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiResponse,
} from '../../../../../test/test-utils';
import { logGroupApiPath } from '../../logs-api';
import { createLogGroupDetail, LAMBDA_GROUP_NAME, logsApiUrls } from '../../logs-test-data';
import { createSettingsDetail, logSettingsApiUrls } from '../settings/log-settings-test-data';
import type { VpcEndpointSummary } from './ingestion-api';

const GROUP_PATH = `/cloudwatch/log-groups/${encodeURIComponent(LAMBDA_GROUP_NAME)}`;
const BEARER_URL = `/api${logGroupApiPath(LAMBDA_GROUP_NAME)}/bearer-token-authentication`;
const SYSLOG_URL = `/api${logGroupApiPath(LAMBDA_GROUP_NAME)}/syslog-configurations`;
const ENDPOINTS_URL = '/api/cloudwatch/vpc-endpoints';
const USED_ENDPOINT = 'vpce-0000000000000001';
const FREE_ENDPOINT = 'vpce-0000000000000002';

function endpoint(id: string, name: string | null): VpcEndpointSummary {
  return {
    id,
    name,
    serviceName: 'com.amazonaws.us-east-1.logs',
    type: 'Interface',
    vpcId: 'vpc-1',
    state: 'available',
  };
}

function mockGroup(extra: Record<string, MockApiResponse> = {}) {
  return mockApi({
    [`GET ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}`]: {
      body: { logGroup: createLogGroupDetail(LAMBDA_GROUP_NAME) },
    },
    [logsApiUrls.logStreams(LAMBDA_GROUP_NAME)]: { body: { logStreams: [], nextToken: null } },
    [logSettingsApiUrls.settings(LAMBDA_GROUP_NAME)]: {
      body: { settings: createSettingsDetail(LAMBDA_GROUP_NAME, { syslogIngestion: true }) },
    },
    [`GET ${SYSLOG_URL}`]: {
      body: {
        syslogConfigurations: [
          { vpcEndpointId: USED_ENDPOINT, sourceType: 'VPCE', createdAt: '2026-12-01T10:00:00Z' },
        ],
      },
    },
    [ENDPOINTS_URL]: {
      body: {
        vpcEndpoints: [endpoint(USED_ENDPOINT, 'syslog-a'), endpoint(FREE_ENDPOINT, 'syslog-b')],
      },
    },
    ...extra,
  });
}

async function openAction(user: ReturnType<typeof userEvent.setup>, action: string) {
  renderApp(GROUP_PATH);
  await screen.findByText('Log group details');
  const actions = screen.getByRole('button', { name: 'Actions' });
  await screen.findByText('Bearer token authentication');
  await user.click(actions);
  await user.click(await screen.findByRole('menuitem', { name: action }));
  return screen.findByRole('dialog');
}

describe('log group ingestion settings', () => {
  it('should turn bearer token authentication on', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ [`PUT ${BEARER_URL}`]: { status: 204 } });

    // Act
    const dialog = await openAction(user, 'Edit bearer token authentication');
    await user.click(within(dialog).getByRole('checkbox', { name: /Bearer token authentication/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(
        `Bearer token authentication turned on for log group ${LAMBDA_GROUP_NAME}.`,
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', BEARER_URL)).toEqual([{ enabled: true }]);
  });

  it('should show in the dialog why bearer token authentication was refused', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup({
      [`PUT ${BEARER_URL}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', 'The log group class is not supported.'),
      },
    });
    const dialog = await openAction(user, 'Edit bearer token authentication');
    await user.click(within(dialog).getByRole('checkbox', { name: /Bearer token authentication/ }));

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await expectErrorInDialog('Edit bearer token authentication', {
      header: 'Failed to update bearer token authentication',
      message: 'The log group class is not supported.',
    });
  });

  it('should list the syslog endpoints and add one that is not used yet', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ [`POST ${SYSLOG_URL}`]: { status: 204 } });

    // Act
    const dialog = await openAction(user, 'Manage syslog ingestion');
    expect(await within(dialog).findByText(USED_ENDPOINT)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Add VPC endpoint' }));
    expect(within(dialog).getByText('Choose a VPC endpoint.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /Add a VPC endpoint/ }));
    expect(screen.queryByRole('option', { name: /syslog-a/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: /syslog-b/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Add VPC endpoint' }));

    // Assert
    expect(
      await screen.findByText(
        `Syslog ingestion through ${FREE_ENDPOINT} was added to ${LAMBDA_GROUP_NAME}.`,
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SYSLOG_URL)).toEqual([
      { vpcEndpointId: FREE_ENDPOINT },
    ]);
  });

  it('should remove the selected endpoint and show a refusal in the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const removeUrl = `${SYSLOG_URL}/${USED_ENDPOINT}`;
    const fetchMock = mockGroup({
      [`DELETE ${removeUrl}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', 'The endpoint is busy.'),
      },
    });

    // Act
    const dialog = await openAction(user, 'Manage syslog ingestion');
    await user.click(await within(dialog).findByRole('radio', { name: USED_ENDPOINT }));
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    // Assert
    expect(await within(dialog).findByText('The endpoint is busy.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      removeUrl,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
});
