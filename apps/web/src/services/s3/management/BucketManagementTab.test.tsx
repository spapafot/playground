import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { LocationProbe, renderSettingsRoute } from '../properties/render-settings-route';
import { s3Paths } from '../s3-paths';
import { createTestBucket, mockS3Api, type MockRoute } from '../s3-test-utils';
import { BucketManagementTab } from './BucketManagementTab';
import {
  createLifecycleRule,
  createManagement,
  createReplicationRule,
  MANAGEMENT_ROUTE,
} from './management-test-data';
import type { BucketManagement } from './management-types';

const HTTP_NO_CONTENT = 204;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/replicate';

function renderTab(management: Partial<BucketManagement>, routes: Record<string, MockRoute> = {}) {
  const api = mockS3Api({
    [MANAGEMENT_ROUTE]: { body: createManagement(management) },
    ...routes,
  });
  renderSettingsRoute(s3Paths.bucketTab('demo', 'management'), [
    {
      path: s3Paths.bucketPattern,
      element: <BucketManagementTab bucket={createTestBucket('demo')} />,
    },
    { path: s3Paths.createConfigurationPattern('lifecycle'), element: <LocationProbe /> },
  ]);
  return api;
}

describe('BucketManagementTab', () => {
  it('should offer to create the first rule of each kind', async () => {
    const user = userEvent.setup();
    renderTab({});

    expect(await screen.findByText('No lifecycle rules')).toBeInTheDocument();
    expect(screen.getByText('No replication rules')).toBeInTheDocument();
    expect(screen.getByText("You don't have any inventory configurations.")).toBeInTheDocument();
    // The default size is stored with the rules, so there is nothing to edit yet
    expect(
      screen.queryByRole('button', { name: /Edit Default minimum object size/ }),
    ).not.toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Create lifecycle rule' })[0]!);
    expect(screen.getByTestId('location')).toHaveTextContent('/s3/buckets/demo/lifecycle/create');
  });

  it('should disable a selected lifecycle rule', async () => {
    const user = userEvent.setup();
    const route = 'PUT /api/s3/buckets/demo/lifecycle-rules/old%20logs/status';
    const api = renderTab(
      {
        lifecycle: {
          status: 'ok',
          value: {
            transitionMinimumSize: 'varies_by_storage_class',
            rules: [createLifecycleRule()],
          },
        },
      },
      { [route]: { status: HTTP_NO_CONTENT } },
    );
    const table = await screen.findByRole('table', { name: 'Lifecycle rules' });
    expect(within(table).getByText('Transition to Standard-IA, then expire')).toBeInTheDocument();
    expect(screen.getByText('Varies by storage class')).toBeInTheDocument();

    await user.click(
      within(table).getByRole('checkbox', { name: 'Select lifecycle rule old logs' }),
    );
    await user.click(screen.getAllByRole('button', { name: 'Actions' })[0]!);
    await user.click(await screen.findByRole('menuitem', { name: 'Disable rule' }));

    expect(await screen.findByText('Successfully disabled old logs.')).toBeInTheDocument();
    expect(api.requestsTo(route)[0]?.body).toEqual({ enabled: false });
  });

  it('should delete the selected replication rules with one request', async () => {
    const user = userEvent.setup();
    const route = 'DELETE /api/s3/buckets/demo/replication-rules';
    const api = renderTab(
      {
        replication: {
          status: 'ok',
          value: {
            roleArn: ROLE_ARN,
            rules: [createReplicationRule(), createReplicationRule({ name: 'two', priority: 1 })],
          },
        },
      },
      { [route]: { status: HTTP_NO_CONTENT } },
    );
    const table = await screen.findByRole('table', { name: 'Replication rules' });
    expect(screen.getByText(ROLE_ARN)).toBeInTheDocument();

    await user.click(within(table).getByRole('checkbox', { name: 'Select all replication rules' }));
    await user.click(screen.getByRole('button', { name: 'Delete replication rule' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(
      await screen.findByText('Replication rules deleted: copy all, two.'),
    ).toBeInTheDocument();
    expect(api.requestsTo(route).map((request) => request.body)).toEqual([
      { names: ['copy all', 'two'] },
    ]);
  });
});
