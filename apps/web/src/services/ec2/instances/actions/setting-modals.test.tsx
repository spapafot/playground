import { constants, generateKeyPairSync, publicEncrypt } from 'node:crypto';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { group, groupApiPath, GROUPS_PATH } from '../../auto-scaling-groups/asg-test-data';
import {
  createReservation,
  RESERVATION_ID,
} from '../../capacity-reservations/reservations-test-data';
import { createHost, HOST_ID } from '../../dedicated-hosts/dedicated-hosts-test-data';
import { ec2Paths } from '../../ec2-paths';
import type { ElasticIpSummary } from '../../elastic-ips/elastic-ip-types';
import { createElasticIp } from '../../elastic-ips/elastic-ips-test-data';
import type { NetworkInterfaceSummary } from '../../network-interfaces/network-interface-types';
import {
  createAttachment,
  createNetworkInterface,
} from '../../network-interfaces/network-interfaces-test-data';
import type { SubnetSummary } from '../../shared/ec2-shared-types';
import {
  createInstanceDetail,
  createInstanceType,
  INSTANCE_ID,
  instancesApiUrls,
  instanceTypesBody,
} from '../instances-test-data';
import type { InstanceDetail } from '../instances-types';
import { PRIVATE_KEY_MISMATCH_ERROR } from '../windows-password';

const ENI_ID = 'eni-0000000000000000a';
const SECOND_ENI_ID = 'eni-0000000000000000b';
const ENI_API = '/api/ec2/network-interfaces';
const ALLOCATION_ID = 'eipalloc-0000000000000000a';
const PASSWORD = 'n&Tr7;Kq(2)=x.P@';

type User = ReturnType<typeof userEvent.setup>;

function networkInterface(
  overrides: Partial<NetworkInterfaceSummary> = {},
): NetworkInterfaceSummary {
  return createNetworkInterface({
    networkInterfaceId: ENI_ID,
    status: 'in-use',
    attachment: createAttachment({ instanceId: INSTANCE_ID }),
    ...overrides,
  });
}

const subnet: SubnetSummary = {
  subnetId: 'subnet-00000000000000007',
  name: null,
  vpcId: 'vpc-00000000000000001',
  availabilityZone: 'us-east-1a',
  availabilityZoneId: null,
  cidrBlock: '172.31.0.0/20',
  ipv6CidrBlock: null,
  availableIpAddressCount: 4091,
  defaultForAz: true,
  mapPublicIpOnLaunch: true,
  state: 'available',
};

function elasticIp(overrides: Partial<ElasticIpSummary> = {}): ElasticIpSummary {
  return createElasticIp({ allocationId: ALLOCATION_ID, publicIp: '54.0.0.40', ...overrides });
}

/** Opens the item of the details page's Actions menu and returns its dialog. */
async function openAction(user: User, name: string) {
  await screen.findByRole('heading', { level: 1, name: /Instance summary/ });
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.type(screen.getByRole('combobox', { name: 'Filter actions' }), name);
  await user.click(await screen.findByRole('menuitem', { name }));
  return within(await screen.findByRole('dialog', { name }));
}

function renderInstance(
  instance: Partial<InstanceDetail>,
  routes: Parameters<typeof mockApi>[0] = {},
) {
  const fetchMock = mockApi({
    [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail(instance) } },
    [ENI_API]: { body: { networkInterfaces: [networkInterface()] } },
    '/api/ec2/network/subnets?vpcId=vpc-00000000000000001': { body: { subnets: [subnet] } },
    [`${ENI_API}/instance-options`]: {
      body: {
        instances: [
          {
            instanceId: INSTANCE_ID,
            name: null,
            state: 'running',
            instanceType: 't3.micro',
            availabilityZone: 'us-east-1a',
            vpcId: 'vpc-00000000000000001',
            privateIpAddresses: ['172.31.0.5'],
          },
        ],
      },
    },
    [instancesApiUrls.instanceTypes]: { body: instanceTypesBody([createInstanceType('t3.micro')]) },
    ...routes,
  });
  renderApp(ec2Paths.instance(INSTANCE_ID));
  return fetchMock;
}

function settingRoute(setting: string) {
  return { [`PUT ${instancesApiUrls.setting(INSTANCE_ID, setting)}`]: { status: 204 } };
}

describe('Instance setting modals', () => {
  it.each([
    {
      action: 'Change stop protection',
      checkbox: /^Enable/,
      setting: 'stop-protection',
      body: { enabled: true },
      message: 'stop protection',
    },
    {
      action: 'Change credit specification',
      checkbox: /^Unlimited mode/,
      setting: 'credit-specification',
      body: { cpuCredits: 'standard' },
      message: 'the credit specification',
    },
    {
      action: 'Change auto-recovery behavior',
      checkbox: /^Default \(On\)/,
      setting: 'maintenance-options',
      body: { autoRecovery: 'disabled' },
      message: 'auto-recovery behavior',
    },
    {
      action: 'Change instance migration on reboot',
      checkbox: /^Default \(On\)/,
      setting: 'maintenance-options',
      body: { rebootMigration: 'disabled' },
      message: 'instance migration on reboot',
    },
  ])('should save "$action"', async ({ action, checkbox, setting, body, message }) => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = renderInstance({}, settingRoute(setting));
    const dialog = await openAction(user, action);

    // Act
    await user.click(dialog.getByRole('checkbox', { name: checkbox }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated ${message} for ${INSTANCE_ID}`),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', instancesApiUrls.setting(INSTANCE_ID, setting)),
    ).toEqual([body]);
  });

  it('should disable the actions that the running Linux m5 instance cannot use', async () => {
    // Arrange
    const user = userEvent.setup();
    renderInstance({ instanceType: 'm5.large', cpuCredits: null });
    await screen.findByRole('heading', { level: 1, name: /Instance summary/ });
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    const filter = screen.getByRole('combobox', { name: 'Filter actions' });

    for (const name of [
      'Change credit specification',
      'Get Windows password',
      'Modify instance placement',
      'Manage bandwidth',
    ]) {
      // Act
      await user.clear(filter);
      await user.type(filter, name);

      // Assert
      expect(await screen.findByRole('menuitem', { name: new RegExp(name) })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    }
  });

  it('should not offer CPU credits for t1, which has none', async () => {
    // Arrange
    const user = userEvent.setup();
    renderInstance({ instanceType: 't1.micro', cpuCredits: null });
    await screen.findByRole('heading', { level: 1, name: /Instance summary/ });

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.type(
      screen.getByRole('combobox', { name: 'Filter actions' }),
      'Change credit specification',
    );

    // Assert
    expect(
      await screen.findByRole('menuitem', { name: /Change credit specification/ }),
    ).toHaveAccessibleDescription(/burstable instance types/);
  });

  describe('Modify instance placement', () => {
    const groups = {
      '/api/ec2/placement-groups': {
        body: {
          placementGroups: [
            {
              groupId: 'pg-0000000000000000a',
              groupName: 'parts',
              strategy: 'partition',
              state: 'available',
              partitionCount: 3,
              spreadLevel: null,
              groupArn: null,
              tags: [],
            },
          ],
        },
      },
    };

    it('should move a stopped instance to a partition of a placement group', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = renderInstance(
        { state: 'stopped', statusChecks: null },
        { ...groups, ...settingRoute('placement') },
      );
      const dialog = await openAction(user, 'Modify instance placement');
      await user.click(dialog.getByRole('button', { name: /Placement group/ }));
      await user.click(await screen.findByRole('option', { name: /parts/ }));
      const partition = dialog.getByRole('spinbutton', { name: 'Partition number' });

      // Act
      await user.type(partition, '4');
      expect(dialog.getByText('Enter a whole number from 1 to 3.')).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
      await user.clear(partition);
      await user.type(partition, '2');
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Successfully modified the placement of ${INSTANCE_ID}`),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'PUT', instancesApiUrls.setting(INSTANCE_ID, 'placement')),
      ).toEqual([{ placementGroupName: 'parts', partitionNumber: 2 }]);
    });

    it('should move a stopped instance onto a Dedicated Host that can hold it', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = renderInstance(
        {
          state: 'stopped',
          statusChecks: null,
          instanceType: 'm5.large',
          availabilityZone: 'us-east-1a',
          placementGroupName: 'parts',
        },
        {
          ...groups,
          ...settingRoute('placement'),
          '/api/ec2/dedicated-hosts': {
            body: {
              dedicatedHosts: [
                createHost(),
                createHost({ hostId: 'h-0b', name: 'elsewhere', availabilityZone: 'us-east-1b' }),
                createHost({ hostId: 'h-0c', name: 'gone', state: 'released' }),
              ],
            },
          },
        },
      );
      const dialog = await openAction(user, 'Modify instance placement');
      const save = dialog.getByRole('button', { name: 'Save' });

      // Act
      await user.click(dialog.getByRole('button', { name: /^Tenancy/ }));
      await user.click(await screen.findByRole('option', { name: /Dedicated host/ }));
      expect(
        dialog.getByText('An instance on a Dedicated Host cannot be in a placement group.'),
      ).toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: /^Placement group/ }));
      await user.click(await screen.findByRole('option', { name: 'None' }));
      expect(save).toBeDisabled();
      await user.click(dialog.getByRole('button', { name: /^Host ID/ }));
      expect(await screen.findAllByRole('option')).toHaveLength(1);
      await user.click(screen.getByRole('option', { name: new RegExp(HOST_ID) }));
      await user.click(dialog.getByRole('button', { name: /^Affinity/ }));
      await user.click(await screen.findByRole('option', { name: /^Host/ }));
      await user.click(save);

      // Assert
      await screen.findByText(`Successfully modified the placement of ${INSTANCE_ID}`);
      expect(
        getRequestBodies(fetchMock, 'PUT', instancesApiUrls.setting(INSTANCE_ID, 'placement')),
      ).toEqual([{ tenancy: 'host', hostId: HOST_ID, affinity: 'host', placementGroupName: null }]);
    });

    it('should take the instance out of its placement group', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = renderInstance(
        { state: 'stopped', statusChecks: null, placementGroupName: 'parts', partitionNumber: 1 },
        { ...groups, ...settingRoute('placement') },
      );
      const dialog = await openAction(user, 'Modify instance placement');

      // Act
      await user.click(dialog.getByRole('button', { name: /Placement group/ }));
      await user.click(await screen.findByRole('option', { name: 'None' }));
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(`Successfully modified the placement of ${INSTANCE_ID}`);
      expect(
        getRequestBodies(fetchMock, 'PUT', instancesApiUrls.setting(INSTANCE_ID, 'placement')),
      ).toEqual([{ placementGroupName: null }]);
    });
  });

  describe('Modify Capacity Reservation settings', () => {
    const SETTING = 'capacity-reservation';
    const stopped = {
      state: 'stopped',
      statusChecks: null,
      instanceType: 't3.micro',
      platformDetails: 'Linux/UNIX',
      availabilityZone: 'us-east-1a',
      tenancy: 'default',
      capacityReservationPreference: 'open',
      capacityReservationTargetId: null,
    };

    it('should offer only the reservations that can hold the instance', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = renderInstance(stopped, {
        ...settingRoute(SETTING),
        '/api/ec2/capacity-reservations': {
          body: {
            capacityReservations: [
              createReservation({ name: 'fits' }),
              createReservation({
                capacityReservationId: 'cr-0b',
                name: 'elsewhere',
                availabilityZone: 'us-east-1b',
              }),
            ],
          },
        },
      });
      const dialog = await openAction(user, 'Modify Capacity Reservation settings');

      // Act
      await user.click(dialog.getByRole('radio', { name: 'Specify Capacity Reservation' }));
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
      await user.click(dialog.getByRole('button', { name: /^Capacity Reservation ID/ }));
      expect(screen.queryByRole('option', { name: /elsewhere/ })).not.toBeInTheDocument();
      await user.click(await screen.findByRole('option', { name: /fits/ }));
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(
        `Successfully modified the Capacity Reservation settings of ${INSTANCE_ID}`,
      );
      expect(
        getRequestBodies(fetchMock, 'PUT', instancesApiUrls.setting(INSTANCE_ID, SETTING)),
      ).toEqual([{ capacityReservationId: RESERVATION_ID }]);
    });

    it('should name a setting it has no choice for, and wait for a choice', async () => {
      // Arrange
      const user = userEvent.setup();
      renderInstance({ ...stopped, capacityReservationPreference: 'capacity-reservations-only' });

      // Act
      const dialog = await openAction(user, 'Modify Capacity Reservation settings');

      // Assert
      expect(
        dialog.getByText(
          'The current setting is capacity-reservations-only. A choice here replaces it.',
        ),
      ).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
    });

    it('should keep the instance out of every reservation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = renderInstance(stopped, settingRoute(SETTING));
      const dialog = await openAction(user, 'Modify Capacity Reservation settings');

      // Act
      await user.click(dialog.getByRole('radio', { name: 'None' }));
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() =>
        expect(
          getRequestBodies(fetchMock, 'PUT', instancesApiUrls.setting(INSTANCE_ID, SETTING)),
        ).toEqual([{ preference: 'none' }]),
      );
    });
  });

  describe('Modify instance metadata options', () => {
    it('should send only the option that the user changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = renderInstance(
        {
          metadataOptions: {
            state: 'applied',
            httpEndpoint: 'enabled',
            httpTokens: 'optional',
            httpPutResponseHopLimit: 5,
            httpProtocolIpv6: 'disabled',
            instanceMetadataTags: 'disabled',
          },
        },
        settingRoute('metadata-options'),
      );
      const dialog = await openAction(user, 'Modify instance metadata options');

      // Act
      await user.click(dialog.getByRole('radio', { name: 'Required' }));
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(`Successfully modified instance metadata options for ${INSTANCE_ID}`);
      expect(
        getRequestBodies(
          fetchMock,
          'PUT',
          instancesApiUrls.setting(INSTANCE_ID, 'metadata-options'),
        ),
      ).toEqual([{ httpTokens: 'required' }]);
    });
  });

  describe('Edit user data', () => {
    it('should count the bytes of the text, not its characters', async () => {
      // Arrange
      const user = userEvent.setup();
      const url = instancesApiUrls.setting(INSTANCE_ID, 'user-data');
      renderInstance(
        { state: 'stopped', statusChecks: null },
        { [`GET ${url}`]: { body: { userData: '', isBinary: false } } },
      );
      const dialog = await openAction(user, 'Edit user data');
      const text = await dialog.findByRole('textbox', { name: /New user data/ });

      // Act
      await user.click(text);
      await user.paste('é'.repeat(8192));
      expect(dialog.getByRole('button', { name: 'Save' })).toBeEnabled();
      await user.paste('é');

      // Assert
      expect(dialog.getByText('User data is limited to 16 KB.')).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
    });

    it('should not offer binary user data for an edit, and warn that a save replaces it', async () => {
      // Arrange
      const user = userEvent.setup();
      const url = instancesApiUrls.setting(INSTANCE_ID, 'user-data');
      const fetchMock = renderInstance(
        { state: 'stopped', statusChecks: null },
        {
          ...settingRoute('user-data'),
          [`GET ${url}`]: { body: { userData: '', isBinary: true } },
        },
      );
      const dialog = await openAction(user, 'Edit user data');
      expect(await dialog.findByText(/The current user data is not text/)).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();

      // Act
      await user.type(dialog.getByRole('textbox', { name: /New user data/ }), 'echo two');
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(`Successfully updated user data for ${INSTANCE_ID}`);
      expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
        { userData: 'echo two', loaded: { userData: '', isBinary: true } },
      ]);
    });

    it('should start from the current text when it is opened again after a refused save', async () => {
      // Arrange
      const user = userEvent.setup();
      const url = instancesApiUrls.setting(INSTANCE_ID, 'user-data');
      let stored = 'echo one';
      renderInstance(
        { state: 'stopped', statusChecks: null },
        {
          [`GET ${url}`]: () => ({ body: { userData: stored, isBinary: false } }),
          [`PUT ${url}`]: {
            status: 409,
            body: errorBody('ChangedSinceOpened', 'The user data changed.'),
          },
        },
      );
      const dialog = await openAction(user, 'Edit user data');
      await user.type(await dialog.findByRole('textbox', { name: /New user data/ }), ' mine');
      stored = 'echo changed elsewhere';

      // Act
      await user.click(dialog.getByRole('button', { name: 'Save' }));
      await screen.findByText('The user data changed.');
      await user.click(dialog.getByRole('button', { name: 'Cancel' }));
      const reopened = await openAction(user, 'Edit user data');

      // Assert
      expect(await reopened.findByRole('textbox', { name: /New user data/ })).toHaveValue(
        'echo changed elsewhere',
      );
    });
  });

  describe('Change resource based naming options', () => {
    it('should send only the DNS options of a running instance', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = renderInstance(
        {
          hostnameType: 'ip-name',
          resourceNameDnsARecord: false,
          resourceNameDnsAaaaRecord: false,
        },
        settingRoute('hostname-options'),
      );
      const dialog = await openAction(user, 'Change resource based naming options');
      expect(dialog.getByRole('button', { name: /Hostname type/ })).toBeDisabled();

      // Act
      await user.click(dialog.getByRole('checkbox', { name: /\(A record\)/ }));
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(
        `Successfully changed the resource based naming options of ${INSTANCE_ID}`,
      );
      expect(
        getRequestBodies(
          fetchMock,
          'PUT',
          instancesApiUrls.setting(INSTANCE_ID, 'hostname-options'),
        ),
      ).toEqual([{ resourceNameDnsARecord: true }]);
    });
  });

  describe('Manage bandwidth', () => {
    it('should give a stopped instance more EBS bandwidth', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = renderInstance(
        { state: 'stopped', statusChecks: null },
        settingRoute('bandwidth'),
      );
      const dialog = await openAction(user, 'Manage bandwidth');

      // Act
      await user.click(dialog.getByRole('button', { name: /Instance bandwidth configuration/ }));
      await user.click(await screen.findByRole('option', { name: /^EBS/ }));
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(`Successfully changed the bandwidth configuration of ${INSTANCE_ID}`);
      expect(
        getRequestBodies(fetchMock, 'PUT', instancesApiUrls.setting(INSTANCE_ID, 'bandwidth')),
      ).toEqual([{ bandwidthWeighting: 'ebs-1' }]);
    });
  });

  describe('Change CPU options', () => {
    const type = createInstanceType('t3.micro');
    const largeType = createInstanceType('t3.micro', {
      vcpus: 8,
      details: { ...type.details, cores: 4, threadsPerCore: 2 },
      launchSupport: { ...type.launchSupport, validCores: [2, 4] },
    });
    const url = instancesApiUrls.setting(INSTANCE_ID, 'cpu-options');

    it('should give a stopped instance fewer vCPUs than its type has', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = renderInstance(
        { state: 'stopped', statusChecks: null, cpuOptions: { coreCount: 4, threadsPerCore: 2 } },
        {
          ...settingRoute('cpu-options'),
          [instancesApiUrls.instanceTypes]: { body: instanceTypesBody([largeType]) },
        },
      );
      const dialog = await openAction(user, 'Change CPU options');
      expect(await dialog.findByText('4 cores, 2 threads per core')).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Change' })).toBeDisabled();

      // Act
      await user.click(dialog.getByRole('radio', { name: 'Specify CPU options' }));
      await user.click(dialog.getByRole('button', { name: /Core count/ }));
      await user.click(await screen.findByRole('option', { name: '2' }));
      expect(dialog.getByText('Active vCPUs').closest('dt')?.nextElementSibling).toHaveTextContent(
        '4',
      );
      await user.click(dialog.getByRole('button', { name: 'Change' }));

      // Assert
      await screen.findByText(`Successfully updated CPU options for ${INSTANCE_ID}`);
      expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
        { coreCount: 2, threadsPerCore: 2 },
      ]);
    });

    it('should go back to the default of the instance type', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = renderInstance(
        { state: 'stopped', statusChecks: null, cpuOptions: { coreCount: 2, threadsPerCore: 1 } },
        {
          ...settingRoute('cpu-options'),
          [instancesApiUrls.instanceTypes]: { body: instanceTypesBody([largeType]) },
        },
      );
      const dialog = await openAction(user, 'Change CPU options');
      expect(await dialog.findByRole('radio', { name: 'Specify CPU options' })).toBeChecked();

      // Act
      await user.click(dialog.getByRole('radio', { name: 'Use default CPU options' }));
      await user.click(dialog.getByRole('button', { name: 'Change' }));

      // Assert
      await screen.findByText(`Successfully updated CPU options for ${INSTANCE_ID}`);
      expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
        { coreCount: 4, threadsPerCore: 2 },
      ]);
    });

    it('should start from the counts that were set elsewhere since the page was opened', async () => {
      // Arrange
      const user = userEvent.setup();
      let cpuOptions = { coreCount: 4, threadsPerCore: 2 };
      renderInstance(
        {},
        {
          [instancesApiUrls.detail(INSTANCE_ID)]: () => ({
            body: {
              instance: createInstanceDetail({ state: 'stopped', statusChecks: null, cpuOptions }),
            },
          }),
          [instancesApiUrls.instanceTypes]: { body: instanceTypesBody([largeType]) },
        },
      );
      await screen.findByRole('heading', { level: 1, name: /Instance summary/ });
      cpuOptions = { coreCount: 2, threadsPerCore: 2 };

      // Act
      const dialog = await openAction(user, 'Change CPU options');

      // Assert
      expect(await dialog.findByRole('radio', { name: 'Specify CPU options' })).toBeChecked();
      await user.click(dialog.getByRole('radio', { name: 'Use default CPU options' }));
      expect(dialog.getByRole('button', { name: 'Change' })).toBeEnabled();
    });

    it('should not offer a default that the emulator refuses', async () => {
      // Arrange
      const user = userEvent.setup();
      const refusingType = {
        ...largeType,
        details: { ...largeType.details, cores: 8, threadsPerCore: 1 },
      };
      renderInstance(
        { state: 'stopped', statusChecks: null, cpuOptions: { coreCount: 2, threadsPerCore: 1 } },
        { [instancesApiUrls.instanceTypes]: { body: instanceTypesBody([refusingType]) } },
      );

      // Act
      const dialog = await openAction(user, 'Change CPU options');

      // Assert
      expect(await dialog.findByRole('radio', { name: 'Use default CPU options' })).toBeDisabled();
      expect(dialog.getByText(/^The emulator refuses the default/)).toBeInTheDocument();
    });
  });

  describe('Associate Elastic IP address', () => {
    it('should offer only free addresses and associate the chosen one', async () => {
      // Arrange
      const user = userEvent.setup();
      const associateUrl = `/api/ec2/elastic-ips/${ALLOCATION_ID}/associate`;
      const fetchMock = renderInstance(
        {},
        {
          [ENI_API]: {
            body: {
              networkInterfaces: [
                networkInterface({ secondaryPrivateIpAddresses: ['172.31.0.6'] }),
              ],
            },
          },
          '/api/ec2/elastic-ips': {
            body: {
              addresses: [
                elasticIp(),
                elasticIp({ allocationId: 'eipalloc-0b', publicIp: '54.0.0.41', name: 'spare' }),
                elasticIp({
                  allocationId: 'eipalloc-0c',
                  publicIp: '54.0.0.42',
                  associationId: 'eipassoc-0c',
                }),
              ],
            },
          },
          [`POST ${associateUrl}`]: { status: 201, body: { associationId: 'eipassoc-0a' } },
        },
      );
      const dialog = await openAction(user, 'Associate Elastic IP address');

      // Act
      await user.click(dialog.getByRole('button', { name: /^Elastic IP address/ }));
      expect(await screen.findAllByRole('option')).toHaveLength(2);
      await user.click(screen.getByRole('option', { name: /54\.0\.0\.40/ }));
      await user.click(await dialog.findByRole('button', { name: /Private IP address/ }));
      await user.click(await screen.findByRole('option', { name: '172.31.0.6' }));
      await user.click(dialog.getByRole('button', { name: 'Associate' }));

      // Assert
      expect(
        await screen.findByText(
          `Successfully associated the Elastic IP address with instance ${INSTANCE_ID}`,
        ),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', associateUrl)).toEqual([
        {
          instanceId: INSTANCE_ID,
          privateIpAddress: '172.31.0.6',
          allowReassociation: false,
        },
      ]);
    });
  });

  describe('Manage ENA Express', () => {
    it('should open for the interfaces of the instance, the primary one first', async () => {
      // Arrange
      const user = userEvent.setup();
      renderInstance(
        {},
        {
          [ENI_API]: {
            body: {
              networkInterfaces: [
                networkInterface({
                  networkInterfaceId: SECOND_ENI_ID,
                  attachment: createAttachment({ instanceId: INSTANCE_ID, deviceIndex: 1 }),
                }),
                networkInterface(),
              ],
            },
          },
        },
      );

      // Act
      const dialog = await openAction(user, 'Manage ENA Express');

      // Assert
      expect(dialog.getByRole('button', { name: /Network interface/ })).toHaveTextContent(ENI_ID);
      expect(
        await dialog.findByText('The instance type t3.micro does not support ENA Express.'),
      ).toBeInTheDocument();
    });
  });

  describe('Manage IP addresses', () => {
    it('should unassign one address and assign another within the type’s limit', async () => {
      // Arrange
      const user = userEvent.setup();
      const changeUrl = `${ENI_API}/${ENI_ID}/ip-addresses`;
      const fetchMock = renderInstance(
        {},
        {
          [ENI_API]: {
            body: {
              networkInterfaces: [
                networkInterface({ secondaryPrivateIpAddresses: ['172.31.0.6'] }),
              ],
            },
          },
          [`PUT ${changeUrl}`]: { status: 204 },
        },
      );
      const dialog = await openAction(user, 'Manage IP addresses');
      await dialog.findByText(/allows up to 2 IPv4 addresses/);
      const assignButton = dialog.getByRole('button', { name: 'Assign new IPv4 address' });
      expect(assignButton).toHaveAttribute('aria-disabled', 'true');
      expect(await dialog.findByText('The subnet has no IPv6 CIDR block.')).toBeInTheDocument();

      // Act
      await user.click(dialog.getByRole('button', { name: 'Unassign 172.31.0.6' }));
      await user.click(assignButton);
      const address = dialog.getByRole('textbox', { name: 'New IPv4 address 1' });
      await user.type(address, '10.0.0.9');
      expect(
        dialog.getByText("The address must be in the subnet's range, 172.31.0.0/20."),
      ).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
      await user.clear(address);
      await user.type(address, '172.31.0.9');
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Successfully updated the IP addresses of ${ENI_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', changeUrl)).toEqual([
        {
          unassignIpv4: ['172.31.0.6'],
          assignIpv4: ['172.31.0.9'],
          assignIpv4Count: 0,
          unassignIpv6: [],
          assignIpv6: [],
          assignIpv6Count: 0,
          allowReassignment: false,
        },
      ]);
    });

    it('should forget an address that was unassigned elsewhere after a refused save', async () => {
      // Arrange
      const user = userEvent.setup();
      let ipv6Addresses = ['2001:db8::4'];
      renderInstance(
        {},
        {
          [ENI_API]: () => ({ body: { networkInterfaces: [networkInterface({ ipv6Addresses })] } }),
          [`PUT ${ENI_API}/${ENI_ID}/ip-addresses`]: {
            status: 409,
            body: errorBody('ChangedSinceOpened', 'The IP addresses changed.'),
          },
        },
      );
      const dialog = await openAction(user, 'Manage IP addresses');
      await user.click(await dialog.findByRole('button', { name: 'Unassign 2001:db8::4' }));
      ipv6Addresses = [];

      // Act
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert: nothing is left to save, so the address is not sent again
      expect(await dialog.findByText('The IP addresses changed.')).toBeInTheDocument();
      expect(dialog.queryByText(/2001:db8::4/)).not.toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
    });

    it('should let EC2 choose an address of the chosen interface', async () => {
      // Arrange
      const user = userEvent.setup();
      const changeUrl = `${ENI_API}/${SECOND_ENI_ID}/ip-addresses`;
      const second = networkInterface({
        networkInterfaceId: SECOND_ENI_ID,
        privateIpAddress: '172.31.0.20',
      });
      const fetchMock = renderInstance(
        {},
        {
          [ENI_API]: {
            body: {
              networkInterfaces: [
                {
                  ...second,
                  attachment: { ...second.attachment, deviceIndex: 1 },
                },
                networkInterface(),
              ],
            },
          },
          [`PUT ${changeUrl}`]: { status: 204 },
        },
      );
      const dialog = await openAction(user, 'Manage IP addresses');
      expect(dialog.getByText('172.31.0.5', { selector: 'div' })).toBeInTheDocument();

      // Act
      await user.click(dialog.getByRole('button', { name: /Network interface/ }));
      await user.click(await screen.findByRole('option', { name: new RegExp(SECOND_ENI_ID) }));
      await user.click(dialog.getByRole('button', { name: 'Assign new IPv4 address' }));
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(`Successfully updated the IP addresses of ${SECOND_ENI_ID}`);
      expect(getRequestBodies(fetchMock, 'PUT', changeUrl)).toEqual([
        expect.objectContaining({ assignIpv4: [], assignIpv4Count: 1 }),
      ]);
    });
  });

  describe('Get Windows password', () => {
    const keyPair = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const privateKey = keyPair.privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();
    const windows = { platformDetails: 'Windows' };
    const passwordUrl = instancesApiUrls.setting(INSTANCE_ID, 'password-data');

    function passwordRoute(encryptedPassword: string) {
      return { [passwordUrl]: { body: { passwordData: { encryptedPassword, timestamp: null } } } };
    }

    it('should decrypt the password in the browser and never send the key', async () => {
      // Arrange
      const user = userEvent.setup();
      const encrypted = publicEncrypt(
        { key: keyPair.publicKey, padding: constants.RSA_PKCS1_PADDING },
        Buffer.from(PASSWORD),
      ).toString('base64');
      const fetchMock = renderInstance(windows, passwordRoute(encrypted));
      const dialog = await openAction(user, 'Get Windows password');
      const keyField = await dialog.findByRole('textbox', { name: 'Private key' });
      const otherKey = generateKeyPairSync('rsa', { modulusLength: 2048 })
        .privateKey.export({ type: 'pkcs1', format: 'pem' })
        .toString();

      // Act
      fireEvent.change(keyField, { target: { value: otherKey } });
      await user.click(dialog.getByRole('button', { name: 'Decrypt password' }));
      expect(await dialog.findByText(PRIVATE_KEY_MISMATCH_ERROR)).toBeInTheDocument();
      fireEvent.change(keyField, { target: { value: privateKey } });
      await user.click(dialog.getByRole('button', { name: 'Decrypt password' }));

      // Assert
      const result = within(await screen.findByRole('dialog', { name: 'Get Windows password' }));
      expect(await result.findByText(PASSWORD)).toBeInTheDocument();
      expect(result.getByText('Administrator')).toBeInTheDocument();
      const sent = JSON.stringify(fetchMock.mock.calls);
      expect(sent).not.toContain('PRIVATE KEY');
    });

    it('should read the key from the chosen file', async () => {
      // Arrange
      const user = userEvent.setup();
      renderInstance(windows, passwordRoute('AAAA'));
      const dialog = await openAction(user, 'Get Windows password');
      await dialog.findByRole('textbox', { name: 'Private key' });
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;

      // Act
      await user.upload(fileInput, new File([privateKey], 'my-key.pem'));

      // Assert
      expect(await dialog.findByDisplayValue(/BEGIN RSA PRIVATE KEY/)).toBeInTheDocument();
    });

    it('should say why there is no password without a key pair', async () => {
      // Arrange
      const user = userEvent.setup();
      renderInstance({ ...windows, keyName: null }, passwordRoute(''));

      // Act
      const dialog = await openAction(user, 'Get Windows password');

      // Assert
      expect(await dialog.findByText(/launched without a key pair/)).toBeInTheDocument();
    });
  });

  describe('Attach to Auto Scaling Group', () => {
    const roomyGroup = group({ name: 'web', desiredCapacity: 1, maxSize: 3 });
    const fullGroup = group({ name: 'full', desiredCapacity: 2, maxSize: 2 });
    const otherZoneGroup = group({
      name: 'west',
      desiredCapacity: 0,
      availabilityZones: ['us-east-1b'],
    });

    it('should attach the running instance to a group with room in its zone', async () => {
      // Arrange
      const user = userEvent.setup();
      const attachPath = `${groupApiPath('web')}/instances/attach`;
      const fetchMock = renderInstance(
        { state: 'running', availabilityZone: 'us-east-1a' },
        {
          [GROUPS_PATH]: { body: { autoScalingGroups: [fullGroup, otherZoneGroup, roomyGroup] } },
          [`POST ${attachPath}`]: { status: 204 },
        },
      );
      const dialog = await openAction(user, 'Attach to Auto Scaling Group');

      // Act: the only group that can take the instance is chosen already
      const select = await dialog.findByRole('button', { name: /Auto Scaling group/ });
      await waitFor(() => expect(select).toHaveTextContent('web'));
      await user.click(select);
      expect(await screen.findByRole('option', { name: /full/ })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(screen.getByRole('option', { name: /west/ })).toHaveAttribute('aria-disabled', 'true');
      await user.click(screen.getByRole('option', { name: /web/ }));
      await user.click(dialog.getByRole('button', { name: 'Attach' }));

      // Assert
      expect(
        await screen.findByText(`Successfully attached ${INSTANCE_ID} to Auto Scaling group web`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', attachPath)).toEqual([
        { instanceIds: [INSTANCE_ID] },
      ]);
    });

    it.each<[string, Partial<InstanceDetail>]>([
      ['is stopped', { state: 'stopped' }],
      [
        'is part of a group',
        { state: 'running', tags: [{ key: 'aws:autoscaling:groupName', value: 'web' }] },
      ],
    ])('should be disabled when the instance %s', async (_name, instance) => {
      // Arrange
      const user = userEvent.setup();
      renderInstance(instance);
      await screen.findByRole('heading', { level: 1, name: /Instance summary/ });

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.type(
        screen.getByRole('combobox', { name: 'Filter actions' }),
        'Attach to Auto Scaling Group',
      );

      // Assert
      expect(
        await screen.findByRole('menuitem', { name: /Attach to Auto Scaling Group/ }),
      ).toHaveAttribute('aria-disabled', 'true');
    });
  });
});
