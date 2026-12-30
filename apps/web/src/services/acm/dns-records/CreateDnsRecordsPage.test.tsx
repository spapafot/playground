import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { certificateUrl, createCertificateDetail, FIRST_ID } from '../acm-test-data';
import type { CertificateDetail, DomainValidation } from '../acm-types';

const PAGE_PATH = `/acm/certificates/${FIRST_ID}/create-dns-records`;
const DETAIL_URL = certificateUrl(FIRST_ID);
const DOMAINS_URL = certificateUrl(FIRST_ID, '/domains');
const RECORDS_URL = certificateUrl(FIRST_ID, '/dns-records');
const ZONE = { id: 'Z1', name: 'example.net' };
const CHILD_ZONE = { id: 'Z2', name: 'shop.example.net' };

function validation(
  domainName: string,
  overrides: Partial<DomainValidation> = {},
): DomainValidation {
  return {
    domainName,
    status: 'PENDING_VALIDATION',
    renewalStatus: null,
    record: { name: `_a.${domainName}.`, type: 'CNAME', value: '_b.validations.example.' },
    ...overrides,
  };
}

const CERTIFICATE = createCertificateDetail({
  status: 'PENDING_VALIDATION',
  domainValidations: [
    validation('www.example.net'),
    validation('*.example.net'),
    validation('done.example.net', { status: 'SUCCESS' }),
    validation('www.example.org'),
  ],
});

const FAILED: CertificateDetail = {
  ...CERTIFICATE,
  status: 'FAILED',
  failureReason: 'ADDITIONAL_VERIFICATION_REQUIRED',
};

type Routes = Parameters<typeof mockApi>[0];

/** The answer about the zones of these domains, in place of the usual one. */
function domainsRoute(
  domains: ReadonlyArray<{
    domainName: string;
    hostedZones: Array<typeof ZONE>;
    unaskedZones: Array<typeof ZONE>;
  }>,
): Routes {
  return { [`GET ${DOMAINS_URL}`]: { body: { domains } } };
}

function mockPage(routes: Routes = {}, certificate: CertificateDetail = CERTIFICATE) {
  return mockApi({
    [`GET ${DETAIL_URL}`]: { body: { certificate } },
    [`GET ${DOMAINS_URL}`]: {
      body: {
        domains: certificate.domainValidations.map(({ domainName }) => ({
          domainName,
          hostedZones: domainName.endsWith('example.net') ? [ZONE] : [],
          unaskedZones: [],
        })),
      },
    },
    [`POST ${RECORDS_URL}`]: { status: 201, body: { hostedZones: [ZONE] } },
    ...routes,
  });
}

async function findTable(): Promise<HTMLElement> {
  return screen.findByRole('grid', { name: 'Create DNS records in Amazon Route 53' });
}

function rowNames(table: HTMLElement): string[] {
  return within(table)
    .queryAllByRole('checkbox', { name: /^Select (?!all)/ })
    .map(
      (checkbox) =>
        checkbox.getAttribute('aria-label') ?? checkbox.closest('label')?.textContent ?? '',
    );
}

async function create(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Create records' }));
}

describe('CreateDnsRecordsPage', () => {
  it('should create the records of the waiting domains, which are selected at first', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage();
    renderApp(PAGE_PATH);
    const table = await findTable();
    expect(
      screen.getByRole('heading', { level: 1, name: /^Create DNS records in Amazon Route 53/ }),
    ).toHaveTextContent('(2/4)');
    expect(screen.getAllByText('2 matches')).not.toHaveLength(0);
    expect(within(table).getByText('www.example.net')).toBeVisible();
    expect(within(table).queryByText('done.example.net')).toBeNull();
    expect(within(table).queryByText('www.example.org')).toBeNull();
    expect(document.title).toBe(
      `Create DNS records | ${FIRST_ID} | Certificate Manager | us-east-1`,
    );

    // Act
    await create(user);

    // Assert
    expect(
      await screen.findByText(
        `Successfully created DNS records in Amazon Route 53 for certificate with ID ${FIRST_ID}.`,
      ),
    ).toBeVisible();
    expect(await screen.findByRole('heading', { level: 1, name: FIRST_ID })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toEqual([
      { domainNames: ['www.example.net', '*.example.net'] },
    ]);
  });

  it('should leave out a domain that the user takes out of the selection', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage();
    renderApp(PAGE_PATH);
    const table = await findTable();

    // Act
    await user.click(within(table).getByRole('checkbox', { name: 'Select *.example.net' }));
    await create(user);

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toEqual([
        { domainNames: ['www.example.net'] },
      ]),
    );
  });

  it('should show every domain without the filters, and select only those in Route 53', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPage();
    renderApp(PAGE_PATH);
    const table = await findTable();

    // Act
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    // Assert
    expect(await within(table).findByText('done.example.net')).toBeVisible();
    expect(rowNames(table)).toHaveLength(4);
    const missing = within(table).getByRole('checkbox', { name: /^Select www\.example\.org/ });
    expect(missing).toBeDisabled();
    expect(within(table).getByText('No')).toBeVisible();
  });

  it('should lead to a new hosted zone when Route 53 has none of the domains', async () => {
    // Arrange
    mockPage({
      [`GET ${DOMAINS_URL}`]: {
        body: { domains: [{ domainName: 'www.example.org', hostedZones: [], unaskedZones: [] }] },
      },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('No domain of this certificate is in Route 53')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create hosted zone' })).toHaveAttribute(
      'href',
      '/route53/hosted-zones/create',
    );
    expect(screen.getByRole('button', { name: 'Create records' })).toBeDisabled();
  });

  it.each([
    {
      title: 'every domain is in Route 53',
      domainNames: ['www.example.net'],
      advice: /Request a new certificate now that the hosted zone is there\./,
      hasZoneLink: false,
    },
    {
      title: 'a domain is missing in Route 53',
      domainNames: ['www.example.net', 'www.example.org'],
      advice: /Request a new certificate once every domain has a hosted zone\./,
      hasZoneLink: false,
    },
    {
      title: 'no domain is in Route 53',
      domainNames: ['www.example.org'],
      advice: /Request a new certificate once every domain has a hosted zone\./,
      hasZoneLink: true,
    },
  ])('should advise after a failed request when $title', async (testCase) => {
    // Arrange
    mockPage({}, { ...FAILED, domainValidations: testCase.domainNames.map((n) => validation(n)) });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText("Records don't change a failed request")).toBeVisible();
    expect(screen.getByText(testCase.advice)).toBeVisible();
    expect(screen.queryAllByRole('link', { name: 'Create hosted zone' })).toHaveLength(
      testCase.hasZoneLink ? 1 : 0,
    );
  });

  it('should name the more specific hosted zone that ACM does not ask, once', async () => {
    // Arrange
    mockPage(
      domainsRoute(
        ['www.example.net', '*.example.net'].map((domainName) => ({
          domainName,
          hostedZones: [ZONE],
          unaskedZones: [CHILD_ZONE],
        })),
      ),
    );

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText("ACM doesn't ask every hosted zone")).toBeVisible();
    expect(
      screen.getByText(
        'The records go to example.net, not to shop.example.net: example.net has no NS record with the name servers of shop.example.net.',
      ),
    ).toBeVisible();
  });

  it('should not offer a domain that an NS record gives to other name servers', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPage(
      domainsRoute([
        { domainName: 'www.example.net', hostedZones: [], unaskedZones: [ZONE, CHILD_ZONE] },
      ]),
      { ...CERTIFICATE, domainValidations: [validation('www.example.net')] },
    );

    // Act
    renderApp(PAGE_PATH);
    const table = await findTable();
    const [clearFilters] = screen.getAllByRole('button', { name: 'Clear filters' });
    await user.click(clearFilters!);

    // Assert
    expect(
      screen.getByText(
        'www.example.net: an NS record sends it to name servers outside of Route 53, so ACM asks none of its hosted zones (example.net, shop.example.net).',
      ),
    ).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Create hosted zone' })).toBeNull();
    expect(
      await within(table).findByRole('checkbox', { name: /^Select www\.example\.net/ }),
    ).toBeDisabled();
  });

  it('should tell next to the button how many domains get records, also hidden ones', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage();
    renderApp(PAGE_PATH);
    await findTable();
    expect(screen.getByText('2 domains selected')).toBeVisible();

    // Act
    await user.type(screen.getByRole('combobox', { name: 'Search domains' }), 'www');
    await user.click(await screen.findByRole('option', { name: 'Use: "www"' }));

    // Assert
    expect(
      await screen.findByText('2 domains selected. The filter hides 1 of them.'),
    ).toBeVisible();
    await create(user);
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toEqual([
        { domainNames: ['www.example.net', '*.example.net'] },
      ]),
    );
  });

  it('should stay on the page with the reason when Route 53 refuses the records', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPage({
      [`POST ${RECORDS_URL}`]: { status: 400, body: errorBody('InvalidInput', 'Not this one.') },
    });
    renderApp(PAGE_PATH);
    await findTable();

    // Act
    await create(user);

    // Assert
    expect(await screen.findByText('Failed to create the DNS records')).toBeVisible();
    expect(screen.getByText(/Not this one\./)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Create records' })).toBeEnabled();
  });

  it('should load again after the domains could not be read', async () => {
    // Arrange
    const user = userEvent.setup();
    let attempts = 0;
    mockPage({
      [`GET ${DOMAINS_URL}`]: () => {
        attempts += 1;
        return attempts === 1
          ? { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Gone.') }
          : {
              body: {
                domains: [{ domainName: 'www.example.net', hostedZones: [ZONE], unaskedZones: [] }],
              },
            };
      },
    });
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Retry' }));

    // Assert
    expect(await findTable()).toBeVisible();
  });

  it('should tell that the certificate does not exist', async () => {
    // Arrange
    mockPage({
      [`GET ${DETAIL_URL}`]: { status: 404, body: errorBody('NOT_FOUND', 'No such certificate') },
      [`GET ${DOMAINS_URL}`]: { status: 404, body: errorBody('NOT_FOUND', 'No such certificate') },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('Certificate not found')).toBeVisible();
  });
});
