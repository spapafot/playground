import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { EMPTY_DHCP_DRAFT, validateDhcpOptionSet } from './dhcp-option-set-form';
import { createDhcpOptionSet } from './dhcp-option-set-test-data';

const SETS_API = '/api/vpc/dhcp-option-sets';
const SET_ID = 'dopt-0aaa';
const LIST_PATH = '/vpc/dhcp-option-sets';

describe('DHCP option sets list', () => {
  it('should delete a set and keep the message after its row is gone', async () => {
    // Arrange
    const user = userEvent.setup();
    let optionSets = [createDhcpOptionSet()];
    mockApi({
      '/api/services': lateRoute({ body: { services: [] } }),
      [SETS_API]: () => ({ body: { dhcpOptionSets: optionSets } }),
      [`DELETE ${SETS_API}/${SET_ID}`]: () => {
        optionSets = [];
        return { status: 204 };
      },
    });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${SET_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete DHCP option set' }));
    await user.type(await screen.findByRole('textbox', { name: /delete/i }), 'delete');
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`DHCP option set ${SET_ID} was deleted.`)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('example.com')).not.toBeInTheDocument());
  });
});

describe('DHCP option set details', () => {
  it('should show every option and "-" for the ones the set does not have', async () => {
    // Arrange
    mockApi({
      [`${SETS_API}/${SET_ID}`]: {
        body: { dhcpOptionSet: createDhcpOptionSet({ ipv6PreferredLeaseTime: 300 }) },
      },
    });

    // Act
    renderApp(`${LIST_PATH}/${SET_ID}`);

    // Assert
    expect(await screen.findByText('10.0.0.2, AmazonProvidedDNS')).toBeInTheDocument();
    expect(screen.getByText('300 seconds')).toBeInTheDocument();
    expect(screen.getAllByText('-').length).toBeGreaterThanOrEqual(3);
  });

  it('should say when the set does not exist', async () => {
    // Arrange
    mockApi({
      [`${SETS_API}/${SET_ID}`]: {
        status: 404,
        body: errorBody('InvalidDhcpOptionID.NotFound', 'not found'),
      },
    });

    // Act
    renderApp(`${LIST_PATH}/${SET_ID}`);

    // Assert
    expect(await screen.findByText(/DHCP option set.*not found/i)).toBeInTheDocument();
  });
});

describe('Create DHCP option set', () => {
  it('should ask for one option, then send what was entered', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${SETS_API}`]: { status: 201, body: { dhcpOptionSet: createDhcpOptionSet() } },
      [`${SETS_API}/${SET_ID}`]: { body: { dhcpOptionSet: createDhcpOptionSet() } },
    });
    renderApp(`${LIST_PATH}/create`);
    const submit = await screen.findByRole('button', { name: 'Create DHCP option set' });

    // Act
    await user.click(submit);
    const noOptionError = await screen.findByText('Enter at least one DHCP option.');
    const requestsWithoutOption = getRequestBodies(fetchMock, 'POST', SETS_API).length;
    await user.type(screen.getByRole('textbox', { name: 'Domain name' }), 'example.com');
    await user.type(
      screen.getByRole('textbox', { name: 'Domain name servers' }),
      '10.0.0.2, AmazonProvidedDNS',
    );
    await user.click(screen.getByRole('button', { name: /^NetBIOS node type/ }));
    await user.click(await screen.findByRole('option', { name: '2 - Point-to-point' }));
    await user.click(submit);

    // Assert
    expect(noOptionError).not.toBeInTheDocument();
    expect(requestsWithoutOption).toBe(0);
    expect(await screen.findByText(`DHCP option set ${SET_ID} was created.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SETS_API)).toEqual([
      {
        domainName: 'example.com',
        domainNameServers: ['10.0.0.2', 'AmazonProvidedDNS'],
        ntpServers: [],
        netbiosNameServers: [],
        netbiosNodeType: 2,
        tags: [],
      },
    ]);
  });
});

describe('validateDhcpOptionSet', () => {
  it.each([
    ['domainName', 'a b.com', 'Enter a domain name such as example.com.'],
    ['domainNameServers', 'dns.example.com', /"dns.example.com" is not an IP address/],
    ['domainNameServers', '1.1.1.1,1.1.1.2,1.1.1.3,1.1.1.4,1.1.1.5', 'Enter up to 4 servers.'],
    ['ntpServers', '10.0.0.300', /"10.0.0.300" is not an IP address/],
    ['netbiosNameServers', '2001:db8::1', /is not an IPv4 address/],
    ['ipv6PreferredLeaseTime', '139', /from 140 to 2147483647/],
  ] as const)('should refuse the %s "%s"', (key, value, message) => {
    expect(validateDhcpOptionSet({ ...EMPTY_DHCP_DRAFT, [key]: value })[key]).toMatch(message);
  });

  it('should accept IPv6 addresses and AmazonProvidedDNS', () => {
    // Act
    const errors = validateDhcpOptionSet({
      ...EMPTY_DHCP_DRAFT,
      domainNameServers: 'AmazonProvidedDNS, 2001:db8::1',
      ntpServers: '169.254.169.123',
      ipv6PreferredLeaseTime: '140',
    });

    // Assert
    expect(Object.values(errors).filter(Boolean)).toEqual([]);
  });
});
