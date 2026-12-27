import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { NETWORK_ROUTES } from '../runtime/runtime-test-data';
import {
  ADDITIONAL_SETTINGS,
  CAPACITY_API,
  createProvider,
  INSTANCE_PROFILE_ARN,
  INSTANCE_TYPES,
  KMS_KEY_ARN,
  OPERATOR_ROLE_ARN,
  PROVIDER_ID,
  RESERVATION_ID,
  SNAPSHOT_ID,
} from './capacity-test-data';

type MockRoutes = Parameters<typeof mockApi>[0];

const PAGE = '/bedrock-agentcore/capacity-providers';
const DETAILS_PAGE = `${PAGE}/${PROVIDER_ID}`;
const DUPLICATE_PAGE = `${PAGE}/create?duplicate=${PROVIDER_ID}`;
const SERVICE_ROLES = '/api/bedrock-agentcore/service-roles';
const KMS_KEYS = '/api/kms/keys?manager=customer';
const NO_INSTANCES = /starts no EC2 instances/;

function providerRoutes(overrides: MockRoutes = {}): MockRoutes {
  return {
    ...NETWORK_ROUTES,
    [CAPACITY_API.providers]: { body: { capacityProviders: [createProvider()] } },
    [CAPACITY_API.provider]: { body: { capacityProvider: createProvider() } },
    [CAPACITY_API.agentVersions]: {
      body: { agentVersions: [{ agentId: 'lc_agent-abcdefghij', version: '1', status: 'READY' }] },
    },
    [CAPACITY_API.instanceTypes]: { body: INSTANCE_TYPES },
    [CAPACITY_API.keyPairs]: { body: { keyPairs: [{ keyName: 'lc-key' }] } },
    [CAPACITY_API.instanceProfiles]: {
      body: {
        instanceProfiles: [{ instanceProfileName: 'lc-profile', arn: INSTANCE_PROFILE_ARN }],
      },
    },
    [CAPACITY_API.capacityReservations]: {
      body: {
        capacityReservations: [
          {
            capacityReservationId: RESERVATION_ID,
            name: 'lc-reserved',
            instanceType: 'm5.large',
            availabilityZone: 'us-east-1a',
            state: 'active',
          },
          {
            capacityReservationId: 'cr-00000000000000000',
            name: 'lc-over',
            instanceType: 'm5.large',
            availabilityZone: 'us-east-1a',
            state: 'cancelled',
          },
        ],
      },
    },
    [KMS_KEYS]: { body: { keys: [] } },
    [SERVICE_ROLES]: {
      body: {
        roles: [
          {
            name: 'lc-operator',
            arn: OPERATOR_ROLE_ARN,
            servicePrincipals: ['bedrock-agentcore.amazonaws.com'],
            createdAt: null,
          },
        ],
      },
    },
    ...overrides,
  };
}

const CREATED = {
  status: 201,
  body: { capacityProvider: createProvider({ name: 'lc_gpu_copy' }) },
};

const button = (name: string) => screen.getByRole('button', { name });
const textbox = (name: RegExp) => screen.getByRole('textbox', { name });

async function selectProvider(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(await screen.findByRole('radio', { name: 'Select lc_gpu' }));
}

describe('CapacityProvidersPage', () => {
  it('should list the capacity providers and say that no instance starts', async () => {
    mockApi(providerRoutes());
    renderApp(PAGE);
    const link = await screen.findByRole('link', { name: 'lc_gpu' });
    expect(link).toHaveAttribute('href', DETAILS_PAGE);
    expect(screen.getByText('Ready')).toBeVisible();
    expect(screen.getByText(NO_INSTANCES)).toBeVisible();
    expect(document.title).toBe('Capacity providers | Amazon Bedrock AgentCore | us-east-1');
  });

  it('should name the agents that stand in the way of a deletion', async () => {
    const user = userEvent.setup();
    mockApi(providerRoutes());
    renderApp(PAGE);
    await selectProvider(user);
    await user.click(button('Delete'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete capacity provider' }));
    expect(await dialog.findByText(/agents use it: lc_agent-abcdefghij\./)).toBeVisible();
    expect(dialog.getByText(new RegExp(`Its ID is ${PROVIDER_ID}`))).toBeVisible();
  });

  it('should edit the description, also after it was changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const after = createProvider({ description: 'Theirs' });
    const fetchMock = mockApi(
      providerRoutes(
        changedElsewhere({
          read: CAPACITY_API.provider,
          save: `PATCH ${CAPACITY_API.provider}`,
          before: { capacityProvider: createProvider() },
          after: { capacityProvider: after },
          saved: { status: 200, body: { capacityProvider: after } },
        }),
      ),
    );
    renderApp(PAGE);
    await selectProvider(user);
    await user.click(button('Edit'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit capacity provider' }));
    const description = await dialog.findByRole('textbox');
    const save = () => user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Act
    await user.clear(description);
    await user.type(description, 'Mine');
    await save();
    expect(await dialog.findByText('Description: Theirs')).toBeVisible();
    await save();

    // Assert
    expect(await screen.findByText('Capacity provider lc_gpu updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', CAPACITY_API.provider)).toEqual([
      { description: 'Mine', loaded: { description: 'For the shop' } },
      { description: 'Mine', loaded: { description: 'Theirs' } },
    ]);
  });
});

describe('CapacityProviderDetailsPage', () => {
  it('should show the infrastructure, the volumes and the agent versions', async () => {
    mockApi(providerRoutes());
    renderApp(DETAILS_PAGE);
    expect(await screen.findByText('Linux (x86_64)')).toBeVisible();
    const crumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    // Cloudscape draws the crumbs a second time to measure them
    expect((await crumbs.findAllByText('lc_gpu'))[0]).toBeInTheDocument();
    expect(screen.getByText('10 minutes')).toBeVisible();
    expect(screen.getByRole('row', { name: /data 20 GiB gp3/ })).toBeVisible();
    expect(screen.queryByText(/Playground does not show/)).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'lc_agent-abcdefghij' })).toHaveAttribute(
      'href',
      '/bedrock-agentcore/agents/lc_agent-abcdefghij',
    );
  });

  it('should show the additional settings and name those that have no field', async () => {
    mockApi(
      providerRoutes({
        [CAPACITY_API.provider]: {
          body: { capacityProvider: createProvider(ADDITIONAL_SETTINGS) },
        },
      }),
    );
    renderApp(DETAILS_PAGE);
    expect(await screen.findByText('Detailed')).toBeVisible();
    expect(screen.getByText('lc-key')).toBeVisible();
    expect(screen.getByText(INSTANCE_PROFILE_ARN)).toBeVisible();
    expect(screen.getByText('Capacity Reservations only')).toBeVisible();
    expect(screen.getByText(RESERVATION_ID)).toBeVisible();
    expect(screen.getByText('9,000')).toBeVisible();
    expect(screen.getByText('Not encrypted')).toBeVisible();
    expect(
      screen.getByRole('row', {
        name: `data 20 GiB gp3 5,000 300 MiB/s Encrypted ${KMS_KEY_ARN} ${SNAPSHOT_ID}`,
      }),
    ).toBeVisible();
    expect(screen.getByText(/does not show: propagated tags, CPU options\./)).toBeVisible();
  });
});

describe('CreateCapacityProviderPage', () => {
  it('should offer the instance types of the operating system and create one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      providerRoutes({
        [`POST ${SERVICE_ROLES}`]: { status: 201, body: { role: { arn: OPERATOR_ROLE_ARN } } },
        [`POST ${CAPACITY_API.providers}`]: {
          status: 201,
          body: { capacityProvider: createProvider() },
        },
      }),
    );
    renderApp(`${PAGE}/create`);
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'lc_gpu');

    // Act
    await user.click(button('Create capacity provider'));
    expect(screen.getByText('Choose at least one instance type.')).toBeVisible();
    await user.click(screen.getByRole('radio', { name: 'Linux (x86_64)' }));
    await user.click(screen.getByRole('button', { name: /Allowed instance types/ }));
    await user.click(await screen.findByRole('option', { name: /m5\.large/ }));
    expect(screen.queryByRole('option', { name: /m7g\.large/ })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /^VPC/ }));
    await user.click(await screen.findByRole('option', { name: /vpc-a/ }));
    await user.click(screen.getByRole('button', { name: /Subnets/ }));
    await user.click(await screen.findByRole('option', { name: /subnet-0a/ }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /Security groups/ }));
    await user.click(await screen.findByRole('option', { name: /sg-0a/ }));
    await user.keyboard('{Escape}');
    await user.click(button('Add volume'));
    await user.type(screen.getByPlaceholderText('data'), 'data');
    await user.type(screen.getByPlaceholderText('20'), '20');
    await user.type(textbox(/^Maximum lifetime/), '7200');
    await user.click(button('Create capacity provider'));

    // Assert
    expect(await screen.findByText('Capacity provider lc_gpu is being created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CAPACITY_API.providers)).toEqual([
      {
        name: 'lc_gpu',
        operatorRoleArn: OPERATOR_ROLE_ARN,
        operatingSystem: 'LINUX_X86_64',
        instanceTypes: ['m5.large'],
        subnetIds: ['subnet-0a'],
        securityGroupIds: ['sg-0a'],
        volumes: [{ name: 'data', sizeGiB: 20, volumeType: 'gp3' }],
        maxLifetimeSeconds: 7200,
      },
    ]);
  });

  it('should open the additional settings when a value in them is wrong', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(providerRoutes());
    renderApp(`${PAGE}/create`);
    const section = await screen.findByRole('button', { name: /^Additional settings/ });
    const isOpen = () => section.getAttribute('aria-expanded');
    expect(isOpen()).toBe('false');
    await user.click(section);
    const rootVolume = within(screen.getByRole('group', { name: 'Root volume' }));
    await user.type(rootVolume.getByRole('textbox', { name: /^IOPS/ }), '100');
    const reservation = within(screen.getByRole('group', { name: 'Capacity Reservation' }));
    await user.click(reservation.getByRole('button', { name: /^Preference/ }));
    await user.click(await screen.findByRole('option', { name: 'None' }));
    await user.type(
      reservation.getByRole('combobox', { name: /^Capacity Reservation ID/ }),
      RESERVATION_ID,
    );
    await user.click(section);
    expect(isOpen()).toBe('false');

    // Act
    await user.click(button('Create capacity provider'));

    // Assert
    expect(isOpen()).toBe('true');
    expect(rootVolume.getByText('Enter a whole number from 3,000 to 80,000.')).toBeVisible();
    expect(reservation.getByText(/^Choose Capacity Reservations only/)).toBeVisible();
  });

  it('should send the additional settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(providerRoutes({ [`POST ${CAPACITY_API.providers}`]: CREATED }));
    renderApp(DUPLICATE_PAGE);
    await user.click(await screen.findByRole('button', { name: /^Additional settings/ }));
    const launch = within(screen.getByRole('group', { name: 'Launch settings' }));
    const reservation = within(screen.getByRole('group', { name: 'Capacity Reservation' }));
    const rootVolume = within(screen.getByRole('group', { name: 'Root volume' }));
    const volume = within(screen.getByRole('group', { name: 'Volume data' }));

    // Act
    await user.click(launch.getByRole('button', { name: /^Monitoring/ }));
    await user.click(await screen.findByRole('option', { name: 'Detailed' }));
    await user.click(launch.getByRole('combobox', { name: /^SSH key pair/ }));
    await user.click(await screen.findByRole('option', { name: 'lc-key' }));
    await user.click(launch.getByRole('combobox', { name: /^IAM instance profile/ }));
    await user.click(await screen.findByRole('option', { name: /lc-profile/ }));
    await user.click(reservation.getByRole('combobox', { name: /^Capacity Reservation ID/ }));
    expect(screen.queryByRole('option', { name: /lc-over/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /lc-reserved/ }));
    await user.click(rootVolume.getByRole('button', { name: /^Encryption/ }));
    await user.click(await screen.findByRole('option', { name: 'Not encrypted' }));
    await user.type(volume.getByRole('textbox', { name: /^Throughput/ }), '300');
    await user.type(volume.getByRole('textbox', { name: /^Snapshot ID/ }), SNAPSHOT_ID);
    await user.click(button('Create capacity provider'));

    // Assert
    expect(await screen.findByText(/is being created\./)).toBeVisible();
    const [sent] = getRequestBodies(fetchMock, 'POST', CAPACITY_API.providers);
    expect(sent).toMatchObject({
      monitoring: 'DETAILED',
      keyPairName: 'lc-key',
      instanceProfileArn: INSTANCE_PROFILE_ARN,
      capacityReservation: { id: RESERVATION_ID },
      rootVolume: { volumeType: 'gp3', encrypted: false, freeSpaceGiB: 30 },
      volumes: [
        { name: 'data', sizeGiB: 20, volumeType: 'gp3', throughput: 300, snapshotId: SNAPSHOT_ID },
      ],
    });
  });

  it('should duplicate every setting, also of a renamed volume and a deleted source', async () => {
    // Arrange
    const user = userEvent.setup();
    const provider = createProvider(ADDITIONAL_SETTINGS);
    const fetchMock = mockApi(
      providerRoutes({
        [CAPACITY_API.provider]: { body: { capacityProvider: provider } },
        [`POST ${CAPACITY_API.providers}`]: CREATED,
      }),
    );
    renderApp(PAGE);
    await selectProvider(user);

    // Act
    await user.click(button('Duplicate'));
    await waitFor(() => expect(textbox(/^Name/)).toHaveValue('lc_gpu_copy'));
    expect(
      screen.getByText(/also gets the settings of lc_gpu .*: propagated tags, CPU options\./),
    ).toBeVisible();
    const volumeName = screen.getByPlaceholderText('data');
    await user.clear(volumeName);
    await user.type(volumeName, 'data2');
    await user.click(button('Create capacity provider'));

    // Assert
    expect(await screen.findByText(/lc_gpu_copy is being created\./)).toBeVisible();
    // The whole copy is in the request, so the API needs nothing of the source
    expect(getRequestBodies(fetchMock, 'POST', CAPACITY_API.providers)).toEqual([
      {
        name: 'lc_gpu_copy',
        description: 'For the shop',
        operatorRoleArn: OPERATOR_ROLE_ARN,
        operatingSystem: 'LINUX_X86_64',
        instanceTypes: ['m5.*'],
        subnetIds: ['subnet-0a'],
        securityGroupIds: ['sg-0a'],
        monitoring: 'DETAILED',
        keyPairName: 'lc-key',
        instanceProfileArn: INSTANCE_PROFILE_ARN,
        capacityReservation: { preference: 'capacity-reservations-only', id: RESERVATION_ID },
        rootVolume: { volumeType: 'io2', iops: 9000, encrypted: false, freeSpaceGiB: 30 },
        volumes: [
          {
            name: 'data2',
            sizeGiB: 20,
            volumeType: 'gp3',
            iops: 5000,
            throughput: 300,
            encrypted: true,
            kmsKeyArn: KMS_KEY_ARN,
            snapshotId: SNAPSHOT_ID,
          },
        ],
        idleInstanceTimeoutSeconds: 600,
        otherLaunchSettings: ADDITIONAL_SETTINGS.otherLaunchSettings,
      },
    ]);
  });

  it('should drop only IOPS and throughput with another volume type, and say so', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      providerRoutes({
        [CAPACITY_API.provider]: {
          body: { capacityProvider: createProvider(ADDITIONAL_SETTINGS) },
        },
        [`POST ${CAPACITY_API.providers}`]: CREATED,
      }),
    );
    renderApp(DUPLICATE_PAGE);

    // Act
    // The other one belongs to the root volume
    const [volumeType] = await screen.findAllByRole('button', { name: /Volume type/ });
    await user.click(volumeType!);
    await user.click(await screen.findByRole('option', { name: 'st1' }));
    expect(
      screen.getByText('Removed: 5000 IOPS and 300 MiB/s, which belonged to the type gp3.'),
    ).toBeVisible();
    await user.click(button('Create capacity provider'));

    // Assert
    expect(await screen.findByText(/is being created\./)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CAPACITY_API.providers)).toMatchObject([
      {
        volumes: [
          {
            name: 'data',
            sizeGiB: 20,
            volumeType: 'st1',
            encrypted: true,
            kmsKeyArn: KMS_KEY_ARN,
            snapshotId: SNAPSHOT_ID,
          },
        ],
      },
    ]);
  });
});
