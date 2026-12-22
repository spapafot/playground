import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { loadBalancingUrls } from '../load-balancers/load-balancing-test-data';
import type { TrustStoreSummary } from './trust-stores-api';
import { CREATING_POLL_INTERVAL_MS } from './trust-stores-queries';

const TRUST_STORE: TrustStoreSummary = {
  name: 'clients',
  arn: 'arn:aws:elasticloadbalancing:us-east-1:000000000000:truststore/clients/0a1b2c3d',
  status: 'ACTIVE',
  numberOfCaCertificates: 1,
  totalRevokedEntries: 0,
};

describe('TrustStoreListPage', () => {
  it('should list the trust stores with their status and certificate count', async () => {
    // Arrange
    mockApi({ [loadBalancingUrls.trustStores]: { body: { trustStores: [TRUST_STORE] } } });

    // Act
    renderApp(ec2Paths.trustStores);

    // Assert
    const row = (await screen.findByRole('link', { name: 'clients' })).closest('tr');
    expect(within(row as HTMLElement).getByText('Active')).toBeInTheDocument();
    expect(within(row as HTMLElement).getByText('1')).toBeInTheDocument();
  });

  it('should show the empty state', async () => {
    // Arrange
    mockApi({ [loadBalancingUrls.trustStores]: { body: { trustStores: [] } } });

    // Act
    renderApp(ec2Paths.trustStores);

    // Assert
    expect(await screen.findByText('No trust stores')).toBeInTheDocument();
  });

  it('should delete the selected trust store', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    // A trust store that is still being created makes the list poll
    const creating: TrustStoreSummary = { ...TRUST_STORE, name: 'creating', status: 'CREATING' };
    mockApi({
      [loadBalancingUrls.trustStores]: () => ({
        body: { trustStores: isDeleted ? [creating] : [TRUST_STORE, creating] },
      }),
      [`DELETE ${loadBalancingUrls.trustStore('clients')}`]: async () => {
        isDeleted = true;
        // The answer comes after a poll has taken the row away
        await waitFor(
          () => expect(screen.queryByRole('link', { name: 'clients', hidden: true })).toBeNull(),
          { timeout: 2 * CREATING_POLL_INTERVAL_MS },
        );
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.trustStores);
    await user.click(await screen.findByRole('radio', { name: 'Select clients' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Delete trust store' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted trust store clients')).toBeInTheDocument();
  });
});

describe('CreateTrustStorePage', () => {
  it('should create the trust store from the S3 URI', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${loadBalancingUrls.trustStores}`]: {
        status: 201,
        body: { trustStore: { ...TRUST_STORE, status: 'CREATING' } },
      },
      [loadBalancingUrls.trustStore('clients')]: { body: { trustStore: TRUST_STORE } },
      [loadBalancingUrls.trustStore('clients', '/tags')]: { body: { tags: [] } },
      [loadBalancingUrls.trustStore('clients', '/associations')]: { body: { associations: [] } },
    });
    renderApp(ec2Paths.createTrustStore);
    await user.type(await screen.findByPlaceholderText('Enter trust store name'), 'clients');
    await user.type(screen.getByPlaceholderText('s3://bucket/prefix/object'), 's3://lc-ca/ca.pem');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create trust store' }));

    // Assert
    expect(
      await screen.findByText('Successfully created trust store: clients'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.trustStores)).toEqual([
      { name: 'clients', s3Uri: 's3://lc-ca/ca.pem', tags: [] },
    ]);
  });

  it('should refuse a URI that is not an S3 URI', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(ec2Paths.createTrustStore);
    await user.type(await screen.findByPlaceholderText('Enter trust store name'), 'clients');
    await user.type(screen.getByPlaceholderText('s3://bucket/prefix/object'), 'https://x/ca.pem');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create trust store' }));

    // Assert
    expect(
      await screen.findByText('Enter an S3 URI such as s3://bucket/prefix/object.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.trustStores)).toEqual([]);
  });
});

describe('TrustStoreDetailPage', () => {
  function mockDetailApi() {
    return mockApi({
      [loadBalancingUrls.trustStore('clients')]: { body: { trustStore: TRUST_STORE } },
      [loadBalancingUrls.trustStore('clients', '/tags')]: { body: { tags: [] } },
      [loadBalancingUrls.trustStore('clients', '/associations')]: { body: { associations: [] } },
      [`PUT ${loadBalancingUrls.trustStore('clients', '/ca-bundle')}`]: { status: 204 },
    });
  }

  it('should show the details and the empty associations', async () => {
    // Arrange
    mockDetailApi();

    // Act
    renderApp(ec2Paths.trustStore('clients'));

    // Assert
    expect(await screen.findByText('Number of CA certificates')).toBeInTheDocument();
    expect(await screen.findByText('No associations')).toBeInTheDocument();
  });

  it('should update the CA bundle', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi();
    renderApp(ec2Paths.trustStore('clients'));
    await screen.findByText('Number of CA certificates');
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Update CA bundle' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Update CA bundle' }));
    await user.type(dialog.getByPlaceholderText('s3://bucket/prefix/object'), 's3://lc-ca/new.pem');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    await waitFor(() =>
      expect(
        getRequestBodies(fetchMock, 'PUT', loadBalancingUrls.trustStore('clients', '/ca-bundle')),
      ).toEqual([{ s3Uri: 's3://lc-ca/new.pem' }]),
    );
  });

  it('should show the not-found state', async () => {
    // Arrange
    mockApi({
      [loadBalancingUrls.trustStore('gone')]: {
        status: 404,
        body: errorBody('NOT_FOUND', 'Trust store not found'),
      },
      [loadBalancingUrls.trustStore('gone', '/tags')]: {
        status: 404,
        body: errorBody('NOT_FOUND', 'x'),
      },
    });

    // Act
    renderApp(ec2Paths.trustStore('gone'));

    // Assert
    expect(await screen.findByText('Trust store not found')).toBeInTheDocument();
  });
});
