import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { LocationProbe, renderSettingsRoute } from '../properties/render-settings-route';
import { type BucketSettingId, s3Paths } from '../s3-paths';
import { bucketRoute, createTestBucket, mockS3Api, type MockRoute } from '../s3-test-utils';
import { BucketMetadataTab } from './BucketMetadataTab';
import { CreateMetadataTablesPage } from './CreateMetadataTablesPage';
import { EditInventoryTablePage, EditJournalTablePage } from './EditMetadataTablePages';
import type { MetadataConfiguration } from './metadata-tables-api';

const CONFIGURATION_API = '/api/s3/buckets/demo/metadata-configuration';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const CONFIGURATION: MetadataConfiguration = {
  tableBucketArn: 'arn:aws:s3tables:us-east-1:000000000000:bucket/aws-s3',
  namespace: 'b_demo',
  journalTable: {
    name: 'journal',
    arn: 'arn:aws:s3tables:us-east-1:000000000000:bucket/aws-s3/table/1',
    status: 'ACTIVE',
    errorMessage: null,
    recordExpirationDays: 30,
  },
  inventoryTable: null,
};

function mockConfiguration(
  value: MetadataConfiguration | null,
  routes: Record<string, MockRoute> = {},
) {
  return mockS3Api({
    ...bucketRoute('demo'),
    [`GET ${CONFIGURATION_API}`]: { body: { metadataConfiguration: { status: 'ok', value } } },
    ...routes,
  });
}

function renderTab() {
  return renderSettingsRoute(s3Paths.bucketTab('demo', 'metadata'), [
    {
      path: s3Paths.bucketPattern,
      element: <BucketMetadataTab bucket={createTestBucket('demo')} />,
    },
  ]);
}

function renderPage(settingId: BucketSettingId, page: ReactElement) {
  return renderSettingsRoute(s3Paths.editSetting('demo', settingId), [
    { path: s3Paths.editSettingPattern(settingId), element: page },
    { path: s3Paths.bucketPattern, element: <LocationProbe /> },
  ]);
}

describe('bucket metadata tables', () => {
  it('should offer to create a configuration when there is none', async () => {
    mockConfiguration(null);
    renderTab();

    expect(await screen.findByText('No metadata configuration')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Delete metadata configuration' }),
    ).not.toBeInTheDocument();
  });

  it('should show the tables and delete the configuration', async () => {
    const user = userEvent.setup();
    const route = `DELETE ${CONFIGURATION_API}`;
    const api = mockConfiguration(CONFIGURATION, { [route]: { status: HTTP_NO_CONTENT } });
    renderTab();
    expect(await screen.findByText('30 days')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete metadata configuration' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(
      await screen.findByText('Successfully deleted metadata configuration.'),
    ).toBeInTheDocument();
    expect(api.requestsTo(route)).toHaveLength(1);
  });

  it('should create the journal table without the inventory table', async () => {
    const user = userEvent.setup();
    const route = `POST ${CONFIGURATION_API}`;
    const api = mockConfiguration(null, { [route]: { status: HTTP_CREATED, body: {} } });
    renderPage('metadatatables', <CreateMetadataTablesPage />);
    const expiration = await screen.findByRole('radiogroup', { name: 'Record expiration' });

    await user.click(within(expiration).getByRole('radio', { name: 'Enabled' }));
    const days = screen.getByRole('textbox', { name: 'Days after which records expire' });
    await user.clear(days);
    await user.type(days, '3');
    const inventory = screen.getByRole('radiogroup', { name: 'Configuration status' });
    await user.click(within(inventory).getByRole('radio', { name: 'Disabled' }));
    await user.click(screen.getByRole('button', { name: 'Create metadata configuration' }));
    expect(api.requestsTo(route)).toHaveLength(0);
    await user.type(days, '0');
    await user.click(screen.getByRole('button', { name: 'Create metadata configuration' }));

    expect(await screen.findByTestId('location')).toHaveTextContent('?tab=metadata');
    expect(api.requestsTo(route)[0]?.body).toEqual({
      journalTable: { recordExpirationDays: 30, encryption: null },
      inventoryTable: { enabled: false, encryption: null },
    });
  });

  it('should stop expiring journal records', async () => {
    const user = userEvent.setup();
    const route = `PUT ${CONFIGURATION_API}/journal-table`;
    const api = mockConfiguration(CONFIGURATION, { [route]: { status: HTTP_NO_CONTENT } });
    renderPage('journaltable', <EditJournalTablePage />);

    await user.click(await screen.findByRole('radio', { name: 'Disabled' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Successfully edited journal table.')).toBeInTheDocument();
    expect(api.requestsTo(route)[0]?.body).toEqual({ recordExpirationDays: null });
  });

  it('should set the encryption when the inventory table is turned on', async () => {
    const user = userEvent.setup();
    const route = `PUT ${CONFIGURATION_API}/inventory-table`;
    const api = mockConfiguration(CONFIGURATION, { [route]: { status: HTTP_NO_CONTENT } });
    renderPage('inventorytable', <EditInventoryTablePage />);

    await user.click(await screen.findByRole('radio', { name: 'Enabled' }));
    await user.click(screen.getByRole('radio', { name: /\(SSE-S3\)/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText('Successfully edited live inventory table.'),
    ).toBeInTheDocument();
    expect(api.requestsTo(route)[0]?.body).toEqual({
      enabled: true,
      encryption: { type: 'AES256' },
    });
  });
});
