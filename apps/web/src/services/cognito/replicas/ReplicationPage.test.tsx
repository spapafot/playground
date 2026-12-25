import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../cognito-test-data';
import type { UserPoolDetail } from '../cognito-types';
import { createReplica, replicasApiUrls } from './replicas-test-data';
import type { UserPoolReplica } from './replicas-types';

const POOL_PATH = `/cognito/user-pools/${TEST_POOL_ID}`;
const PAGE_PATH = `${POOL_PATH}/settings/multi-region-replication`;
const REGION_SELECT = /^Select an AWS Region to create replica user pool/;
const MULTI_REGION_KEY: UserPoolDetail['keyConfiguration'] = {
  keyType: 'CUSTOMER_MANAGED_KEY',
  kmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/mrk-0123456789',
};
const PRIMARY = createReplica();
const IRELAND = createReplica({ regionName: 'eu-west-1', role: 'SECONDARY', status: 'INACTIVE' });

type Routes = Parameters<typeof mockApi>[0];

function mockReplication(
  pool: Partial<UserPoolDetail>,
  replicas: UserPoolReplica[],
  routes: Routes = {},
) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail(pool) } },
    [replicasApiUrls.replicas()]: { body: { replicas } },
    ...routes,
  });
}

async function selectReplica(user: ReturnType<typeof userEvent.setup>, regionName: string) {
  await user.click(await screen.findByRole('radio', { name: `Select ${regionName}` }));
}

describe('ReplicationPage', () => {
  it('should ask for a customer managed key first', async () => {
    // Arrange
    const user = userEvent.setup();
    mockReplication({}, [PRIMARY]);

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByRole('heading', { name: 'Get started' })).toBeVisible();
    expect(screen.getAllByText('Pending')).toHaveLength(3);
    expect(screen.getByRole('button', { name: REGION_SELECT })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
    expect(screen.queryByRole('table', { name: 'Replicas' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Configure encryption' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: /Edit encryption at rest/ }),
    ).toBeVisible();
  });

  it('should create a replica in the chosen Region', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockReplication(
      { keyConfiguration: MULTI_REGION_KEY, issuerType: 'UPDATED' },
      [PRIMARY],
      {
        [`POST ${replicasApiUrls.replicas()}`]: { status: 201, body: { replica: IRELAND } },
      },
    );
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: REGION_SELECT }));
    expect(screen.queryByRole('option', { name: /N. Virginia/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /Europe \(Ireland\)/ }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText('Creating a replica user pool in Europe (Ireland).'),
    ).toBeVisible();
    expect(screen.getAllByText('Completed')).toHaveLength(2);
    expect(getRequestBodies(fetchMock, 'POST', replicasApiUrls.replicas())).toEqual([
      { regionName: 'eu-west-1' },
    ]);
  });

  it('should not offer a replica on the Lite plan', async () => {
    mockReplication({ tier: 'LITE', keyConfiguration: MULTI_REGION_KEY }, [PRIMARY]);

    renderApp(PAGE_PATH);

    expect(await screen.findByText(/Available on the Essentials and Plus plans/)).toBeVisible();
    expect(screen.getByRole('button', { name: REGION_SELECT })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
  });

  it('should say that AWS needs a multi-Region key', async () => {
    const kmsKeyArn = 'arn:aws:kms:us-east-1:000000000000:key/0123456789';
    mockReplication({ keyConfiguration: { keyType: 'CUSTOMER_MANAGED_KEY', kmsKeyArn } }, [
      PRIMARY,
    ]);

    renderApp(PAGE_PATH);

    expect(await screen.findByText(/AWS needs a multi-Region key/)).toBeVisible();
    expect(screen.getByRole('button', { name: REGION_SELECT })).toBeEnabled();
  });

  it('should activate an inactive replica', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockReplication({ keyConfiguration: MULTI_REGION_KEY }, [PRIMARY, IRELAND], {
      [`PATCH ${replicasApiUrls.replica('eu-west-1')}`]: { status: 204 },
    });
    renderApp(PAGE_PATH);

    // Act
    await selectReplica(user, 'eu-west-1');
    expect(screen.getByRole('button', { name: 'Deactivate' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Activate' }));

    // Assert
    expect(
      await screen.findByText('Replica user pool in Europe (Ireland) activated.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', replicasApiUrls.replica('eu-west-1'))).toEqual([
      { status: 'ACTIVE' },
    ]);
  });

  it('should only offer to deactivate an active replica and leave the primary alone', async () => {
    const user = userEvent.setup();
    mockReplication({ keyConfiguration: MULTI_REGION_KEY }, [
      PRIMARY,
      { ...IRELAND, status: 'ACTIVE' },
    ]);
    renderApp(PAGE_PATH);

    await selectReplica(user, 'eu-west-1');

    expect(screen.getByRole('button', { name: 'Deactivate' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Select us-east-1' })).toBeDisabled();
  });

  it('should delete a replica once confirmed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockReplication({ keyConfiguration: MULTI_REGION_KEY }, [PRIMARY, IRELAND], {
      [`DELETE ${replicasApiUrls.replica('eu-west-1')}`]: { status: 204 },
    });
    renderApp(PAGE_PATH);
    await selectReplica(user, 'eu-west-1');

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete replica user pool?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText('Deleting the replica user pool in Europe (Ireland).'),
    ).toBeVisible();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith(
      replicasApiUrls.replica('eu-west-1'),
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('should show why a replica was refused', async () => {
    // Arrange
    const user = userEvent.setup();
    mockReplication({ keyConfiguration: MULTI_REGION_KEY }, [PRIMARY], {
      [`POST ${replicasApiUrls.replicas()}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', 'Cognito cannot use the key.'),
      },
    });
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: REGION_SELECT }));
    await user.click(await screen.findByRole('option', { name: /Europe \(Ireland\)/ }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Failed to create replica user pool')).toBeVisible();
    expect(screen.getByText('Cognito cannot use the key.')).toBeVisible();
  });

  it('should send the user of a secondary replica to its primary Region', async () => {
    mockReplication({ keyConfiguration: MULTI_REGION_KEY }, [
      createReplica({ regionName: 'us-west-2' }),
      createReplica({ role: 'SECONDARY', status: 'INACTIVE' }),
    ]);

    renderApp(PAGE_PATH);

    expect(await screen.findByText(/This user pool is a secondary replica/)).toHaveTextContent(
      'US West (Oregon)',
    );
    expect(screen.queryByRole('heading', { name: 'Get started' })).not.toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Replicas' })).toBeVisible();
  });
});
