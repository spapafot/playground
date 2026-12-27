import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { testCertificate } from '../domains/domains-test-data';
import {
  CONTAINER_SERVICES_API,
  containerCatalogRoutes,
  containerServiceApi,
  SERVICE_NAME,
  testContainerService,
} from './containers-test-data';
import type { ContainerServiceDetail } from './containers-types';

const TAB_PATH = `/lightsail/containers/${SERVICE_NAME}?tab=domains`;
const CERTIFICATES_API = containerServiceApi(SERVICE_NAME, '/certificates');
const DOMAINS_API = containerServiceApi(SERVICE_NAME, '/domains');

const shopCertificate = testCertificate({
  name: 'shop-cert',
  domainName: 'example.com',
  subjectAlternativeNames: ['example.com', 'www.example.com'],
});

function mockTab(
  service: ContainerServiceDetail,
  extra: Parameters<typeof mockApi>[0] = {},
  others: ContainerServiceDetail[] = [],
) {
  return mockApi({
    ...containerCatalogRoutes,
    [containerServiceApi()]: { body: { containerService: service } },
    [containerServiceApi(SERVICE_NAME, '/deployments')]: { body: { deployments: [] } },
    [CONTAINER_SERVICES_API]: { body: { containerServices: [service, ...others] } },
    '/api/lightsail/certificates': {
      body: {
        certificates: [
          shopCertificate,
          testCertificate({ name: 'pending-cert', status: 'PENDING_VALIDATION' }),
        ],
      },
    },
    ...extra,
  });
}

function serviceWith(domainNames: string[]): ContainerServiceDetail {
  return testContainerService({
    publicDomainNames: [{ certificateName: 'shop-cert', domainNames }],
  });
}

describe('CustomDomainsTab', () => {
  it('should attach an issued certificate', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTab(testContainerService({ publicDomainNames: [] }), {
      [`POST ${CERTIFICATES_API}`]: { status: 204 },
    });
    renderApp(TAB_PATH);
    await screen.findByText('No attached certificates');
    expect(screen.getByRole('button', { name: 'Add domain assignment' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Attach certificate' }));
    const dialog = await screen.findByRole('dialog', { name: 'Attach certificate' });

    // Act
    await user.click(await within(dialog).findByRole('button', { name: /^Certificate/ }));
    expect(screen.queryByRole('option', { name: /pending-cert/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /shop-cert/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Attach' }));

    // Assert
    expect(
      await screen.findByText(`Attached the certificate shop-cert to ${SERVICE_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CERTIFICATES_API)).toEqual([
      { certificateName: 'shop-cert' },
    ]);
  });

  it('should add a domain only when the certificate covers it and no other service has it', async () => {
    // Arrange
    const user = userEvent.setup();
    const other = testContainerService({
      name: 'lc-ls-cs-other',
      publicDomainNames: [{ certificateName: 'shop-cert', domainNames: ['www.example.com'] }],
    });
    const fetchMock = mockTab(serviceWith([]), { [`POST ${DOMAINS_API}`]: { status: 204 } }, [
      other,
    ]);
    renderApp(TAB_PATH);
    await user.click(await screen.findByRole('button', { name: 'Add domain assignment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add domain assignment' });
    const domainField = within(dialog).getByRole('combobox', { name: 'Domain name' });
    const add = within(dialog).getByRole('button', { name: 'Add assignment' });

    // Act and assert
    await user.type(domainField, 'shop.example.com');
    await user.click(add);
    expect(
      within(dialog).getByText(/is not valid for this domain.*It covers example\.com, www\./),
    ).toBeVisible();
    await user.clear(domainField);
    await user.type(domainField, 'www.example.com');
    expect(
      within(dialog).getByText('The container service lc-ls-cs-other already has this domain.'),
    ).toBeVisible();
    await user.clear(domainField);
    await user.type(domainField, 'Example.com');
    await user.click(add);
    expect(await screen.findByText(`Added example.com to ${SERVICE_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', DOMAINS_API)).toEqual([
      { certificateName: 'shop-cert', domainName: 'example.com' },
    ]);
  });

  it('should close the suggestions once a whole name is typed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockTab(serviceWith([]));
    renderApp(TAB_PATH);
    await user.click(await screen.findByRole('button', { name: 'Add domain assignment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add domain assignment' });
    const domainField = within(dialog).getByRole('combobox', { name: 'Domain name' });

    // Act
    await user.type(domainField, 'www');
    const suggestion = await within(dialog).findByRole('option', { name: /www\.example\.com/ });
    await user.type(domainField, '.example.com');

    // Assert
    expect(suggestion).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('option')).not.toBeInTheDocument();
  });

  it('should offer no fifth domain', async () => {
    // Arrange
    mockTab(serviceWith(['a.example.com', 'b.example.com', 'c.example.com', 'd.example.com']));

    // Act
    renderApp(TAB_PATH);

    // Assert
    expect(await screen.findByRole('button', { name: 'Add domain assignment' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByText('(4/4)')).toBeVisible();
  });

  it('should remove one domain', async () => {
    // Arrange
    const user = userEvent.setup();
    const removePath = `DELETE ${CERTIFICATES_API}/shop-cert/domains/www.example.com`;
    mockTab(serviceWith(['example.com', 'www.example.com']), { [removePath]: { status: 204 } });
    renderApp(TAB_PATH);
    await user.click(await screen.findByRole('button', { name: 'Remove www.example.com' }));

    // Act
    const dialog = await screen.findByRole('dialog', { name: 'Remove www.example.com?' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    // Assert
    expect(await screen.findByText(`Removed www.example.com from ${SERVICE_NAME}.`)).toBeVisible();
  });

  it('should name the domains that go with a certificate, and say when there are others by now', async () => {
    // Arrange
    const user = userEvent.setup();
    const detachPath = `${CERTIFICATES_API}/shop-cert/detach`;
    const fetchMock = mockTab(
      serviceWith(['example.com']),
      changedElsewhere({
        read: containerServiceApi(),
        save: `POST ${detachPath}`,
        before: { containerService: serviceWith(['example.com']) },
        after: { containerService: serviceWith(['example.com', 'www.example.com']) },
      }),
    );
    renderApp(TAB_PATH);
    await user.click(await screen.findByRole('button', { name: 'Detach shop-cert' }));
    const dialog = await screen.findByRole('dialog', { name: 'Detach shop-cert?' });
    expect(within(dialog).getByRole('listitem')).toHaveTextContent('example.com');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Detach' }));

    // Assert
    expect(await within(dialog).findByText('www.example.com')).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Detach' }));
    expect(
      await screen.findByText(`Detached the certificate shop-cert from ${SERVICE_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', detachPath)).toEqual([
      { loaded: ['example.com'] },
      { loaded: ['example.com', 'www.example.com'] },
    ]);
  });
});
