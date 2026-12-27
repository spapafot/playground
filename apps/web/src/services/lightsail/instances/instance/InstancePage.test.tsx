import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import { catalogRoutes, testDisk } from '../../lightsail-test-data';
import {
  defaultFirewall,
  INSTANCE_NAME,
  instanceApi,
  testInstanceDetail,
  testInstanceSnapshot,
  testStaticIp,
} from '../instances-test-data';
import type { InstanceDetail } from '../instances-types';

const PAGE_PATH = `/lightsail/instances/${INSTANCE_NAME}`;
const STATIC_IPS_API = '/api/lightsail/static-ips';
const DISKS_API = '/api/lightsail/disks';

function pageRoutes(
  instance: InstanceDetail = testInstanceDetail(),
  extra: Parameters<typeof mockApi>[0] = {},
) {
  return {
    ...catalogRoutes,
    [instanceApi()]: { body: { instance } },
    [instanceApi(INSTANCE_NAME, '/access-details')]: {
      body: {
        accessDetails: {
          instanceName: INSTANCE_NAME,
          protocol: 'ssh',
          ipAddress: '198.18.0.3',
          ipv6Addresses: ['2001:DB8:0:0:0:0:0:3'],
          username: 'ubuntu',
          hostKeys: [
            {
              algorithm: 'ssh-ed25519',
              fingerprintSha1: 'SHA1:abc',
              fingerprintSha256: 'SHA256:def',
            },
          ],
        },
      },
    },
    [instanceApi(INSTANCE_NAME, '/ports')]: {
      body: { ports: defaultFirewall.map((rule) => ({ ...rule, state: 'open' })) },
    },
    [instanceApi(INSTANCE_NAME, '/operations')]: {
      body: {
        operations: [
          {
            id: '1',
            operationType: 'PutInstancePublicPorts',
            status: 'Succeeded',
            createdAt: '2026-11-21T13:12:46.970Z',
            statusChangedAt: null,
            isTerminal: true,
            errorCode: null,
            errorDetails: null,
          },
        ],
      },
    },
    [instanceApi(INSTANCE_NAME, '/auto-snapshots')]: { body: { autoSnapshots: [] } },
    [STATIC_IPS_API]: { body: { staticIps: [testStaticIp()] } },
    [DISKS_API]: { body: { disks: [] } },
    '/api/lightsail/instance-snapshots': { body: { instanceSnapshots: [] } },
    ...extra,
  };
}

/** Opens "Edit rule" for a row of the IPv4 firewall, which comes before the IPv6 one. */
async function openIpv4Rule(user: UserEvent, label: string): Promise<HTMLElement> {
  const table = await screen.findByRole('table', { name: 'IPv4 firewall' });
  await user.click(await within(table).findByRole('radio', { name: `Select ${label}` }));
  const [editButton] = screen.getAllByRole('button', { name: 'Edit' });
  if (!editButton) throw new Error('No Edit button');
  await user.click(editButton);
  return screen.findByRole('dialog', { name: 'Edit rule' });
}

describe('InstancePage', () => {
  it('should show the header, the summary and the Connect tab', async () => {
    // Arrange
    mockApi(pageRoutes());

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: INSTANCE_NAME })).toBeVisible();
    expect(await screen.findByText('Ubuntu 24 04 · 1 GB RAM, 2 vCPUs, 40 GB SSD')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reboot' })).toBeEnabled();
    expect(await screen.findByText('$7 USD per month')).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Connect' })).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByRole('heading', { name: 'Connect using your own SSH client' }),
    ).toBeVisible();
    expect(
      await screen.findByText('ssh -i LightsailDefaultKey-us-east-1.pem ubuntu@198.18.0.3'),
    ).toBeVisible();
    expect(screen.getByText('SHA256:def')).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Metrics' })).toHaveAttribute('aria-selected', 'false');
  });

  it('should show the not-found state for a missing instance', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [instanceApi()]: {
        status: 404,
        body: errorBody('NotFoundException', 'The specified resource does not exist'),
      },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('Instance not found')).toBeVisible();
    expect(screen.getByRole('link', { name: 'View instances' })).toBeVisible();
  });

  it('should start a stopped instance from the header', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes(testInstanceDetail({ state: 'stopped' }), {
        [`POST ${instanceApi(INSTANCE_NAME, '/start')}`]: { status: 204 },
      }),
    );
    renderApp(PAGE_PATH);
    expect(await screen.findByRole('button', { name: 'Reboot' })).toBeDisabled();

    // Act
    await user.click(screen.getByRole('button', { name: 'Start' }));

    // Assert
    expect(await screen.findByText(`Starting ${INSTANCE_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', instanceApi(INSTANCE_NAME, '/start'))).toHaveLength(
      1,
    );
  });

  describe('Networking tab', () => {
    it('should attach an existing static IP', async () => {
      // Arrange
      const user = userEvent.setup();
      const attachPath = `${STATIC_IPS_API}/lc-ls-ip/attach`;
      const fetchMock = mockApi(pageRoutes(undefined, { [`POST ${attachPath}`]: { status: 204 } }));
      renderApp(`${PAGE_PATH}?tab=networking`);
      await user.click(await screen.findByRole('button', { name: 'Attach static IP' }));
      const dialog = await screen.findByRole('dialog', { name: 'Attach static IP' });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Attach' }));

      // Assert
      expect(
        await screen.findByText(`Attached the static IP lc-ls-ip to ${INSTANCE_NAME}.`),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', attachPath)).toEqual([
        { instanceName: INSTANCE_NAME },
      ]);
    });

    it('should turn IPv6 off', async () => {
      // Arrange
      const user = userEvent.setup();
      const typePath = instanceApi(INSTANCE_NAME, '/ip-address-type');
      const fetchMock = mockApi(pageRoutes(undefined, { [`PUT ${typePath}`]: { status: 204 } }));
      renderApp(`${PAGE_PATH}?tab=networking`);

      // Act
      expect(await screen.findByText(/^Turning it off removes the IPv6 address/)).toBeVisible();
      await user.click(screen.getByRole('checkbox', { name: 'IPv6 networking' }));

      // Assert
      expect(
        await screen.findByText(`Turned off IPv6 networking for ${INSTANCE_NAME}.`),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', typePath)).toEqual([
        { ipAddressType: 'ipv4', loaded: 'dualstack' },
      ]);
    });

    it('should offer no static IP and no IPv6 switch for an IPv6-only instance', async () => {
      // Arrange
      mockApi(pageRoutes(testInstanceDetail({ ipAddressType: 'ipv6', publicIpAddress: null })));

      // Act
      renderApp(`${PAGE_PATH}?tab=networking`);

      // Assert
      expect(await screen.findByRole('checkbox', { name: 'IPv6 networking' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Attach static IP' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should show the attached static IP with Detach', async () => {
      // Arrange
      mockApi(
        pageRoutes(testInstanceDetail({ isStaticIp: true }), {
          [STATIC_IPS_API]: {
            body: { staticIps: [testStaticIp({ isAttached: true, attachedTo: INSTANCE_NAME })] },
          },
        }),
      );

      // Act
      renderApp(`${PAGE_PATH}?tab=networking`);

      // Assert
      expect(await screen.findByRole('link', { name: 'lc-ls-ip' })).toHaveAttribute(
        'href',
        '/lightsail/networking/static-ips/lc-ls-ip',
      );
      expect(screen.getByRole('button', { name: 'Detach static IP' })).toBeVisible();
    });

    it.each([
      ['ipv4', 'IPv4', 'IPv6'],
      ['ipv6', 'IPv6', 'IPv4'],
    ])(
      'should show an instance with %s only one firewall and name the rules without effect',
      async (ipAddressType, used, unused) => {
        // Arrange
        mockApi(pageRoutes(testInstanceDetail({ ipAddressType })));

        // Act
        renderApp(`${PAGE_PATH}?tab=networking`);

        // Assert
        const table = await screen.findByRole('table', { name: `${used} firewall` });
        expect(await within(table).findAllByText(`Any ${used} address`)).toHaveLength(2);
        expect(screen.queryByRole('table', { name: `${unused} firewall` })).not.toBeInTheDocument();
        expect(screen.getByText(`${unused} firewall rules are still stored`)).toBeVisible();
        expect(
          screen.getByText(new RegExp(`The next change to the ${used} firewall deletes them`)),
        ).toBeVisible();
      },
    );

    it('should not warn when no rule of the missing address is stored', async () => {
      // Arrange
      const ports = defaultFirewall.map((rule) => ({ ...rule, ipv6Cidrs: [], state: 'open' }));
      mockApi(
        pageRoutes(testInstanceDetail({ ipAddressType: 'ipv4', ports }), {
          [instanceApi(INSTANCE_NAME, '/ports')]: { body: { ports } },
        }),
      );

      // Act
      renderApp(`${PAGE_PATH}?tab=networking`);

      // Assert
      expect(await screen.findAllByText('Any IPv4 address')).toHaveLength(2);
      expect(screen.queryByText(/firewall rules are still stored/)).not.toBeInTheDocument();
    });

    it('should keep the rule dialog with its error when IPv6 was turned off elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      let ipAddressType = 'dualstack';
      mockApi(
        pageRoutes(undefined, {
          [instanceApi()]: () => ({
            body: { instance: testInstanceDetail({ ipAddressType }) },
          }),
          [`PUT ${instanceApi(INSTANCE_NAME, '/ports')}`]: () => {
            ipAddressType = 'ipv4';
            return { status: 400, body: errorBody('InvalidInputException', 'No IPv6 address') };
          },
        }),
      );
      renderApp(`${PAGE_PATH}?tab=networking`);
      await screen.findByRole('table', { name: 'IPv6 firewall' });
      await user.click(screen.getAllByRole('button', { name: 'Add rule' }).at(-1)!);
      const dialog = await screen.findByRole('dialog', { name: 'Add rule' });
      await user.type(within(dialog).getByRole('textbox', { name: 'Port or range' }), '8443');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() =>
        expect(screen.queryByRole('table', { name: 'IPv6 firewall' })).not.toBeInTheDocument(),
      );
      expect(
        within(screen.getByRole('dialog', { name: 'Add rule' })).getByText('No IPv6 address'),
      ).toBeVisible();
    });

    it('should report a deleted IPv4 rule when the instance turned IPv6-only elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      let ipAddressType = 'dualstack';
      mockApi(
        pageRoutes(undefined, {
          [instanceApi()]: () => ({
            body: { instance: testInstanceDetail({ ipAddressType }) },
          }),
          [`PUT ${instanceApi(INSTANCE_NAME, '/ports')}`]: () => {
            ipAddressType = 'ipv6';
            return { status: 204 };
          },
          // The table goes away while the save still waits for the rules
          [instanceApi(INSTANCE_NAME, '/ports')]: lateRoute({
            body: { ports: defaultFirewall.map((rule) => ({ ...rule, state: 'open' })) },
          }),
        }),
      );
      renderApp(`${PAGE_PATH}?tab=networking`);
      const table = await screen.findByRole('table', { name: 'IPv4 firewall' });
      await user.click(await within(table).findByRole('radio', { name: /^Select SSH/ }));

      // Act
      await user.click(screen.getAllByRole('button', { name: 'Delete' })[0]!);

      // Assert
      expect(await screen.findByText(`Deleted the SSH rule of ${INSTANCE_NAME}.`)).toBeVisible();
      expect(screen.queryByRole('table', { name: 'IPv4 firewall' })).not.toBeInTheDocument();
    });

    it('should add an IPv4 rule and keep the IPv6 sources of the other rules', async () => {
      // Arrange
      const user = userEvent.setup();
      const portsPath = instanceApi(INSTANCE_NAME, '/ports');
      const fetchMock = mockApi(pageRoutes(undefined, { [`PUT ${portsPath}`]: { status: 204 } }));
      renderApp(`${PAGE_PATH}?tab=networking`);
      expect(await screen.findAllByText('Any IPv4 address')).toHaveLength(2);
      // The IPv4 firewall comes first, then the IPv6 one
      const [addIpv4Rule] = screen.getAllByRole('button', { name: 'Add rule' });
      if (!addIpv4Rule) throw new Error('No Add rule button');
      await user.click(addIpv4Rule);
      const dialog = await screen.findByRole('dialog', { name: 'Add rule' });
      await user.type(within(dialog).getByRole('textbox', { name: 'Port or range' }), '8000-8100');
      await user.click(within(dialog).getByRole('checkbox', { name: /Restrict to IP address/ }));
      await user.type(
        within(dialog).getByRole('textbox', { name: 'Source IP addresses' }),
        '10.0.0.0/8',
      );

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(await screen.findByText(`Saved the IPv4 firewall of ${INSTANCE_NAME}.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', portsPath)).toEqual([
        {
          ports: [
            ...defaultFirewall,
            {
              protocol: 'tcp',
              fromPort: 8000,
              toPort: 8100,
              cidrs: ['10.0.0.0/8'],
              ipv6Cidrs: [],
              cidrListAliases: [],
            },
          ],
          loaded: defaultFirewall,
        },
      ]);
    });

    it('should save from the rules that the dialog was opened with', async () => {
      // Arrange
      const user = userEvent.setup();
      const portsPath = instanceApi(INSTANCE_NAME, '/ports');
      const [sshRule, httpRule] = defaultFirewall;
      let ports = defaultFirewall;
      const fetchMock = mockApi(
        pageRoutes(undefined, {
          [portsPath]: () => ({ body: { ports } }),
          [`PUT ${portsPath}`]: () => {
            // Somebody closes port 80 meanwhile, and the first save fails
            const isFirst = ports.length === 2;
            ports = sshRule ? [sshRule] : [];
            return isFirst
              ? { status: 400, body: errorBody('InvalidInputException', 'Not now') }
              : { status: 204 };
          },
        }),
      );
      renderApp(`${PAGE_PATH}?tab=networking`);
      const dialog = await openIpv4Rule(user, 'SSH 22');
      await user.click(within(dialog).getByRole('checkbox', { name: /Restrict to IP address/ }));
      await user.type(
        within(dialog).getByRole('textbox', { name: 'Source IP addresses' }),
        '10.0.0.0/8',
      );

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await expectErrorInDialog('Edit rule', {
        header: 'Failed to update the IPv4 firewall',
        message: 'Not now',
      });
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(await screen.findByText(`Saved the IPv4 firewall of ${INSTANCE_NAME}.`)).toBeVisible();
      const save = {
        ports: [{ ...sshRule, cidrs: ['10.0.0.0/8'] }, httpRule],
        loaded: defaultFirewall,
      };
      expect(getRequestBodies(fetchMock, 'PUT', portsPath)).toEqual([save, save]);
    });

    it.each([
      {
        change: 'closed the port',
        stored: [],
        alert: /The rule was deleted\. Saving again adds it as you see it here\./,
      },
      {
        change: 'opened the port to another address',
        stored: ['192.0.2.7/32'],
        alert: /replaces the stored rule: SSH 22, open to 192\.0\.2\.7\/32\./,
      },
    ])(
      'should save the rule as the dialog shows it when somebody $change',
      async ({ stored, alert }) => {
        // Arrange
        const user = userEvent.setup();
        const portsPath = instanceApi(INSTANCE_NAME, '/ports');
        const sshRule = {
          protocol: 'tcp',
          fromPort: 22,
          toPort: 22,
          cidrs: ['10.0.0.0/8'],
          ipv6Cidrs: [],
          cidrListAliases: [],
        };
        const changedRules = stored.length > 0 ? [{ ...sshRule, cidrs: stored }] : [];
        const fetchMock = mockApi(
          pageRoutes(
            undefined,
            changedElsewhere({
              read: portsPath,
              save: `PUT ${portsPath}`,
              before: { ports: [sshRule] },
              after: { ports: changedRules },
            }),
          ),
        );
        renderApp(`${PAGE_PATH}?tab=networking`);
        const dialog = await openIpv4Rule(user, 'SSH 22');
        const sources = within(dialog).getByRole('textbox', { name: 'Source IP addresses' });
        await user.type(sources, ' 172.16.0.0/12');

        // Act
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));
        await within(dialog).findByText(alert);
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));

        // Assert
        await screen.findByText(`Saved the IPv4 firewall of ${INSTANCE_NAME}.`);
        const edited = { ...sshRule, cidrs: ['10.0.0.0/8', '172.16.0.0/12'] };
        expect(getRequestBodies(fetchMock, 'PUT', portsPath)).toEqual([
          { ports: [edited], loaded: [sshRule] },
          { ports: [edited], loaded: changedRules },
        ]);
      },
    );

    it('should keep an ICMP rule that has no preset when only its sources change', async () => {
      // Arrange
      const user = userEvent.setup();
      const portsPath = instanceApi(INSTANCE_NAME, '/ports');
      const icmpRule = {
        protocol: 'icmp',
        fromPort: 3,
        toPort: 4,
        cidrs: ['10.0.0.0/8'],
        ipv6Cidrs: [],
        cidrListAliases: [],
      };
      const fetchMock = mockApi(
        pageRoutes(undefined, {
          [portsPath]: { body: { ports: [icmpRule] } },
          [`PUT ${portsPath}`]: { status: 204 },
        }),
      );
      renderApp(`${PAGE_PATH}?tab=networking`);
      const dialog = await openIpv4Rule(user, 'Custom Type 3, code 4');
      expect(within(dialog).getByText('ICMP: Type 3, code 4')).toBeVisible();

      // Act
      await user.click(within(dialog).getByRole('checkbox', { name: /Restrict to IP address/ }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(await screen.findByText(`Saved the IPv4 firewall of ${INSTANCE_NAME}.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', portsPath)).toEqual([
        { ports: [{ ...icmpRule, cidrs: ['0.0.0.0/0'] }], loaded: [icmpRule] },
      ]);
    });

    it('should close the rule without a request when nothing changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const portsPath = instanceApi(INSTANCE_NAME, '/ports');
      const fetchMock = mockApi(pageRoutes());
      renderApp(`${PAGE_PATH}?tab=networking`);
      const dialog = await openIpv4Rule(user, 'HTTP 80');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit rule' })).toBeNull());
      expect(getRequestBodies(fetchMock, 'PUT', portsPath)).toEqual([]);
    });
  });

  describe('Storage tab', () => {
    it('should show the emulator message when a disk cannot be detached from a running instance', async () => {
      // Arrange
      const user = userEvent.setup();
      const message =
        "You can't detach this disk right now. The instance it is attached to must be stopped first";
      mockApi(
        pageRoutes(undefined, {
          [DISKS_API]: {
            body: {
              disks: [
                testDisk({
                  isAttached: true,
                  attachedTo: INSTANCE_NAME,
                  path: '/dev/xvdf',
                  state: 'in-use',
                }),
              ],
            },
          },
          [`POST ${DISKS_API}/lc-ls-disk-1/detach`]: {
            status: 409,
            body: errorBody('OperationFailureException', message),
          },
        }),
      );
      renderApp(`${PAGE_PATH}?tab=storage`);
      await user.click(await screen.findByRole('radio', { name: 'Select lc-ls-disk-1' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Detach' }));

      // Assert
      expect(await screen.findByText(message)).toBeVisible();
      expect(screen.getByText('Failed to detach lc-ls-disk-1')).toBeVisible();
    });

    it('should attach an unattached disk of the same zone at the next free path', async () => {
      // Arrange
      const user = userEvent.setup();
      const attachPath = `${DISKS_API}/lc-ls-disk-1/attach`;
      const fetchMock = mockApi(
        pageRoutes(undefined, {
          [DISKS_API]: {
            body: {
              disks: [
                testDisk(),
                testDisk({
                  name: 'lc-ls-disk-b',
                  location: { regionName: 'us-east-1', availabilityZone: 'us-east-1b' },
                }),
              ],
            },
          },
          [`POST ${attachPath}`]: { status: 204 },
        }),
      );
      renderApp(`${PAGE_PATH}?tab=storage`);
      await user.click(await screen.findByRole('button', { name: 'Attach disk' }));
      const dialog = await screen.findByRole('dialog', { name: 'Attach disk' });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Attach' }));

      // Assert
      expect(
        await screen.findByText(`Attached lc-ls-disk-1 to ${INSTANCE_NAME} at /dev/xvdf.`),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', attachPath)).toEqual([
        { instanceName: INSTANCE_NAME, diskPath: '/dev/xvdf' },
      ]);
    });
  });

  describe('Snapshots tab', () => {
    it('should list the manual snapshots and create an instance from one', async () => {
      // Arrange
      const user = userEvent.setup();
      const snapshot = testInstanceSnapshot();
      mockApi(
        pageRoutes(undefined, {
          '/api/lightsail/instance-snapshots': {
            body: {
              instanceSnapshots: [
                snapshot,
                testInstanceSnapshot({ name: 'other', fromInstanceName: 'x' }),
              ],
            },
          },
          [`/api/lightsail/instance-snapshots/${snapshot.name}`]: {
            body: { instanceSnapshot: snapshot },
          },
          '/api/lightsail/key-pairs': { body: { keyPairs: [] } },
          '/api/lightsail/instances': { body: { instances: [] } },
        }),
      );
      renderApp(`${PAGE_PATH}?tab=snapshots`);
      await user.click(await screen.findByRole('radio', { name: `Select ${snapshot.name}` }));
      expect(screen.queryByRole('radio', { name: 'Select other' })).not.toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Create new instance' }));

      // Assert
      expect(await screen.findByRole('heading', { name: 'Instance snapshot' })).toBeVisible();
    });

    it('should delete the selected snapshot after confirming', async () => {
      // Arrange
      const user = userEvent.setup();
      const snapshot = testInstanceSnapshot();
      const deletePath = `/api/lightsail/instance-snapshots/${snapshot.name}`;
      let isDeleted = false;
      const fetchMock = mockApi(
        pageRoutes(undefined, {
          '/api/lightsail/instance-snapshots': () => ({
            body: { instanceSnapshots: isDeleted ? [] : [snapshot] },
          }),
          [`DELETE ${deletePath}`]: () => {
            isDeleted = true;
            return { status: 204 };
          },
        }),
      );
      renderApp(`${PAGE_PATH}?tab=snapshots`);
      await user.click(await screen.findByRole('radio', { name: `Select ${snapshot.name}` }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: `Delete ${snapshot.name}?` });
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Deleted the snapshot ${snapshot.name}.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', deletePath)).toHaveLength(1);
    });

    it('should create a snapshot with the given name', async () => {
      // Arrange
      const user = userEvent.setup();
      const snapshotsPath = instanceApi(INSTANCE_NAME, '/snapshots');
      const fetchMock = mockApi(
        pageRoutes(undefined, {
          [`POST ${snapshotsPath}`]: {
            status: 201,
            body: {
              instanceSnapshot: testInstanceSnapshot({ name: 'lc-ls-backup', state: 'pending' }),
            },
          },
        }),
      );
      renderApp(`${PAGE_PATH}?tab=snapshots`);
      await user.click(await screen.findByRole('button', { name: 'Create snapshot' }));
      const dialog = await screen.findByRole('dialog', { name: 'Create snapshot' });
      const nameInput = within(dialog).getByRole('textbox', { name: 'Snapshot name' });
      await user.clear(nameInput);
      await user.type(nameInput, 'lc-ls-backup');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByText('Creating the snapshot lc-ls-backup.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', snapshotsPath)).toEqual([
        { snapshotName: 'lc-ls-backup', tags: [] },
      ]);
    });
  });

  it('should list the operations on the History tab', async () => {
    // Arrange
    mockApi(pageRoutes());

    // Act
    renderApp(`${PAGE_PATH}?tab=history`);

    // Assert
    expect(await screen.findByText('Put instance public ports')).toBeVisible();
    expect(screen.getByText('Succeeded')).toBeVisible();
  });

  it('should delete the instance from the Delete tab and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes(undefined, {
        [`DELETE ${instanceApi(INSTANCE_NAME, '?forceDeleteAddOns=true')}`]: { status: 204 },
        '/api/lightsail/instances': { body: { instances: [] } },
      }),
    );
    renderApp(`${PAGE_PATH}?tab=delete`);
    await user.click(await screen.findByRole('button', { name: 'Delete instance' }));
    const dialog = await screen.findByRole('dialog', { name: `Delete instance ${INSTANCE_NAME}?` });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Deleted the instance ${INSTANCE_NAME}.`)).toBeVisible();
    expect(await screen.findByText('You have no instances')).toBeVisible();
    const deleteUrl = instanceApi(INSTANCE_NAME, '?forceDeleteAddOns=true');
    expect(getRequestBodies(fetchMock, 'DELETE', deleteUrl)).toHaveLength(1);
  });
});
