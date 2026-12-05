import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { catalogRoutes } from '../lightsail-test-data';
import { DOMAINS_API, testDomain, ZONE } from './domains-test-data';

const FILTER = 'Filter by name, location, tag, or type';

describe('DomainsPage', () => {
  it('should show the captured Create a DNS Zone section without zones', async () => {
    // Arrange
    mockApi({ ...catalogRoutes, [DOMAINS_API]: { body: { domains: [] } } });

    // Act
    renderApp('/lightsail/domains');

    // Assert
    expect(await screen.findByRole('heading', { name: 'Create a DNS Zone' })).toBeInTheDocument();
    expect(
      screen.getByText(/A DNS zone contains the domain name system \(DNS\) records/),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create DNS zone' })).toHaveAttribute(
      'href',
      '/lightsail/domains/create',
    );
    expect(screen.queryByText('Register a domain')).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: FILTER })).toBeInTheDocument();
  });

  it('should list the zones with their record counts and filter them', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...catalogRoutes,
      [DOMAINS_API]: {
        body: {
          domains: [testDomain(), testDomain({ name: 'lc-ls-dns-b.example.org', entries: [] })],
        },
      },
    });
    renderApp('/lightsail/domains');
    const table = await screen.findByRole('table', { name: 'DNS zones' });

    // Act
    await user.type(screen.getByRole('searchbox', { name: FILTER }), 'example.org');

    // Assert
    expect(within(table).getByRole('link', { name: 'lc-ls-dns-b.example.org' })).toHaveAttribute(
      'href',
      '/lightsail/domains/lc-ls-dns-b.example.org',
    );
    expect(within(table).getByText('0 records')).toBeInTheDocument();
    expect(within(table).queryByRole('link', { name: ZONE })).not.toBeInTheDocument();
    expect(screen.getAllByText('1 match').length).toBeGreaterThan(0);
  });

  it('should show an error alert with Retry', async () => {
    mockApi({
      ...catalogRoutes,
      [DOMAINS_API]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Cannot reach it') },
    });

    renderApp('/lightsail/domains');

    expect(await screen.findByText('Failed to load DNS zones')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});

describe('CreateDomainPage', () => {
  it('should create a zone with tags and open its page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...catalogRoutes,
      [DOMAINS_API]: (request) =>
        request.method === 'POST'
          ? { status: 201, body: { domain: testDomain({ entries: [] }) } }
          : { body: { domains: [] } },
      [`GET /api/lightsail/domains/${ZONE}`]: { body: { domain: testDomain({ entries: [] }) } },
    });
    renderApp('/lightsail/domains/create');

    // Act
    await user.type(
      await screen.findByRole('textbox', { name: 'Domain name' }),
      'LC-LS-DNS-A.example.com',
    );
    await user.click(screen.getByRole('button', { name: 'Create DNS zone' }));

    // Assert
    expect(await screen.findByText(`Created the DNS zone ${ZONE}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DOMAINS_API)).toEqual([
      { domainName: ZONE, tags: [] },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: ZONE })).toBeInTheDocument();
  });

  it('should refuse a name without a dot and a zone that exists', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...catalogRoutes,
      [DOMAINS_API]: { body: { domains: [testDomain()] } },
    });
    renderApp('/lightsail/domains/create');
    const input = await screen.findByRole('textbox', { name: 'Domain name' });

    // Act
    await user.type(input, 'localhost');
    await user.click(screen.getByRole('button', { name: 'Create DNS zone' }));

    // Assert
    expect(await screen.findByText(/Enter a domain name such as example.com/)).toBeInTheDocument();

    // Act
    await user.clear(input);
    await user.type(input, ZONE);

    // Assert
    expect(await screen.findByText(`A DNS zone for ${ZONE} already exists.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DOMAINS_API)).toHaveLength(0);
  });
});
