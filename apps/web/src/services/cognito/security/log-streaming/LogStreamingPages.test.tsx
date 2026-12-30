import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import { plusPoolMock, securityApiUrls } from '../security-test-data';
import type { LogDestination } from '../security-types';

const PAGE_PATH = `/cognito/user-pools/${TEST_POOL_ID}/security/log-streaming`;
const LOG_GROUP_ARN = 'arn:aws:logs:us-east-1:000000000000:log-group:/aws/vendedlogs/lc-cog';
const STREAM_ARN = 'arn:aws:firehose:us-east-1:000000000000:deliverystream/sign-ins';
const BUCKET_ARN = 'arn:aws:s3:::lc-cog-logs';

function mocks(destination: LogDestination | null) {
  return {
    ...plusPoolMock(),
    [securityApiUrls.userActivityLogs]: { body: { userActivityLogs: { destination } } },
    [`PUT ${securityApiUrls.userActivityLogs}`]: { status: 204 },
    '/api/cloudwatch/log-groups': {
      body: { logGroups: [{ name: '/aws/vendedlogs/lc-cog', arn: `${LOG_GROUP_ARN}:*` }] },
    },
    '/api/s3/buckets': {
      body: { buckets: [{ name: 'lc-cog-logs', arn: BUCKET_ARN, region: 'us-east-1' }] },
    },
  };
}

describe('log streaming pages', () => {
  it('should offer the Plus plan to a user pool without it', async () => {
    mockApi({ [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } } });

    renderApp(PAGE_PATH);

    expect(
      await screen.findByRole('heading', {
        name: 'Switch to the Plus plan to export user activity logs!',
      }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'View plans' })).toHaveAttribute(
      'href',
      `/cognito/user-pools/${TEST_POOL_ID}/settings/feature-plan`,
    );
  });

  it('should send the logs to a log group, by the ARN that Cognito takes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(mocks(null));
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Edit user activity log export' }));

    // Act
    await user.click(
      await screen.findByRole('checkbox', { name: 'Activate user activity log export' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Choose a log group.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^CloudWatch log group/ }));
    await user.click(await screen.findByRole('option', { name: '/aws/vendedlogs/lc-cog' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/User activity log export for user pool/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', securityApiUrls.userActivityLogs)).toEqual([
      { destination: { type: 'LOG_GROUP', arn: LOG_GROUP_ARN } },
    ]);
  });

  it('should link the bucket that gets the logs, and stop the export', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(mocks({ type: 'S3_BUCKET', arn: BUCKET_ARN }));
    renderApp(PAGE_PATH);
    expect(await screen.findByRole('link', { name: 'lc-cog-logs' })).toHaveAttribute(
      'href',
      expect.stringContaining('lc-cog-logs') as string,
    );
    await user.click(screen.getByRole('button', { name: 'Edit user activity log export' }));

    // Act
    await user.click(
      await screen.findByRole('checkbox', { name: 'Activate user activity log export' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/User activity log export for user pool/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', securityApiUrls.userActivityLogs)).toEqual([
      { destination: null },
    ]);
  });

  it('should send the logs to a Firehose stream from the list and link it', async () => {
    // Arrange
    const user = userEvent.setup();
    const saved: LogDestination = { type: 'FIREHOSE_STREAM', arn: STREAM_ARN };
    const fetchMock = mockApi({
      ...mocks(saved),
      '/api/firehose/streams': {
        body: { streams: [{ name: 'audit', arn: `${STREAM_ARN}-new`, status: 'ACTIVE' }] },
      },
    });
    renderApp(PAGE_PATH);
    expect(await screen.findByRole('link', { name: 'sign-ins' })).toHaveAttribute(
      'href',
      '/firehose/streams/details/sign-ins',
    );
    await user.click(screen.getByRole('button', { name: 'Edit user activity log export' }));
    const field = await screen.findByRole('combobox', { name: 'Amazon Data Firehose stream' });
    expect(field).toHaveValue(STREAM_ARN);

    // Act
    await user.clear(field);
    await user.click(await screen.findByRole('option', { name: /^audit/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/User activity log export for user pool/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', securityApiUrls.userActivityLogs)).toMatchObject([
      { destination: { type: 'FIREHOSE_STREAM', arn: `${STREAM_ARN}-new` } },
    ]);
  });

  it('should take the typed ARN of a stream while the list cannot be loaded', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...mocks({ type: 'S3_BUCKET', arn: BUCKET_ARN }),
      '/api/firehose/streams': { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Gone.') },
    });
    renderApp(`${PAGE_PATH}/edit/user-activity-logs`);
    await user.click(await screen.findByRole('radio', { name: 'Amazon Data Firehose stream' }));
    await screen.findByText(/The Firehose streams couldn't be loaded: Gone\./);

    // Act
    await user.type(
      screen.getByRole('combobox', { name: 'Amazon Data Firehose stream' }),
      STREAM_ARN,
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/User activity log export for user pool/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', securityApiUrls.userActivityLogs)).toMatchObject([
      { destination: { type: 'FIREHOSE_STREAM', arn: STREAM_ARN } },
    ]);
  });

  it('should keep a saved stream that is not in the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...mocks({ type: 'FIREHOSE_STREAM', arn: STREAM_ARN }),
      '/api/firehose/streams': { body: { streams: [] } },
    });
    renderApp(`${PAGE_PATH}/edit/user-activity-logs`);
    const field = await screen.findByRole('combobox', { name: 'Amazon Data Firehose stream' });
    expect(field).toHaveValue(STREAM_ARN);

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: /Log streaming/ })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', securityApiUrls.userActivityLogs)).toEqual([]);
  });

  it('should check the ARN of a stream and keep the saved destination of another type', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(mocks({ type: 'S3_BUCKET', arn: BUCKET_ARN }));
    renderApp(`${PAGE_PATH}/edit/user-activity-logs`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Amazon Data Firehose stream' }));
    await user.type(
      screen.getByRole('combobox', { name: 'Amazon Data Firehose stream' }),
      'my-stream',
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/Enter an ARN such as/)).toBeVisible();
    await user.click(screen.getByRole('radio', { name: 'S3 bucket' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: /Log streaming/ })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', securityApiUrls.userActivityLogs)).toEqual([]);
  });
});
