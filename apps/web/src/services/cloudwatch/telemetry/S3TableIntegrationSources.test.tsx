import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { cloudwatchApiUrls } from '../cloudwatch-test-data';
import { logSettingsApiUrls } from '../logs/log-group/settings/log-settings-test-data';
import {
  createS3TableDataSource,
  createS3TableIntegration,
  S3_TABLE_INTEGRATION_ARN,
  telemetryApiUrls,
} from './telemetry-test-data';
import type { S3TableIntegrationDataSource } from './telemetry-types';

const TAB_PATH = '/cloudwatch/ingestion?tab=s3-table-integrations';
const SOURCES_URL = telemetryApiUrls.s3TableIntegrationSources(S3_TABLE_INTEGRATION_ARN);
const SECOND_IDENTIFIER = '00000000-0000-4000-8000-000000000002';

function baseRoutes(sources: () => S3TableIntegrationDataSource[]) {
  return {
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    [telemetryApiUrls.s3TableIntegrations]: {
      body: { integrations: [createS3TableIntegration()] },
    },
    [SOURCES_URL]: () => ({ body: { sources: sources() } }),
    [logSettingsApiUrls.dataSources]: {
      body: {
        dataSources: [
          { name: 'amazon_vpc', type: 'flow', format: null, logGroupCount: 2 },
          { name: 'aws_cloudtrail', type: 'data', format: null, logGroupCount: 1 },
        ],
      },
    },
  };
}

async function openAssociateDialog(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('heading', { name: /^Data sources/ });
  await user.click(
    screen.getAllByRole('button', { name: 'Associate data source' })[0] as HTMLElement,
  );
  return within(await screen.findByRole('dialog'));
}

describe('S3 table integration data sources', () => {
  it('should list the data sources of the integration with their status', async () => {
    // Arrange
    mockApi(
      baseRoutes(() => [
        createS3TableDataSource(),
        createS3TableDataSource({
          identifier: SECOND_IDENTIFIER,
          name: 'aws_cloudtrail',
          type: 'data',
          status: 'DATA_SOURCE_DELETE_IN_PROGRESS',
        }),
      ]),
    );

    // Act
    renderApp(TAB_PATH);

    // Assert
    const vpcRow = (await screen.findByText('amazon_vpc')).closest('tr') as HTMLElement;
    expect(within(vpcRow).getByText('flow')).toBeVisible();
    expect(within(vpcRow).getByText('Active')).toBeVisible();
    const trailRow = screen.getByText('aws_cloudtrail').closest('tr') as HTMLElement;
    expect(within(trailRow).getByText('Removing')).toBeVisible();
  });

  it('should show no data sources table without an integration', async () => {
    // Arrange
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.s3TableIntegrations]: { body: { integrations: [] } },
    });

    // Act
    renderApp(TAB_PATH);

    // Assert
    expect(await screen.findByText('No S3 table integrations')).toBeVisible();
    expect(screen.queryByRole('heading', { name: /^Data sources/ })).toBeNull();
  });

  it('should associate a data source the account has, picked from the suggestions', async () => {
    // Arrange
    const user = userEvent.setup();
    let sources: S3TableIntegrationDataSource[] = [];
    const fetchMock = mockApi({
      ...baseRoutes(() => sources),
      [`POST ${SOURCES_URL}`]: () => {
        sources = [createS3TableDataSource({ name: 'aws_cloudtrail', type: 'data' })];
        return { status: 201, body: { identifier: sources[0]?.identifier } };
      },
    });
    renderApp(TAB_PATH);
    expect(await screen.findByText('No data sources')).toBeVisible();
    const dialog = await openAssociateDialog(user);

    // Act
    await user.click(dialog.getByRole('combobox', { name: 'Data source name' }));
    await user.click(await screen.findByRole('option', { name: 'aws_cloudtrail' }));
    await user.click(dialog.getByRole('combobox', { name: 'Data source type' }));
    await user.click(await screen.findByRole('option', { name: 'data' }));
    await user.click(dialog.getByRole('button', { name: 'Associate data source' }));

    // Assert
    expect(
      await screen.findByText(
        'Data source aws_cloudtrail (data) was associated with the S3 table integration.',
      ),
    ).toBeVisible();
    expect(await screen.findByRole('rowheader', { name: 'aws_cloudtrail' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', SOURCES_URL)).toEqual([
      { name: 'aws_cloudtrail', type: 'data' },
    ]);
  });

  it('should show in the dialog why a data source was refused', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...baseRoutes(() => []),
      [`POST ${SOURCES_URL}`]: {
        status: 400,
        body: errorBody('ValidationException', 'The data source is already associated.'),
      },
    });
    renderApp(TAB_PATH);
    const dialog = await openAssociateDialog(user);
    await user.type(dialog.getByRole('combobox', { name: 'Data source name' }), 'amazon_vpc');
    await user.type(dialog.getByRole('combobox', { name: 'Data source type' }), 'flow');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Associate data source' }));

    // Assert
    await expectErrorInDialog('Associate data source', {
      header: 'Failed to associate data source',
      message: 'The data source is already associated.',
    });
  });

  it('should explain each rule a typed data source breaks and send nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(baseRoutes(() => [createS3TableDataSource()]));
    renderApp(TAB_PATH);
    await screen.findByText('amazon_vpc');
    const dialog = await openAssociateDialog(user);
    const name = dialog.getByRole('combobox', { name: 'Data source name' });
    const type = dialog.getByRole('combobox', { name: 'Data source type' });
    const associate = dialog.getByRole('button', { name: 'Associate data source' });

    // Act and assert: empty fields
    await user.click(associate);
    expect(dialog.getByText('Enter a data source name.')).toBeVisible();
    expect(dialog.getByText('Enter a data source type.')).toBeVisible();

    // Act and assert: characters outside the rules
    await user.type(name, 'amazon-vpc');
    await user.type(type, 'Flow');
    expect(
      dialog.getByText('Data source names can contain only letters, numbers and underscores.'),
    ).toBeVisible();
    expect(
      dialog.getByText(
        'Data source types can contain only lowercase letters, numbers and underscores.',
      ),
    ).toBeVisible();

    // Act and assert: a data source the integration already has
    await user.clear(name);
    await user.type(name, 'amazon_vpc');
    await user.clear(type);
    await user.type(type, 'flow');
    await user.click(associate);
    expect(
      dialog.getByText('This data source is already associated with the integration.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', SOURCES_URL)).toEqual([]);
  });

  it('should remove a data source after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let sources = [createS3TableDataSource()];
    const identifier = sources[0]?.identifier ?? '';
    const fetchMock = mockApi({
      ...baseRoutes(() => sources),
      [`DELETE ${telemetryApiUrls.s3TableIntegrationSource(S3_TABLE_INTEGRATION_ARN, identifier)}`]:
        () => {
          sources = [];
          return { status: 204 };
        },
    });
    renderApp(TAB_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select amazon_vpc flow' }));

    // Act: the integration's own action is Delete, so Remove is the data source's
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'remove');
    await user.click(dialog.getByRole('button', { name: 'Remove' }));

    // Assert
    expect(
      await screen.findByText(
        'Data source amazon_vpc (flow) was removed from the S3 table integration.',
      ),
    ).toBeVisible();
    expect(await screen.findByText('No data sources')).toBeVisible();
    expect(
      getRequestBodies(
        fetchMock,
        'DELETE',
        telemetryApiUrls.s3TableIntegrationSource(S3_TABLE_INTEGRATION_ARN, identifier),
      ),
    ).toHaveLength(1);
  });
});
