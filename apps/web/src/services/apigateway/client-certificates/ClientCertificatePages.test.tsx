import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { ClientCertificateDetail } from './client-certificates-types';

const CERTIFICATES_API = '/api/apigateway/client-certificates';
const PEM = '-----BEGIN CERTIFICATE-----\nMIIDCDCCAfCg\n-----END CERTIFICATE-----';

const certificate: ClientCertificateDetail = {
  id: 'cert01',
  description: 'Backend trust',
  createdDate: '2026-12-19T08:00:00.000Z',
  expirationDate: '2027-12-19T08:00:00.000Z',
  tags: {},
  pemEncodedCertificate: PEM,
};

function mockCertificatesApi(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [CERTIFICATES_API]: { body: { clientCertificates: [certificate] } },
    [`POST ${CERTIFICATES_API}`]: {
      status: 201,
      body: { clientCertificate: { ...certificate, id: 'cert02', description: null } },
    },
    [`${CERTIFICATES_API}/cert01`]: { body: { clientCertificate: certificate } },
    [`${CERTIFICATES_API}/cert02`]: {
      body: { clientCertificate: { ...certificate, id: 'cert02', description: null } },
    },
    [`PUT ${CERTIFICATES_API}/cert01`]: {
      body: { clientCertificate: { ...certificate, description: null } },
    },
    [`DELETE ${CERTIFICATES_API}/cert01`]: {
      status: 400,
      body: {
        error: {
          code: 'BadRequestException',
          message:
            "Cannot delete client certificate. Certificate ID 'cert01', is referenced in stage prod.",
        },
      },
    },
    ...overrides,
  });
}

describe('Client certificates page', () => {
  it('should generate a certificate and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCertificatesApi();
    renderApp('/apigateway/client-certificates');
    expect(await screen.findByRole('link', { name: 'cert01' })).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Generate certificate' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Generate certificate' }));

    // Assert
    expect(
      await screen.findByText('Successfully generated client certificate cert02.'),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'cert02' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CERTIFICATES_API)).toEqual([
      { description: '', tags: {} },
    ]);
  });

  it('should report why a certificate in use cannot be deleted', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCertificatesApi();
    renderApp('/apigateway/client-certificates');
    await user.click(await screen.findByRole('radio', { name: /cert01/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete client certificate' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(/is referenced in stage prod/)).toBeInTheDocument();
  });
});

describe('Client certificate details page', () => {
  it('should not ask for the certificate again after deleting it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCertificatesApi({
      [`DELETE ${CERTIFICATES_API}/cert01`]: { status: 204 },
    });
    renderApp('/apigateway/client-certificates/cert01');
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Client certificate cert01 was deleted.')).toBeInTheDocument();
    await screen.findByRole('heading', { name: /Client certificates/ });
    const calls = fetchMock.mock.calls.map(
      ([url, init]) => `${init?.method ?? 'GET'} ${String(url)}`,
    );
    const deleteIndex = calls.indexOf(`DELETE ${CERTIFICATES_API}/cert01`);
    expect(deleteIndex).toBeGreaterThan(-1);
    expect(calls.slice(deleteIndex + 1).filter((call) => call.endsWith('/cert01'))).toEqual([]);
  });

  it('should show the PEM-encoded certificate and clear the description', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCertificatesApi();
    renderApp('/apigateway/client-certificates/cert01');
    expect(await screen.findByLabelText('PEM-encoded certificate')).toHaveTextContent(
      'BEGIN CERTIFICATE',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.clear(dialog.getByRole('textbox', { name: /Description/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated client certificate cert01.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${CERTIFICATES_API}/cert01`)).toEqual([
      { description: '' },
    ]);
  });
});
