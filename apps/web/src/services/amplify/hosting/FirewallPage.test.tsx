import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { dismissAmplifyToast, resetNavbarState } from '../ui';
import { APP_ID, appPath, appRoutes } from './hosting-test-fixtures';
import type { Firewall, FirewallRule, FirewallSettings } from './hosting-types';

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
  keptWebAcl: null,
};

const ENABLED_FIREWALL: Firewall = {
  webAcl: {
    name: 'lc-amp-acl',
    id: 'acl-1',
    arn: 'arn:aws:wafv2:us-east-1:000000000000:global/webacl/lc-amp-acl/acl-1',
    managedByPlayground: true,
    isUsedByOtherApps: false,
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
  keptWebAcl: null,
};

const BLOCKED_GERMANY: FirewallSettings = {
  ...NO_SETTINGS,
  countryProtection: { action: 'BLOCK', countryCodes: ['DE'] },
};
const ALLOWS_GERMANY =
  'These rules allow requests before the protections can block them, so what they match gets ' +
  'through: allow-germany.';

/** A rule that blocks and that somebody else added, unless told otherwise. */
function createRule(overrides: Partial<FirewallRule>): FirewallRule {
  return {
    name: 'rule',
    priority: 0,
    action: 'Block',
    managedRuleGroup: null,
    protection: null,
    isChanged: false,
    fingerprint: 'f1',
    ...overrides,
  };
}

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
    expect(await within(card).findByRole('link', { name: 'lc-amp-acl' })).toHaveAttribute(
      'href',
      '/waf/web-acls?webAcl=global%2Flc-amp-acl%2Facl-1',
    );
    expect(within(card).getAllByText('Enabled').length).toBeGreaterThan(0);
    expect(within(card).getByText(/192\.0\.2\.0\/24/)).toBeInTheDocument();
  });

  it('should list the rules of somebody else and warn about those that let requests through', async () => {
    // Arrange
    const firewall: Firewall = {
      ...ENABLED_FIREWALL,
      settings: BLOCKED_GERMANY,
      rules: [
        createRule({ name: 'office', priority: 9, action: 'Allow' }),
        createRule({ name: 'allow-germany', priority: 0, action: 'Allow' }),
        createRule({ name: 'test', priority: 2, action: 'Count', managedRuleGroup: 'AWS/Common' }),
        createRule({ name: 'CountryProtection', priority: 5, protection: 'countryProtection' }),
      ],
    };
    mockApi({ ...appRoutes(), [FIREWALL_PATH]: { body: { firewall } } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/firewall`);

    // Assert
    expect(
      await screen.findByText('allow-germany (Allow), test (Count, AWS/Common), office (Allow)'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enabled - Block Germany')).toBeInTheDocument();
    expect(
      screen.getByText('These rules only count requests and block nothing: test.'),
    ).toBeInTheDocument();
    expect(screen.getByText(ALLOWS_GERMANY)).toBeInTheDocument();
  });

  it('should not warn about an Allow rule that comes after the protections', async () => {
    // Arrange
    const firewall: Firewall = {
      ...ENABLED_FIREWALL,
      settings: BLOCKED_GERMANY,
      rules: [
        createRule({ name: 'CountryProtection', priority: 5, protection: 'countryProtection' }),
        createRule({ name: 'office', priority: 9, action: 'Allow' }),
      ],
    };
    mockApi({ ...appRoutes(), [FIREWALL_PATH]: { body: { firewall } } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/firewall`);

    // Assert
    expect(await screen.findByText('office (Allow)')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('should name the rules of its own that somebody changed', async () => {
    // Arrange
    const changed = { isChanged: true, protection: 'amplifyRecommended' as const, action: null };
    const firewall: Firewall = {
      ...ENABLED_FIREWALL,
      settings: NO_SETTINGS,
      rules: [
        createRule({ ...changed, name: 'AWS-Common' }),
        createRule({ ...changed, name: 'AWS-BadInputs', action: 'Count' }),
        createRule({ ...changed, name: 'AWS-IpReputation', isChanged: false }),
      ],
    };
    mockApi({ ...appRoutes(), [FIREWALL_PATH]: { body: { firewall } } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/firewall`);

    // Assert
    expect(
      await screen.findByText(
        'Somebody changed these rules in AWS WAF, so their protections are not enabled: ' +
          'AWS-Common (other settings), AWS-BadInputs (Count).',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Only these rules of the Amplify-recommended protection are in place: AWS-IpReputation.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Other rules of the web ACL')).toBeNull();
  });

  describe('when the web ACL is one that Playground does not manage', () => {
    const webAcl = { ...ENABLED_FIREWALL.webAcl!, name: 'shared', managedByPlayground: false };
    const PROTECTION_LABELS = [
      'Amplify-recommended Firewall protection',
      'Restrict access to amplifyapp.com',
      'IP address protection',
      'Country protection',
    ];

    async function openFirewall(rules: FirewallRule[], settings = NO_SETTINGS): Promise<void> {
      const firewall: Firewall = { ...ENABLED_FIREWALL, webAcl, settings, rules };
      mockApi({ ...appRoutes(), [FIREWALL_PATH]: { body: { firewall } } });
      renderApp(`/amplify/apps/${APP_ID}/firewall`);
      await screen.findByText(/^shared/);
    }

    it('should show its rules and no protection as "Not enabled"', async () => {
      // Act
      await openFirewall([
        createRule({ name: 'block-bots', priority: 1 }),
        createRule({
          name: 'CountryProtection',
          priority: 0,
          action: 'Count',
          protection: 'countryProtection',
          isChanged: true,
        }),
      ]);

      // Assert
      expect(screen.getByText('Rules of the web ACL')).toBeInTheDocument();
      expect(screen.getByText('CountryProtection (Count), block-bots (Block)')).toBeInTheDocument();
      for (const label of PROTECTION_LABELS) expect(screen.queryByText(label)).toBeNull();
      expect(screen.queryByText('Not enabled')).toBeNull();
      expect(screen.queryByText(/so their protections are not enabled/)).toBeNull();
      expect(
        screen.getByText('These rules only count requests and block nothing: CountryProtection.'),
      ).toBeInTheDocument();
    });

    it('should say that it has no rules', async () => {
      // Act
      await openFirewall([]);

      // Assert
      expect(screen.getByText('Rules of the web ACL')).toBeInTheDocument();
      expect(screen.getByText('None')).toBeInTheDocument();
    });

    it('should show the protections when one of the rules is as Playground writes it', async () => {
      // Act
      await openFirewall(
        [
          createRule({ name: 'CountryProtection', protection: 'countryProtection' }),
          createRule({ name: 'block-bots', priority: 1 }),
        ],
        BLOCKED_GERMANY,
      );

      // Assert
      for (const label of PROTECTION_LABELS) expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByText('Enabled - Block Germany')).toBeInTheDocument();
      expect(screen.getByText('Other rules of the web ACL')).toBeInTheDocument();
      expect(screen.getByText('block-bots (Block)')).toBeInTheDocument();
    });
  });

  const OWN_RULE = createRule({ name: 'CountryProtection', protection: 'countryProtection' });
  it.each([
    {
      rule: 'only rules of Playground',
      isManaged: true,
      rules: [OWN_RULE],
      text: /The web ACL is deleted with its IP sets, unless another app uses it\.$/,
    },
    {
      rule: 'a changed rule of Playground',
      isManaged: true,
      rules: [{ ...OWN_RULE, isChanged: true }],
      text: /stay in AWS WAF, because somebody added or changed these rules there: CountryProtection\.$/,
    },
    {
      rule: 'a rule of somebody else',
      isManaged: true,
      rules: [OWN_RULE, createRule({ name: 'rate' })],
      text: /stay in AWS WAF, because somebody added or changed these rules there: rate\.$/,
    },
    {
      rule: 'rules that Playground does not manage',
      isManaged: false,
      rules: [createRule({ name: 'rate' })],
      text: 'The app stops using the web ACL, which stays in AWS WAF.',
    },
  ])(
    'should say before the removal what happens to a web ACL with $rule',
    async ({ isManaged, rules, text }) => {
      // Arrange
      const webAcl = { ...ENABLED_FIREWALL.webAcl!, managedByPlayground: isManaged };
      const firewall: Firewall = { ...ENABLED_FIREWALL, webAcl, rules };
      mockApi({ ...appRoutes(), [FIREWALL_PATH]: { body: { firewall } } });
      const user = userEvent.setup();
      renderApp(`/amplify/apps/${APP_ID}/firewall`);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Remove firewall' }));

      // Assert
      const dialog = await screen.findByRole('dialog', { name: 'Remove firewall?' });
      expect(within(dialog).getByText(text)).toBeInTheDocument();
    },
  );

  it('should remove the firewall after confirming', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [FIREWALL_PATH]: { body: { firewall: ENABLED_FIREWALL } },
      [`DELETE ${FIREWALL_PATH}`]: { body: { keptIpSets: ['amplify-d1-ipv4'] } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/firewall`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Remove firewall' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove firewall?' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    // Assert
    expect(
      await screen.findByText(
        'Successfully removed firewall. The IP set amplify-d1-ipv4 stays in AWS WAF as it is, ' +
          'because other rules still use it.',
      ),
    ).toBeInTheDocument();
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
      [`POST ${FIREWALL_PATH}`]: {
        status: 201,
        body: { firewall: ENABLED_FIREWALL, keptIpSets: [] },
      },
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
        loaded: { webAclArn: null, settings: NO_SETTINGS, ownRules: {} },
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
        saved: { body: { firewall: elsewhere, keptIpSets: [] } },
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
        loaded: { webAclArn, settings: ENABLED_FIREWALL.settings, ownRules: {} },
      },
      {
        source: 'NEW',
        ipProtection,
        loaded: { webAclArn, settings: elsewhere.settings, ownRules: {} },
      },
    ]);
  });

  it('should warn that a rule of somebody else wins over a protection that is turned on', async () => {
    // Arrange
    const firewall: Firewall = {
      ...ENABLED_FIREWALL,
      settings: NO_SETTINGS,
      rules: [
        createRule({ name: 'allow-germany', action: 'Allow', priority: 3 }),
        createRule({
          name: 'RestrictAmplifyAppDomain',
          priority: 1,
          protection: 'restrictDefaultDomain',
        }),
      ],
    };
    mockApi({ ...appRoutes(), [FIREWALL_PATH]: { body: { firewall } } });
    const user = userEvent.setup();
    await openAddFirewall();
    expect(screen.queryByText(ALLOWS_GERMANY)).toBeNull();

    // Act
    await user.click(screen.getByRole('switch', { name: 'Enable country protection' }));

    // Assert
    expect(screen.getByText(ALLOWS_GERMANY)).toBeInTheDocument();
    expect(
      screen.getByText(
        'Other rules of the web ACL, which stay as they are when you save: allow-germany (Allow).',
      ),
    ).toBeInTheDocument();
  });

  it('should say that a kept web ACL is used again, and which rules of others it has', async () => {
    // Arrange
    const firewall: Firewall = {
      ...NO_FIREWALL,
      keptWebAcl: {
        name: 'amplify-d1',
        settings: BLOCKED_GERMANY,
        rules: [
          createRule({ name: 'rate' }),
          createRule({
            name: 'IpAddressProtection',
            priority: 1,
            protection: 'ipProtection',
            isChanged: true,
          }),
        ],
        isUsedByOtherApps: true,
      },
    };
    mockApi({
      ...appRoutes(),
      [FIREWALL_PATH]: { body: { firewall } },
      [WEB_ACLS_PATH]: { body: { webAcls: [] } },
    });
    const user = userEvent.setup();

    // Act
    await openAddFirewall();

    // Assert
    const notice =
      /^The web ACL amplify-d1 of this app is still in AWS WAF\. Saving uses it again .* Stored there now: Country protection: Enabled - Block Germany\. Another app uses it too/;
    expect(screen.getByText(notice)).toBeInTheDocument();
    expect(
      screen.getByText(
        'Other rules of the web ACL, which stay as they are when you save: rate (Block).',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/IpAddressProtection \(other settings\)/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Use existing WAF configuration/ }));
    expect(screen.queryByText(notice)).toBeNull();
  });

  it('should name what a kept web ACL has when it changed before it is used again', async () => {
    // Arrange: somebody adds an address to the IP set while the form is open
    const keptWith = (addresses: string[]): Firewall => ({
      ...NO_FIREWALL,
      keptWebAcl: {
        name: 'amplify-d1',
        settings: { ...NO_SETTINGS, ipProtection: { action: 'BLOCK', addresses } },
        rules: [createRule({ name: 'rate' })],
        isUsedByOtherApps: false,
      },
    });
    const before = keptWith(['192.0.2.0/24']);
    const after = keptWith(['192.0.2.0/24', '203.0.113.0/24']);
    const fetchMock = mockApi({
      ...appRoutes(),
      ...changedElsewhere({
        read: `GET ${FIREWALL_PATH}`,
        save: `POST ${FIREWALL_PATH}`,
        before: { firewall: before },
        after: { firewall: after },
        saved: { status: 201, body: { firewall: ENABLED_FIREWALL, keptIpSets: [] } },
      }),
    });
    const user = userEvent.setup();
    await openAddFirewall();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add firewall' }));
    const warning = await screen.findByText(/Saving again replaces these/);
    await user.click(screen.getByRole('button', { name: 'Add firewall' }));

    // Assert
    expect(warning).toHaveTextContent(
      'IP address protection: Enabled - Block 192.0.2.0/24, 203.0.113.0/24',
    );
    expect(await screen.findByText('Successfully added firewall.')).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'POST', FIREWALL_PATH).map(
        (body) => (body as { loaded: { settings: FirewallSettings } }).loaded.settings,
      ),
    ).toEqual([before.keptWebAcl?.settings, after.keptWebAcl?.settings]);
  });

  it('should say before an edit that another app uses the web ACL too', async () => {
    // Arrange
    const { webAcl } = ENABLED_FIREWALL;
    const firewall: Firewall = {
      ...ENABLED_FIREWALL,
      webAcl: webAcl && { ...webAcl, isUsedByOtherApps: true },
    };
    mockApi({ ...appRoutes(), [FIREWALL_PATH]: { body: { firewall } } });

    // Act
    await openAddFirewall();

    // Assert
    expect(
      screen.getByText(
        'This edits the web ACL lc-amp-acl. Another app uses it too, so the change applies to ' +
          'that app as well.',
      ),
    ).toBeInTheDocument();
  });

  it('should name both IP sets that stay after a save', async () => {
    // Arrange
    const kept = ['amplify-d1-ipv4', 'amplify-d1-ipv6'];
    mockApi({
      ...appRoutes(),
      [FIREWALL_PATH]: { body: { firewall: ENABLED_FIREWALL } },
      [`PUT ${FIREWALL_PATH}`]: { body: { firewall: ENABLED_FIREWALL, keptIpSets: kept } },
    });
    const user = userEvent.setup();
    await openAddFirewall();
    await user.click(screen.getByRole('switch', { name: 'Enable IP address protection' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(
        'Successfully updated firewall. The IP sets amplify-d1-ipv4 and amplify-d1-ipv6 stay in ' +
          'AWS WAF as they are, because other rules still use them.',
      ),
    ).toBeInTheDocument();
  });

  it('should name the changed rule that a second save replaces', async () => {
    // Arrange: the form is opened without the rule, then somebody adds it with Count
    const before: Firewall = { ...ENABLED_FIREWALL, settings: NO_SETTINGS };
    const counting = createRule({
      name: 'RestrictAmplifyAppDomain',
      action: 'Count',
      protection: 'restrictDefaultDomain',
      isChanged: true,
      fingerprint: 'counting',
    });
    const after: Firewall = { ...before, rules: [counting] };
    const fetchMock = mockApi({
      ...appRoutes(),
      ...changedElsewhere({
        read: `GET ${FIREWALL_PATH}`,
        save: `PUT ${FIREWALL_PATH}`,
        before: { firewall: before },
        after: { firewall: after },
        saved: { body: { firewall: after, keptIpSets: [] } },
      }),
    });
    const user = userEvent.setup();
    await openAddFirewall();
    await user.click(screen.getByRole('switch', { name: 'Restrict access to amplifyapp.com' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/Saving again replaces these/)).toHaveTextContent(
      'Restrict access to amplifyapp.com: Not enabled ' +
        '(changed in AWS WAF: RestrictAmplifyAppDomain (Count))',
    );
    expect(
      screen.getByText(/A protection that you turn on and save gets its own rule back/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Successfully updated firewall.')).toBeInTheDocument();
    const webAclArn = ENABLED_FIREWALL.webAcl?.arn;
    const input = { source: 'NEW', restrictDefaultDomain: true };
    expect(getRequestBodies(fetchMock, 'PUT', FIREWALL_PATH)).toEqual([
      { ...input, loaded: { webAclArn, settings: NO_SETTINGS, ownRules: {} } },
      {
        ...input,
        loaded: {
          webAclArn,
          settings: NO_SETTINGS,
          ownRules: { RestrictAmplifyAppDomain: 'counting' },
        },
      },
    ]);
  });

  it('should refuse an address that is not a CIDR range', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [FIREWALL_PATH]: { body: { firewall: NO_FIREWALL, keptIpSets: [] } },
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
      [`POST ${FIREWALL_PATH}`]: {
        status: 201,
        body: { firewall: ENABLED_FIREWALL, keptIpSets: [] },
      },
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
        loaded: { webAclArn: null, settings: NO_SETTINGS, ownRules: {} },
      },
    ]);
  });

  it('should keep the web ACL of the app when the list cannot be loaded', async () => {
    // Arrange
    const shared = {
      name: 'shared-acl',
      id: 'acl-2',
      arn: 'arn:aws:wafv2:us-east-1:000000000000:global/webacl/shared-acl/acl-2',
      managedByPlayground: false,
      isUsedByOtherApps: false,
    };
    const fetchMock = mockApi({
      ...appRoutes(),
      [FIREWALL_PATH]: { body: { firewall: { ...ENABLED_FIREWALL, webAcl: shared } } },
      [WEB_ACLS_PATH]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Gone.') },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/firewall/add`);
    expect(await screen.findByText('Gone.')).toBeVisible();
    expect(screen.getByLabelText('Web ACL')).toHaveDisplayValue('shared-acl');
    expect(screen.getByRole('link', { name: /^Create web ACL/ })).toHaveAttribute(
      'href',
      '/waf/web-acls/create',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByRole('region', { name: 'Firewall protections' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', FIREWALL_PATH)).toEqual([]);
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
