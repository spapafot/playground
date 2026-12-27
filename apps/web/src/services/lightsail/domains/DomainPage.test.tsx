import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { catalogRoutes } from '../lightsail-test-data';
import {
  ALIAS_TARGETS_API,
  domainApi,
  testAliasTargets,
  testDomain,
  testEntry,
  ZONE,
} from './domains-test-data';

const PAGE = `/lightsail/domains/${ZONE}`;
const ENTRIES_API = domainApi(ZONE, '/entries');
const A_ENTRY_API = domainApi(ZONE, `/entries/${testEntry().id}`);

function pageRoutes(extra: Parameters<typeof mockApi>[0] = {}) {
  return {
    ...catalogRoutes,
    [domainApi()]: { body: { domain: testDomain() } },
    [ALIAS_TARGETS_API]: { body: { aliasTargets: [] } },
    ...extra,
  };
}

describe('DomainPage', () => {
  it('should list the records of the zone', async () => {
    // Arrange
    mockApi(pageRoutes());

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: ZONE })).toBeInTheDocument();
    expect(await screen.findByText('DNS zone · 2 records')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'DNS records' });
    expect(within(table).getByText('A record')).toBeInTheDocument();
    expect(within(table).getByText(`www.${ZONE}`)).toBeInTheDocument();
    expect(within(table).getByText('192.0.2.10')).toBeInTheDocument();
    expect(within(table).getByText('TXT record')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tags' })).toBeInTheDocument();
  });

  it('should show the name servers apart from the records the user manages', async () => {
    // Arrange
    const entries = [
      testEntry(),
      testEntry({ id: 'ns', name: ZONE, type: 'NS', target: 'ns-156.awsdns-26.com.' }),
      testEntry({ id: 'soa', name: ZONE, type: 'SOA', target: 'ns-156.awsdns-26.com. admin 1' }),
      testEntry({ id: 'sub', name: `dev.${ZONE}`, type: 'NS', target: 'ns1.example.net' }),
    ];
    mockApi(pageRoutes({ [domainApi()]: { body: { domain: testDomain({ entries }) } } }));

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('DNS zone · 2 records')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Name servers' })).toBeInTheDocument();
    expect(screen.getByText('ns-156.awsdns-26.com')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'DNS records' });
    expect(within(table).getByText('NS record')).toBeInTheDocument();
    expect(within(table).queryByText(/awsdns/)).not.toBeInTheDocument();
  });

  it('should add an A record under the zone and refuse a value that is not an IPv4 address', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes({
        [`POST ${ENTRIES_API}`]: {
          status: 201,
          body: { entry: testEntry({ name: `api.${ZONE}` }) },
        },
      }),
    );
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Add record' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Record name' }), 'api');
    const value = within(dialog).getByRole('textbox', { name: 'Resolves to' });

    // Act
    await user.type(value, 'not-an-ip');
    await user.click(within(dialog).getByRole('button', { name: 'Add record' }));

    // Assert
    expect(within(dialog).getByText('Enter an IPv4 address such as 192.0.2.10.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', ENTRIES_API)).toHaveLength(0);

    // Act
    await user.clear(value);
    await user.type(value, '192.0.2.20');
    await user.click(within(dialog).getByRole('button', { name: 'Add record' }));

    // Assert
    expect(await screen.findByText(`Added the A record api.${ZONE}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ENTRIES_API)).toEqual([
      { name: `api.${ZONE}`, type: 'A', target: '192.0.2.20', isAlias: false },
    ]);
  });

  it('should add an alias A record that resolves to a load balancer', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes({
        [ALIAS_TARGETS_API]: { body: { aliasTargets: testAliasTargets } },
        [`POST ${ENTRIES_API}`]: { status: 201, body: { entry: testEntry() } },
      }),
    );
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Add record' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByRole('textbox', { name: 'Record name' }), 'lb');
    await user.click(within(dialog).getByRole('radio', { name: /A Lightsail resource/ }));
    await user.click(within(dialog).getByRole('button', { name: /Resource/ }));
    await user.click(await screen.findByRole('option', { name: /lc-ls-dns-lb/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Add record' }));

    // Assert
    await screen.findByText(`Added the A record lb.${ZONE}.`);
    expect(getRequestBodies(fetchMock, 'POST', ENTRIES_API)).toEqual([
      {
        name: `lb.${ZONE}`,
        type: 'A',
        target: 'lc-ls-dns-lb-1a2b.us-east-1.lb.lightsail.local',
        isAlias: true,
      },
    ]);
  });

  it('should add an alias AAAA record that resolves to a container service', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes({
        [ALIAS_TARGETS_API]: { body: { aliasTargets: testAliasTargets } },
        [`POST ${ENTRIES_API}`]: { status: 201, body: { entry: testEntry() } },
      }),
    );
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Add record' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Record type/ }));
    await user.click(await screen.findByRole('option', { name: /^AAAA record/ }));

    // Act
    await user.click(await within(dialog).findByRole('radio', { name: /A Lightsail resource/ }));
    await user.click(within(dialog).getByRole('button', { name: /^Resource/ }));
    await user.click(await screen.findByRole('option', { name: /lc-ls-dns-api/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Add record' }));

    // Assert
    await screen.findByText(`Added the AAAA record ${ZONE}.`);
    expect(getRequestBodies(fetchMock, 'POST', ENTRIES_API)).toEqual([
      {
        name: ZONE,
        type: 'AAAA',
        target: '127.0.0.1:9297/lightsail-container-service/us-east-1/lc-ls-dns-api/1a2b',
        isAlias: true,
      },
    ]);
  });

  it('should build an MX value from its priority and mail server', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes({ [`POST ${ENTRIES_API}`]: { status: 201, body: { entry: testEntry() } } }),
    );
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Add record' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.click(within(dialog).getByRole('button', { name: /Record type/ }));
    await user.click(await screen.findByRole('option', { name: /MX record/ }));
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Mail server' }),
      'mail.example.com',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Add record' }));

    // Assert
    await screen.findByText(`Added the MX record ${ZONE}.`);
    expect(getRequestBodies(fetchMock, 'POST', ENTRIES_API)).toEqual([
      { name: ZONE, type: 'MX', target: '10 mail.example.com', isAlias: false },
    ]);
  });

  it('should edit a record by id and keep its type', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes({ [`PUT ${A_ENTRY_API}`]: { status: 204 } }));
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: `Edit A record www.${ZONE}` }));
    const dialog = await screen.findByRole('dialog');
    const value = within(dialog).getByRole('textbox', { name: 'Resolves to' });

    // Act
    await user.clear(value);
    await user.type(value, '192.0.2.30');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(`Saved the A record www.${ZONE}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', A_ENTRY_API)).toEqual([
      {
        name: `www.${ZONE}`,
        type: 'A',
        target: '192.0.2.30',
        isAlias: false,
        loaded: testEntry(),
      },
    ]);
  });

  it('should save the record as the form shows it after somebody else renamed it', async () => {
    // Arrange
    const user = userEvent.setup();
    const renamed = testEntry({ name: `web.${ZONE}` });
    const fetchMock = mockApi(
      pageRoutes(
        changedElsewhere({
          read: domainApi(),
          save: `PUT ${A_ENTRY_API}`,
          before: { domain: testDomain() },
          after: { domain: testDomain({ entries: [renamed] }) },
        }),
      ),
    );
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: `Edit A record www.${ZONE}` }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit record' });
    const value = within(dialog).getByRole('textbox', { name: 'Resolves to' });
    await user.clear(value);
    await user.type(value, '192.0.2.30');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await within(dialog).findByText('The record changed since you opened this page'),
    ).toBeVisible();
    expect(value).toHaveValue('192.0.2.30');
    expect(within(dialog).getByRole('textbox', { name: 'Record name' })).toHaveValue('www');
    expect(
      within(dialog).getByText(
        `Nothing was saved. What you entered is still here. Saving again replaces the stored record: web.${ZONE} resolves to ${renamed.target}.`,
      ),
    ).toBeVisible();

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(`Saved the A record www.${ZONE}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', A_ENTRY_API)[1]).toEqual({
      name: `www.${ZONE}`,
      type: 'A',
      target: '192.0.2.30',
      isAlias: false,
      loaded: renamed,
    });
  });

  it('should rename a record whose stored value the form would refuse', async () => {
    // Arrange
    const user = userEvent.setup();
    const stored = testEntry({ target: 'not-an-ip' });
    const fetchMock = mockApi(
      pageRoutes({
        [domainApi()]: { body: { domain: testDomain({ entries: [stored] }) } },
        [`PUT ${A_ENTRY_API}`]: { status: 204 },
      }),
    );
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: `Edit A record www.${ZONE}` }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit record' });

    // Act
    await user.type(within(dialog).getByRole('textbox', { name: 'Record name' }), '2');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(`Saved the A record www2.${ZONE}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', A_ENTRY_API)).toEqual([
      { name: `www2.${ZONE}`, type: 'A', target: 'not-an-ip', isAlias: false, loaded: stored },
    ]);
  });

  it('should close the record without a request when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes());
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: `Edit A record www.${ZONE}` }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit record' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit record' })).toBeNull());
    expect(getRequestBodies(fetchMock, 'PUT', A_ENTRY_API)).toEqual([]);
  });

  it('should delete a record after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes({ [`DELETE ${A_ENTRY_API}`]: { status: 204 } }));
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: `Delete A record www.${ZONE}` }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Deleted the A record www.${ZONE}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', A_ENTRY_API)).toHaveLength(1);
  });

  it('should delete the zone from the Delete tab and return to Domains & DNS', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes({
        [`DELETE ${domainApi()}`]: { status: 204 },
        '/api/lightsail/domains': { body: { domains: [] } },
      }),
    );
    renderApp(`${PAGE}?tab=delete`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Delete DNS zone' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
    );

    // Assert
    expect(await screen.findByText(`Deleted the DNS zone ${ZONE}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', domainApi())).toHaveLength(1);
    expect(await screen.findByRole('heading', { name: 'Create a DNS Zone' })).toBeInTheDocument();
  });

  it('should show the not-found state for a missing zone', async () => {
    mockApi(
      pageRoutes({
        [domainApi()]: { status: 404, body: errorBody('NotFoundException', 'Missing') },
      }),
    );

    renderApp(PAGE);

    expect(await screen.findByText('DNS zone not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Domains & DNS' })).toBeInTheDocument();
  });
});
