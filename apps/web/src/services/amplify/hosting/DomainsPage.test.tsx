import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { dismissAmplifyToast, resetNavbarState } from '../ui';
import { APP_ID, appPath, appRoutes } from './hosting-test-fixtures';
import type { CustomDomain } from './hosting-types';

const DOMAINS_PATH = appPath('/domains');
const HOSTED_ZONES_PATH = '/api/route53/hosted-zones';
const DOMAIN_LABEL = 'Enter your root domain (e.g. yourdomain.com)';

function makeDomain(overrides: Partial<CustomDomain> = {}): CustomDomain {
  return {
    domainName: 'example.com',
    domainAssociationArn: `arn:aws:amplify:us-east-1:000000000000:apps/${APP_ID}/domains/example.com`,
    domainStatus: 'PENDING_VERIFICATION',
    updateStatus: null,
    statusReason: null,
    enableAutoSubDomain: false,
    subDomains: [
      {
        prefix: 'www',
        branchName: 'main',
        url: 'https://www.example.com',
        verified: false,
        dnsRecord: null,
        redirectsTo: null,
      },
    ],
    certificateType: null,
    certificateVerificationDnsRecord: null,
    ...overrides,
  };
}

describe('DomainsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should show the default domain with the branch URLs and each custom domain', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [DOMAINS_PATH]: { body: { domains: [makeDomain()] } } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/domains`);

    // Assert
    const defaultCard = await screen.findByRole('region', { name: 'amplifyapp.com' });
    expect(
      await within(defaultCard).findByText(`http://main.${APP_ID}.localhost:8787/`),
    ).toBeInTheDocument();
    const customCard = await screen.findByRole('region', { name: 'example.com' });
    expect(within(customCard).getByText('Pending verification')).toBeInTheDocument();
    expect(
      within(customCard).getByText(/emulator does not finish the verification/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Amazon Route53/ })).toHaveAttribute(
      'href',
      '/route53/hosted-zones',
    );
    expect(within(customCard).getByText('https://www.example.com')).toBeInTheDocument();
  });

  it('should delete a domain from its Actions menu and show the toast', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [DOMAINS_PATH]: { body: { domains: [makeDomain({ domainStatus: 'AVAILABLE' })] } },
      [`DELETE ${DOMAINS_PATH}/example.com`]: { status: 204 },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/domains`);
    const customCard = await screen.findByRole('region', { name: 'example.com' });

    // Act
    await user.click(within(customCard).getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete domain' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete domain?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted example.com.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${DOMAINS_PATH}/example.com`)).toHaveLength(1);
  });

  it('should open Manage subdomains with the subdomain rows of the domain', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [DOMAINS_PATH]: { body: { domains: [makeDomain()] } } });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/domains`);
    const customCard = await screen.findByRole('region', { name: 'example.com' });

    // Act
    await user.click(within(customCard).getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage subdomains' }));

    // Assert
    const dialog = await screen.findByRole('dialog', { name: 'Manage subdomains' });
    expect(within(dialog).getByRole('textbox', { name: 'Subdomain' })).toHaveValue('www');
    await within(dialog).findByRole('option', { name: 'dev' });
    expect(within(dialog).getByLabelText('Branch')).toHaveValue('main');
  });

  it('should send the subdomains on Save and show the unsupported state on a 501', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [DOMAINS_PATH]: { body: { domains: [makeDomain()] } },
      [`PUT ${DOMAINS_PATH}/example.com`]: {
        status: 501,
        body: errorBody('UNSUPPORTED', 'UpdateDomainAssociation is not implemented'),
      },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/domains`);
    const customCard = await screen.findByRole('region', { name: 'example.com' });
    await user.click(within(customCard).getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage subdomains' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage subdomains' });
    await within(dialog).findByRole('option', { name: 'dev' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add new' }));
    const [, newPrefix] = within(dialog).getAllByRole('textbox', { name: 'Subdomain' });
    await user.type(newPrefix!, 'app');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await within(dialog).findByText('Not supported by the emulator')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${DOMAINS_PATH}/example.com`)).toEqual([
      {
        subDomains: [
          { prefix: 'www', branchName: 'main' },
          { prefix: 'app', branchName: 'main' },
        ],
        loaded: { subDomains: [{ prefix: 'www', branchName: 'main' }] },
      },
    ]);
  });

  it('should keep the edited subdomain and take over the others after a change elsewhere', async () => {
    // Arrange
    const [www] = makeDomain().subDomains;
    const elsewhere = makeDomain({
      subDomains: [
        { ...www!, branchName: 'other' },
        { ...www!, prefix: 'api', url: 'https://api.example.com' },
      ],
    });
    const fetchMock = mockApi({
      ...appRoutes(),
      ...changedElsewhere({
        read: `GET ${DOMAINS_PATH}`,
        save: `PUT ${DOMAINS_PATH}/example.com`,
        before: { domains: [makeDomain()] },
        after: { domains: [elsewhere] },
        saved: { body: { domain: elsewhere } },
      }),
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/domains`);
    const customCard = await screen.findByRole('region', { name: 'example.com' });
    await user.click(within(customCard).getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage subdomains' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage subdomains' });
    await within(dialog).findByRole('option', { name: 'dev' });
    await user.selectOptions(within(dialog).getByLabelText('Branch'), 'dev');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await within(dialog).findByText(/Saving again replaces www \(other\)\./);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated example.com.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${DOMAINS_PATH}/example.com`)).toEqual([
      {
        subDomains: [{ prefix: 'www', branchName: 'dev' }],
        loaded: { subDomains: [{ prefix: 'www', branchName: 'main' }] },
      },
      {
        subDomains: [
          { prefix: 'www', branchName: 'dev' },
          { prefix: 'api', branchName: 'main' },
        ],
        loaded: {
          subDomains: [
            { prefix: 'www', branchName: 'other' },
            { prefix: 'api', branchName: 'main' },
          ],
        },
      },
    ]);
  });

  it('should say that a subdomain comes back when it was removed elsewhere', async () => {
    // Arrange
    mockApi({
      ...appRoutes(),
      ...changedElsewhere({
        read: `GET ${DOMAINS_PATH}`,
        save: `PUT ${DOMAINS_PATH}/example.com`,
        before: { domains: [makeDomain()] },
        after: { domains: [makeDomain({ subDomains: [] })] },
        saved: { body: { domain: makeDomain() } },
      }),
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/domains`);
    const customCard = await screen.findByRole('region', { name: 'example.com' });
    await user.click(within(customCard).getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage subdomains' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage subdomains' });
    await within(dialog).findByRole('option', { name: 'dev' });
    await user.selectOptions(within(dialog).getByLabelText('Branch'), 'dev');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await within(dialog).findByText(/Saving again adds www \(dev\)\./)).toBeInTheDocument();
  });

  it('should show the error state when domains fail to load', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [DOMAINS_PATH]: { status: 500, body: {} } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/domains`);

    // Assert
    expect(await screen.findByText('Failed to load domains')).toBeInTheDocument();
  });
});

describe('AddDomainPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  function openAddDomain(): void {
    renderApp(`/amplify/apps/${APP_ID}/domains/add`);
  }

  it('should keep the check disabled until a domain is entered', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [DOMAINS_PATH]: { body: { domains: [] } } });

    // Act
    openAddDomain();

    // Assert
    const check = await screen.findByRole('button', { name: 'Check domain availability' });
    expect(check).toBeDisabled();
  });

  it('should tell what the emulator does with the records of the hosted zone', async () => {
    // Arrange
    mockApi({
      ...appRoutes(),
      [DOMAINS_PATH]: { body: { domains: [] } },
      [HOSTED_ZONES_PATH]: { body: { hostedZones: [] } },
    });

    // Act
    openAddDomain();

    // Assert
    expect(
      await screen.findByText(
        'When Route 53 has a hosted zone for the domain, the emulator writes a CNAME record for each subdomain into it, in place of a CNAME record of the same name, and deletes these records with the domain.',
      ),
    ).toBeVisible();
  });

  it('should offer each public hosted zone once, also one that a refresh finds', async () => {
    // Arrange
    let zones = [
      { name: 'example.org', isPrivate: false },
      { name: 'example.org', isPrivate: false },
      { name: 'inside.example', isPrivate: true },
    ];
    mockApi({
      ...appRoutes(),
      [DOMAINS_PATH]: { body: { domains: [] } },
      [HOSTED_ZONES_PATH]: () => ({ body: { hostedZones: zones } }),
    });
    const user = userEvent.setup();
    openAddDomain();
    const field = await screen.findByRole('combobox', { name: DOMAIN_LABEL });

    // Act
    await user.click(field);
    expect(await screen.findAllByRole('option')).toHaveLength(1);
    zones = [...zones, { name: 'example.net', isPrivate: false }];
    await user.click(screen.getByRole('button', { name: 'Refresh hosted zones' }));
    await user.click(field);
    await user.click(await screen.findByRole('option', { name: 'example.net' }));
    await user.click(screen.getByRole('button', { name: 'Check domain availability' }));

    // Assert
    expect(await screen.findByText('example.net is available.')).toBeVisible();
  });

  it('should take a typed domain when the hosted zones cannot be loaded', async () => {
    // Arrange
    mockApi({
      ...appRoutes(),
      [DOMAINS_PATH]: { body: { domains: [] } },
      [HOSTED_ZONES_PATH]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Gone.') },
    });
    const user = userEvent.setup();
    openAddDomain();
    expect(
      await screen.findByText(/The hosted zones couldn't be loaded: Gone\. Enter the domain/),
    ).toBeVisible();

    // Act
    await user.type(screen.getByRole('combobox', { name: DOMAIN_LABEL }), 'example.net');
    await user.click(screen.getByRole('button', { name: 'Check domain availability' }));

    // Assert
    expect(await screen.findByText('example.net is available.')).toBeVisible();
  });

  it('should say when the domain is already added to the app', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [DOMAINS_PATH]: { body: { domains: [makeDomain()] } } });
    const user = userEvent.setup();
    openAddDomain();

    // Act
    await user.type(await screen.findByRole('combobox', { name: DOMAIN_LABEL }), 'Example.com');
    await user.click(screen.getByRole('button', { name: 'Check domain availability' }));

    // Assert
    expect(await screen.findByText('example.com is already added to this app.')).toBeVisible();
  });

  it('should send the subdomains on the production branch and the redirect', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [DOMAINS_PATH]: { body: { domains: [] } },
      [`POST ${DOMAINS_PATH}`]: { status: 201, body: { domain: makeDomain() } },
    });
    const user = userEvent.setup();
    openAddDomain();
    await user.type(await screen.findByRole('combobox', { name: DOMAIN_LABEL }), 'example.com');
    await user.click(screen.getByRole('button', { name: 'Check domain availability' }));
    expect(await screen.findByText('example.com is available.')).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add domain' }));

    // Assert
    expect(await screen.findByText('Successfully added example.com.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DOMAINS_PATH)).toEqual([
      {
        domainName: 'example.com',
        subDomains: [
          { prefix: '', branchName: 'main' },
          { prefix: 'www', branchName: 'main' },
        ],
        redirectRootToWww: true,
      },
    ]);
  });

  it('should refuse a subdomain that appears twice', async () => {
    // Arrange
    const fetchMock = mockApi({ ...appRoutes(), [DOMAINS_PATH]: { body: { domains: [] } } });
    const user = userEvent.setup();
    openAddDomain();
    await user.type(await screen.findByRole('combobox', { name: DOMAIN_LABEL }), 'example.com');
    await user.click(screen.getByRole('button', { name: 'Check domain availability' }));
    const subdomains = await screen.findByRole('region', { name: 'Subdomains' });

    // Act
    await user.type(within(subdomains).getAllByLabelText('Subdomain')[0] as HTMLElement, 'www');
    await user.click(screen.getByRole('button', { name: 'Add domain' }));

    // Assert
    expect(within(subdomains).getAllByText('Each subdomain can appear once.')).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'POST', DOMAINS_PATH)).toEqual([]);
  });
});
