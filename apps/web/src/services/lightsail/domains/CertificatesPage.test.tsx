import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { catalogRoutes } from '../lightsail-test-data';
import { CERTIFICATES_API, testCertificate, ZONE } from './domains-test-data';

const PAGE = '/lightsail/certificates';
const CERTIFICATE_API = `${CERTIFICATES_API}/lc-ls-dns-cert`;

describe('CertificatesPage', () => {
  it('should show the captured header, note and empty table', async () => {
    // Arrange
    mockApi({ ...catalogRoutes, [CERTIFICATES_API]: { body: { certificates: [] } } });

    // Act
    renderApp(PAGE);

    // Assert
    const heading = await screen.findByRole('heading', { level: 1, name: /SSL\/TLS certificates/ });
    expect(await within(heading).findByText('(0)')).toBeInTheDocument();
    expect(
      screen.getByText(/TLS certificates allow encrypted web traffic \(HTTPS\) connections/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Load balancer TLS certificates are not shown in this list./),
    ).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Find certificates' })).toBeInTheDocument();
    expect(await screen.findByText('No certificates')).toBeInTheDocument();
    expect(screen.getByText('Create a certificate to get started.')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Certificates' });
    for (const column of ['Name', 'AWS Region', 'Status', 'Attached resource', 'Actions']) {
      expect(within(table).getByRole('columnheader', { name: new RegExp(column) })).toBeVisible();
    }
  });

  it('should list a certificate and show its validation records', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...catalogRoutes,
      [CERTIFICATES_API]: { body: { certificates: [testCertificate()] } },
    });
    renderApp(PAGE);

    // Act
    const table = await screen.findByRole('table', { name: 'Certificates' });
    await user.click(
      await within(table).findByRole('button', { name: 'Actions for lc-ls-dns-cert' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'View validation records' }));

    // Assert
    expect(within(table).getByText('lc-ls-dns-cert')).toBeInTheDocument();
    expect(within(table).getByText('Issued')).toBeInTheDocument();
    expect(within(table).getByText('Virginia (us-east-1)')).toBeInTheDocument();
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(`www.${ZONE}`)).toBeInTheDocument();
    expect(within(dialog).getAllByText('Success')).toHaveLength(2);
  });

  it('should refuse to delete a certificate in use and delete one that is not', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...catalogRoutes,
      [CERTIFICATES_API]: {
        body: {
          certificates: [
            testCertificate(),
            testCertificate({ name: 'lc-ls-dns-used', inUseResourceCount: 1 }),
          ],
        },
      },
      [`DELETE ${CERTIFICATE_API}`]: { status: 204 },
    });
    renderApp(PAGE);
    const table = await screen.findByRole('table', { name: 'Certificates' });

    // Act
    await user.click(
      await within(table).findByRole('button', { name: 'Actions for lc-ls-dns-used' }),
    );

    // Assert
    expect(within(table).getByText('1 resource')).toBeInTheDocument();
    expect(await screen.findByRole('menuitem', { name: /Delete/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    // Act
    await user.keyboard('{Escape}');
    await user.click(within(table).getByRole('button', { name: 'Actions for lc-ls-dns-cert' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
    );

    // Assert
    expect(await screen.findByText('Deleted the certificate lc-ls-dns-cert.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', CERTIFICATE_API)).toHaveLength(1);
  });
});

describe('CreateCertificatePage', () => {
  it('should create a certificate with its alternative names', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...catalogRoutes,
      [CERTIFICATES_API]: (request) =>
        request.method === 'POST'
          ? {
              status: 201,
              body: { certificate: testCertificate({ status: 'PENDING_VALIDATION' }) },
            }
          : { body: { certificates: [] } },
    });
    renderApp('/lightsail/certificates/create');

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Domain name' }), `www.${ZONE}`);
    await user.click(screen.getByRole('button', { name: 'Add domain name' }));
    await user.type(screen.getByRole('textbox', { name: 'Alternative domain name 1' }), ZONE);
    await user.click(screen.getByRole('button', { name: 'Create certificate' }));

    // Assert
    expect(await screen.findByText(/Created the certificate Certificate-1./)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CERTIFICATES_API)).toEqual([
      {
        certificateName: 'Certificate-1',
        domainName: `www.${ZONE}`,
        subjectAlternativeNames: [ZONE],
        tags: [],
      },
    ]);
  });

  it('should refuse a repeated alternative name and an invalid primary domain', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...catalogRoutes,
      [CERTIFICATES_API]: { body: { certificates: [] } },
    });
    renderApp('/lightsail/certificates/create');

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Domain name' }), '*.example.com');
    await user.click(screen.getByRole('button', { name: 'Add domain name' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Alternative domain name 1' }),
      'a.example.com',
    );
    await user.click(screen.getByRole('button', { name: 'Add domain name' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Alternative domain name 2' }),
      'a.example.com',
    );
    await user.click(screen.getByRole('button', { name: 'Create certificate' }));

    // Assert
    expect(await screen.findByText(/Enter a domain name such as example.com/)).toBeInTheDocument();
    expect(screen.getByText('This domain is already listed.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CERTIFICATES_API)).toHaveLength(0);
  });
});
