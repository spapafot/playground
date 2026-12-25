import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { dismissAmplifyToast, resetNavbarState } from '../ui';
import { APP_ID, appPath, appRoutes } from './hosting-test-fixtures';
import type { Firewall, FirewallSettings } from './hosting-types';

const FIREWALL_PATH = appPath('/firewall');
const WEB_ACLS_PATH = appPath('/web-acls');

const NO_SETTINGS: FirewallSettings = {
  amplifyRecommended: false,
  restrictDefaultDomain: false,
  ipProtection: null,
  countryProtection: null,
};

const NO_FIREWALL: Firewall = {
  webAcl: null,
  wafStatus: null,
  statusReason: null,
  settings: NO_SETTINGS,
  rules: [],
};

const ENABLED_FIREWALL: Firewall = {
  webAcl: {
    name: 'lc-amp-acl',
    id: 'acl-1',
    arn: 'arn:aws:wafv2:us-east-1:000000000000:global/webacl/lc-amp-acl/acl-1',
    managedByPlayground: true,
  },
  wafStatus: 'ASSOCIATION_SUCCESS',
  statusReason: null,
  settings: {
    amplifyRecommended: true,
    restrictDefaultDomain: false,
    ipProtection: { action: 'BLOCK', addresses: ['192.0.2.0/24'] },
    countryProtection: null,
  },
  rules: [],
};

describe('FirewallPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should offer Add firewall when the app has none', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [FIREWALL_PATH]: { body: { firewall: NO_FIREWALL } } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/firewall`);

    // Assert
    const card = await screen.findByRole('region', { name: 'Firewall protections' });
    expect(await within(card).findByText('Not enabled')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Add firewall' })).toBeInTheDocument();
  });

  it('should show the status and settings of an associated web ACL', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [FIREWALL_PATH]: { body: { firewall: ENABLED_FIREWALL } } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/firewall`);

    // Assert
    const card = await screen.findByRole('region', { name: 'Firewall protections' });
    expect(await within(card).findByText('lc-amp-acl')).toBeInTheDocument();
    expect(within(card).getAllByText('Enabled').length).toBeGreaterThan(0);
    expect(within(card).getByText(/192\.0\.2\.0\/24/)).toBeInTheDocument();
  });

  it('should name the rules that block nothing', async () => {
    const rule = { priority: 0, managedRuleGroup: null, isOwnRule: true };
    mockApi({
      ...appRoutes(),
      [FIREWALL_PATH]: {
        body: {
          firewall: {
            ...ENABLED_FIREWALL,
            rules: [
              { ...rule, name: 'CountryProtection', action: 'Count' },
              { ...rule, name: 'IpAddressProtection', action: 'Allow' },
              { ...rule, name: 'office', action: 'Allow', isOwnRule: false },
              { ...rule, name: 'RestrictAmplifyAppDomain', action: 'Block' },
            ],
          },
        },
      },
    });

    renderApp(`/amplify/apps/${APP_ID}/firewall`);

    expect(
      await screen.findByText(
        'These rules of the web ACL block nothing, because their action is not Block: ' +
          'CountryProtection (Count), IpAddressProtection (Allow).',
      ),
    ).toBeInTheDocument();
  });

  it('should remove the firewall after confirming', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [FIREWALL_PATH]: { body: { firewall: ENABLED_FIREWALL } },
      [`DELETE ${FIREWALL_PATH}`]: { status: 204 },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/firewall`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Remove firewall' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove firewall?' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    // Assert
    expect(await screen.findByText('Successfully removed firewall.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', FIREWALL_PATH)).toHaveLength(1);
  });

  it('should show the error state when the firewall fails to load', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [FIREWALL_PATH]: { status: 500, body: {} } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/firewall`);

    // Assert
    expect(await screen.findByText('Failed to load the firewall')).toBeInTheDocument();
  });
});

describe('AddFirewallPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  async function openAddFirewall(): Promise<void> {
    renderApp(`/amplify/apps/${APP_ID}/firewall/add`);
    await screen.findByRole('radio', { name: /Create new/ });
  }

  it('should send the recommended rules and an IP block list', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [FIREWALL_PATH]: { body: { firewall: NO_FIREWALL } },
      [`POST ${FIREWALL_PATH}`]: { status: 201, body: { firewall: ENABLED_FIREWALL } },
    });
    const user = userEvent.setup();
    await openAddFirewall();

    // Act
    await user.click(screen.getByRole('switch', { name: 'Enable IP address protection' }));
    const addresses = within(screen.getByRole('region', { name: 'IP addresses' }));
    await user.click(addresses.getByRole('radio', { name: 'Block' }));
    await user.type(addresses.getByLabelText('IP addresses'), '192.0.2.0/24\n2001:db8::/32');
    await user.click(screen.getByRole('button', { name: 'Add firewall' }));

    // Assert
    expect(await screen.findByText('Successfully added firewall.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', FIREWALL_PATH)).toEqual([
      {
        source: 'NEW',
        amplifyRecommended: true,
        restrictDefaultDomain: false,
        ipProtection: { action: 'BLOCK', addresses: ['192.0.2.0/24', '2001:db8::/32'] },
        countryProtection: null,
        loaded: { webAclArn: null, settings: NO_SETTINGS },
      },
    ]);
  });

  it('should send only the edited protection, and name what a second save replaces', async () => {
    // Arrange: country protection was turned on, and the IP list was changed
    const elsewhere: Firewall = {
      ...ENABLED_FIREWALL,
      settings: {
        ...ENABLED_FIREWALL.settings,
        ipProtection: { action: 'ALLOW', addresses: ['203.0.113.0/24'] },
        countryProtection: { action: 'BLOCK', countryCodes: ['KP'] },
      },
    };
    const fetchMock = mockApi({
      ...appRoutes(),
      ...changedElsewhere({
        read: `GET ${FIREWALL_PATH}`,
        save: `PUT ${FIREWALL_PATH}`,
        before: { firewall: ENABLED_FIREWALL },
        after: { firewall: elsewhere },
        saved: { body: { firewall: elsewhere } },
      }),
    });
    const user = userEvent.setup();
    await openAddFirewall();
    const addresses = screen.getByRole('textbox', { name: 'IP addresses' });
    await user.type(addresses, '\n198.51.100.0/24');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const warning = await screen.findByText(/Saving again replaces these/);

    // Assert
    expect(warning).toHaveTextContent('IP address protection: Enabled - Allow 203.0.113.0/24');
    expect(warning).not.toHaveTextContent('Country protection');
    expect(addresses).toHaveValue('192.0.2.0/24\n198.51.100.0/24');
    expect(screen.getByRole('switch', { name: 'Enable country protection' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Successfully updated firewall.')).toBeInTheDocument();
    const ipProtection = { action: 'BLOCK', addresses: ['192.0.2.0/24', '198.51.100.0/24'] };
    const webAclArn = ENABLED_FIREWALL.webAcl?.arn;
    expect(getRequestBodies(fetchMock, 'PUT', FIREWALL_PATH)).toEqual([
      {
        source: 'NEW',
        ipProtection,
        loaded: { webAclArn, settings: ENABLED_FIREWALL.settings },
      },
      { source: 'NEW', ipProtection, loaded: { webAclArn, settings: elsewhere.settings } },
    ]);
  });

  it('should refuse an address that is not a CIDR range', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [FIREWALL_PATH]: { body: { firewall: NO_FIREWALL } },
    });
    const user = userEvent.setup();
    await openAddFirewall();

    // Act
    await user.click(screen.getByRole('switch', { name: 'Enable IP address protection' }));
    const addresses = within(screen.getByRole('region', { name: 'IP addresses' }));
    await user.type(addresses.getByRole('textbox', { name: 'IP addresses' }), 'not-an-ip');
    await user.click(screen.getByRole('button', { name: 'Add firewall' }));

    // Assert
    expect(
      screen.getByText('not-an-ip is not an IPv4 or IPv6 CIDR, such as 192.0.2.0/24.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', FIREWALL_PATH)).toEqual([]);
  });

  it('should require a country when country protection is on', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [FIREWALL_PATH]: { body: { firewall: NO_FIREWALL } } });
    const user = userEvent.setup();
    await openAddFirewall();

    // Act
    await user.click(screen.getByRole('switch', { name: 'Enable country protection' }));
    await user.click(screen.getByRole('button', { name: 'Add firewall' }));

    // Assert
    expect(screen.getByText('Choose at least one country.')).toBeInTheDocument();
  });

  it('should attach an existing web ACL', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [FIREWALL_PATH]: { body: { firewall: NO_FIREWALL } },
      [WEB_ACLS_PATH]: {
        body: {
          webAcls: [
            {
              name: 'shared-acl',
              id: 'acl-2',
              arn: 'arn:aws:wafv2:us-east-1:000000000000:global/webacl/shared-acl/acl-2',
              description: null,
            },
          ],
        },
      },
      [`POST ${FIREWALL_PATH}`]: { status: 201, body: { firewall: ENABLED_FIREWALL } },
    });
    const user = userEvent.setup();
    await openAddFirewall();

    // Act
    await user.click(screen.getByRole('radio', { name: /Use existing WAF configuration/ }));
    const select = screen.getByLabelText('Web ACL');
    await screen.findByRole('option', { name: 'shared-acl' });
    await user.selectOptions(select, 'shared-acl');
    await user.click(screen.getByRole('button', { name: 'Add firewall' }));

    // Assert
    await screen.findByText('Successfully added firewall.');
    expect(getRequestBodies(fetchMock, 'POST', FIREWALL_PATH)).toEqual([
      {
        source: 'EXISTING',
        webAclArn: 'arn:aws:wafv2:us-east-1:000000000000:global/webacl/shared-acl/acl-2',
        loaded: { webAclArn: null, settings: NO_SETTINGS },
      },
    ]);
  });

  it('should show the API error when saving fails', async () => {
    // Arrange
    mockApi({
      ...appRoutes(),
      [FIREWALL_PATH]: { body: { firewall: NO_FIREWALL } },
      [`POST ${FIREWALL_PATH}`]: {
        status: 409,
        body: errorBody('CONFLICT', 'The app already has a web ACL.'),
      },
    });
    const user = userEvent.setup();
    await openAddFirewall();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add firewall' }));

    // Assert
    expect(await screen.findByText('The app already has a web ACL.')).toBeInTheDocument();
  });
});
