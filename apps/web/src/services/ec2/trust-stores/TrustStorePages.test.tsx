import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { expectErrorInDialog } from '../components/ec2-component-test-utils';
import { ec2Paths } from '../ec2-paths';
import { loadBalancingUrls } from '../load-balancers/load-balancing-test-data';
import type { TrustStoreRevocation, TrustStoreSummary } from './trust-stores-api';
import { CREATING_POLL_INTERVAL_MS } from './trust-stores-queries';

const TRUST_STORE: TrustStoreSummary = {
  name: 'clients',
  arn: 'arn:aws:elasticloadbalancing:us-east-1:000000000000:truststore/clients/0a1b2c3d',
  status: 'ACTIVE',
  numberOfCaCertificates: 1,
  totalRevokedEntries: 0,
};

const REVOCATION: TrustStoreRevocation = {
  revocationId: 1,
  type: 'CRL',
  numberOfRevokedEntries: 2,
};

/** Keeps the files the page hands to the browser; the test DOM has no object URLs. */
function captureDownloads(): Blob[] {
  const files: Blob[] = [];
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = (file: Blob) => {
        files.push(file);
        return 'blob:file';
      };
      static revokeObjectURL = () => undefined;
    },
  );
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  return files;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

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
      { name: 'clients', s3Uri: 's3://lc-ca/ca.pem', revocations: [], tags: [] },
    ]);
  });

  it('should send the revocation lists that were added, without the removed one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${loadBalancingUrls.trustStores}`]: { status: 201, body: { trustStore: TRUST_STORE } },
    });
    renderApp(ec2Paths.createTrustStore);
    await user.type(await screen.findByPlaceholderText('Enter trust store name'), 'clients');
    await user.type(screen.getByRole('textbox', { name: 'S3 URI' }), 's3://lc-ca/ca.pem');
    const addCrl = screen.getByRole('button', { name: 'Add new CRL' });
    await user.click(addCrl);
    await user.click(addCrl);
    await user.type(screen.getByRole('textbox', { name: 'S3 URI of CRL 2' }), 's3://lc-ca/crl.pem');
    await user.type(screen.getByRole('textbox', { name: 'Object version of CRL 2' }), 'v2');
    const submit = screen.getByRole('button', { name: 'Create trust store' });

    // Act
    await user.click(submit);
    const message = await screen.findByText('Enter an S3 URI such as s3://bucket/prefix/object.');
    await user.click(screen.getByRole('button', { name: 'Remove CRL 1' }));
    await user.click(submit);

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.trustStores)).toEqual([
        {
          name: 'clients',
          s3Uri: 's3://lc-ca/ca.pem',
          revocations: [{ s3Uri: 's3://lc-ca/crl.pem', objectVersion: 'v2' }],
          tags: [],
        },
      ]),
    );
    expect(message).not.toBeInTheDocument();
  });

  it('should show what is wrong with a revocation list at that list until it changes', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The certificate revocation list s3://lc-ca/crl.pem has no version v2.';
    mockApi({
      [`POST ${loadBalancingUrls.trustStores}`]: {
        status: 400,
        body: errorBody('VALIDATION_ERROR', `revocations.1.objectVersion: ${message}`),
      },
    });
    renderApp(ec2Paths.createTrustStore);
    await user.type(await screen.findByPlaceholderText('Enter trust store name'), 'clients');
    await user.type(screen.getByRole('textbox', { name: 'S3 URI' }), 's3://lc-ca/ca.pem');
    const addCrl = screen.getByRole('button', { name: 'Add new CRL' });
    await user.click(addCrl);
    await user.click(addCrl);
    for (const number of [1, 2]) {
      const uri = screen.getByRole('textbox', { name: `S3 URI of CRL ${number}` });
      await user.type(uri, 's3://lc-ca/crl.pem');
    }
    const version = screen.getByRole('textbox', { name: 'Object version of CRL 2' });
    await user.type(version, 'v2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create trust store' }));

    // Assert
    expect(await screen.findByText(message)).toBeVisible();
    await waitFor(() => expect(version).toHaveFocus());
    expect(version).toHaveAccessibleDescription(expect.stringContaining(message));
    expect(screen.queryByText('Failed to create trust store')).not.toBeInTheDocument();
    await user.type(version, '3');
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });

  it('should say at the name field that the name is taken', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = "A trust store named 'clients' already exists. Enter another name.";
    mockApi({
      [`POST ${loadBalancingUrls.trustStores}`]: {
        status: 409,
        body: errorBody('DuplicateTrustStoreName', message),
      },
    });
    renderApp(ec2Paths.createTrustStore);
    const name = await screen.findByPlaceholderText('Enter trust store name');
    await user.type(name, 'clients');
    await user.type(screen.getByRole('textbox', { name: 'S3 URI' }), 's3://lc-ca/ca.pem');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create trust store' }));

    // Assert
    expect(await screen.findByText(message)).toBeVisible();
    await waitFor(() => expect(name).toHaveFocus());
    expect(screen.queryByText('Failed to create trust store')).not.toBeInTheDocument();
  });

  it('should fill the bucket that was chosen in the S3 browser', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      '/api/ec2/s3-buckets': { body: { buckets: [{ name: 'lc-ca', createdAt: null }] } },
    });
    renderApp(ec2Paths.createTrustStore);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Browse S3' }));
    await user.click(await screen.findByRole('radio', { name: 'lc-ca' }));
    await user.click(screen.getByRole('button', { name: 'Choose' }));

    // Assert
    expect(screen.getByRole('textbox', { name: 'S3 URI' })).toHaveValue('s3://lc-ca/');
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
  function mockDetailApi(routes: Parameters<typeof mockApi>[0] = {}) {
    return mockApi({
      [loadBalancingUrls.trustStore('clients')]: { body: { trustStore: TRUST_STORE } },
      [loadBalancingUrls.trustStore('clients', '/tags')]: { body: { tags: [] } },
      [loadBalancingUrls.trustStore('clients', '/associations')]: { body: { associations: [] } },
      [`PUT ${loadBalancingUrls.trustStore('clients', '/ca-bundle')}`]: { status: 204 },
      ...routes,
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

  it('should show why the CA bundle was refused until another file is named', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'Certificate 1 of the CA bundle is not a valid PEM certificate.';
    mockDetailApi({
      [`PUT ${loadBalancingUrls.trustStore('clients', '/ca-bundle')}`]: {
        status: 400,
        body: errorBody('VALIDATION_ERROR', `s3Uri: ${message}`),
      },
    });
    renderApp(ec2Paths.trustStore('clients'));
    await screen.findByText('Number of CA certificates');
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Update CA bundle' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Update CA bundle' }));
    const uri = dialog.getByRole('textbox', { name: 'S3 URI' });
    await user.type(uri, 's3://lc-ca/cut.pem');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await dialog.findByText(message)).toBeInTheDocument();
    await waitFor(() => expect(uri).toHaveFocus());
    await user.type(uri, '2');
    expect(dialog.queryByText(message)).not.toBeInTheDocument();
  });

  it.each([
    {
      action: 'Update CA bundle',
      route: `PUT ${loadBalancingUrls.trustStore('clients', '/ca-bundle')}`,
      button: 'Update',
      header: 'Failed to update the CA bundle',
    },
    {
      action: 'Delete trust store',
      route: `DELETE ${loadBalancingUrls.trustStore('clients')}`,
      button: 'Delete',
      header: 'Failed to delete trust store',
    },
  ])('should say in the dialog: $header', async ({ action, route, button, header }) => {
    // Arrange
    const user = userEvent.setup();
    const message = 'A listener uses the trust store.';
    mockDetailApi({ [route]: { status: 409, body: errorBody('TrustStoreInUse', message) } });
    renderApp(ec2Paths.trustStore('clients'));
    await screen.findByText('Number of CA certificates');
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: action }));
    const dialog = within(screen.getByRole('dialog', { name: action }));
    const uri = dialog.queryByRole('textbox', { name: 'S3 URI' });
    if (uri) await user.type(uri, 's3://lc-ca/new.pem');

    // Act
    await user.click(dialog.getByRole('button', { name: button }));

    // Assert
    await expectErrorInDialog(action, { header, message });
  });

  it('should save the CA bundle as a file', async () => {
    // Arrange
    const user = userEvent.setup();
    const files = captureDownloads();
    mockDetailApi({
      [loadBalancingUrls.trustStore('clients', '/ca-bundle')]: {
        body: { caBundle: { fileName: 'clients-ca-bundle.pem', content: 'PEM' } },
      },
    });
    renderApp(ec2Paths.trustStore('clients'));
    await screen.findByText('Number of CA certificates');

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Download CA bundle' }));

    // Assert
    await waitFor(() => expect(files).toHaveLength(1));
    expect(files[0]?.type).toBe('application/x-pem-file');
  });

  describe('Certificate revocation lists', () => {
    const revocationsPath = loadBalancingUrls.trustStore('clients', '/revocations');

    async function openRevocations(user: ReturnType<typeof userEvent.setup>) {
      renderApp(ec2Paths.trustStore('clients'));
      await user.click(await screen.findByRole('tab', { name: 'Certificate revocation lists' }));
    }

    it('should add a revocation list', async () => {
      // Arrange
      const user = userEvent.setup();
      let revocations: TrustStoreRevocation[] = [];
      const fetchMock = mockDetailApi({
        [revocationsPath]: () => ({ body: { revocations } }),
        [`POST ${revocationsPath}`]: () => {
          revocations = [REVOCATION];
          return { status: 201, body: { revocation: REVOCATION } };
        },
      });
      await openRevocations(user);
      await screen.findByText('No certificate revocation lists');
      await user.click(screen.getByRole('button', { name: 'Add CRL' }));
      const dialog = within(
        screen.getByRole('dialog', { name: 'Add certificate revocation list' }),
      );
      await user.type(dialog.getByRole('textbox', { name: 'S3 URI' }), 's3://lc-ca/crl.pem');

      // Act
      await user.click(dialog.getByRole('button', { name: 'Add CRL' }));

      // Assert
      expect(
        await screen.findByText('Successfully added certificate revocation list 1.'),
      ).toBeInTheDocument();
      expect(await screen.findByRole('radio', { name: 'Select revocation 1' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', revocationsPath)).toEqual([
        { s3Uri: 's3://lc-ca/crl.pem' },
      ]);
    });

    it('should say in the dialog why a revocation list was not removed', async () => {
      // Arrange
      const user = userEvent.setup();
      const message = 'Revocation 1 was not found.';
      mockDetailApi({
        [revocationsPath]: { body: { revocations: [REVOCATION] } },
        [`DELETE ${revocationsPath}/1`]: {
          status: 404,
          body: errorBody('RevocationIdNotFound', message),
        },
      });
      await openRevocations(user);
      await user.click(await screen.findByRole('radio', { name: 'Select revocation 1' }));
      await user.click(screen.getByRole('button', { name: 'Remove CRL' }));
      const dialogName = 'Remove certificate revocation list';
      const dialog = within(screen.getByRole('dialog', { name: dialogName }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Remove' }));

      // Assert
      await expectErrorInDialog(dialogName, {
        header: 'Failed to remove the certificate revocation list',
        message,
      });
    });

    it('should download and then remove the selected revocation list', async () => {
      // Arrange
      const user = userEvent.setup();
      const files = captureDownloads();
      let revocations = [REVOCATION];
      mockDetailApi({
        [revocationsPath]: () => ({ body: { revocations } }),
        [`${revocationsPath}/1/content`]: {
          body: { revocationList: { fileName: 'clients-revocation-list-1.pem', content: 'PEM' } },
        },
        [`DELETE ${revocationsPath}/1`]: () => {
          revocations = [];
          return { status: 204 };
        },
      });
      await openRevocations(user);
      await user.click(await screen.findByRole('radio', { name: 'Select revocation 1' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Download CRL' }));
      await waitFor(() => expect(files).toHaveLength(1));
      await user.click(screen.getByRole('button', { name: 'Remove CRL' }));
      const dialog = within(
        screen.getByRole('dialog', { name: 'Remove certificate revocation list' }),
      );
      await user.click(dialog.getByRole('button', { name: 'Remove' }));

      // Assert
      expect(
        await screen.findByText('Successfully removed certificate revocation list 1.'),
      ).toBeInTheDocument();
      expect(await screen.findByText('No certificate revocation lists')).toBeInTheDocument();
    });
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
