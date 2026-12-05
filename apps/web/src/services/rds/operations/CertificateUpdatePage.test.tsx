import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  getRequestBodies,
  type MockApiResponse,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { createInstance } from '../databases/databases-test-data';
import { API, CERTIFICATES } from './operations-test-data';

const INSTANCE = 'lc-db';
const ROTATE_API = `/api/rds/certificates/db-instances/${INSTANCE}`;

function routes(overrides: Record<string, MockApiResponse> = {}): Record<string, MockApiResponse> {
  return {
    [API.dbInstances]: {
      body: {
        instances: [
          createInstance(INSTANCE, {
            pendingModifiedValues: { CACertificateIdentifier: 'rds-ca-ecc384-g1' },
          }),
        ],
      },
    },
    [API.certificates]: { body: { certificates: CERTIFICATES } },
    [`POST ${ROTATE_API}`]: { status: 204 },
    ...overrides,
  };
}

describe('Certificate update', () => {
  it('should list each DB instance with its certificate authority and expiry', async () => {
    // Arrange
    mockApi(routes());

    // Act
    renderApp('/rds/certificate-update');

    // Assert
    const row = await screen.findByRole('row', { name: new RegExp(INSTANCE) });
    expect(within(row).getByText('rds-ca-rsa2048-g1')).toBeInTheDocument();
    expect(within(row).getByText(/May 2[45], 2061/)).toBeInTheDocument();
    expect(within(row).getByText('rds-ca-ecc384-g1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply now' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Schedule' })).toBeDisabled();
  });

  it('should rotate the certificate at once with Apply now, without offering the current CA', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    renderApp('/rds/certificate-update');
    await user.click(await screen.findByRole('radio', { name: `Select ${INSTANCE}` }));
    await user.click(screen.getByRole('button', { name: 'Apply now' }));
    const dialog = screen.getByRole('dialog', { name: `Rotate certificate for ${INSTANCE}` });

    // Act
    await user.click(within(dialog).getByRole('button', { name: /^Certificate authority/ }));
    const options = within(screen.getByRole('listbox'));
    expect(options.queryByRole('option', { name: /rds-ca-rsa2048-g1/ })).not.toBeInTheDocument();
    await user.click(options.getByRole('option', { name: /rds-ca-rsa4096-g1/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Apply now' }));

    // Assert
    expect(
      await screen.findByText(`Rotating the certificate of ${INSTANCE} to rds-ca-rsa4096-g1.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ROTATE_API)).toEqual([
      { certificateId: 'rds-ca-rsa4096-g1', applyImmediately: true },
    ]);
  });

  it('should schedule the rotation for the maintenance window', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    renderApp('/rds/certificate-update');
    await user.click(await screen.findByRole('radio', { name: `Select ${INSTANCE}` }));

    await user.click(screen.getByRole('button', { name: 'Schedule' }));
    const dialog = screen.getByRole('dialog', { name: `Rotate certificate for ${INSTANCE}` });
    expect(within(dialog).getByText(/mon:08:00-mon:08:30/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Schedule' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', ROTATE_API)).toEqual([
        { certificateId: 'rds-ca-ecc384-g1', applyImmediately: false },
      ]),
    );
  });

  it('should make a certificate authority the default for new DB instances', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes({ [`PUT ${API.certificates}/default`]: { status: 204 } }));
    renderApp('/rds/certificate-update');
    expect(await screen.findByRole('button', { name: 'Remove override' })).toBeDisabled();

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select rds-ca-ecc384-g1' }));
    await user.click(screen.getByRole('button', { name: 'Set as default' }));

    // Assert
    expect(
      await screen.findByText(
        'rds-ca-ecc384-g1 is now the default certificate authority for new DB instances.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API.certificates}/default`)).toEqual([
      { certificateId: 'rds-ca-ecc384-g1' },
    ]);
  });
});
