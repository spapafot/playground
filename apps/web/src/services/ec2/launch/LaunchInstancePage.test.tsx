import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createReservation, RESERVATION_ID } from '../capacity-reservations/reservations-test-data';
import { createHost, HOST_ID } from '../dedicated-hosts/dedicated-hosts-test-data';
import { ec2Paths } from '../ec2-paths';
import {
  createInstanceDetail,
  createInstanceSummary,
  INSTANCE_ID,
} from '../instances/instances-test-data';
import type { LaunchTemplateData } from '../launch-templates/launch-templates-types';
import {
  allTrafficFromDefault,
  allTrafficOut,
  createGroup,
} from '../security-groups/security-group-test-data';
import { armImage, image, windowsImage } from '../volumes/ebs-test-data';
import {
  AL2023_TITLE,
  AVAILABLE_INTERFACE,
  DEFAULT_GROUP_ID,
  LAUNCH_RESULT,
  SUBNETS,
  SUBNET_A,
  SUBNET_C,
  TEMPLATE_ID,
  VPC_ID,
  emptyTemplateData,
  emptyTemplateInterface,
  launchApiUrls,
  launchFormRoutes,
  launchTemplate,
} from './launch-test-data';
// The routes load both pages on demand. Under load that can take longer than a query waits, so
// they are loaded before the tests.
import '../instances/InstanceListPage';
import './LaunchInstancePage';

type User = ReturnType<typeof userEvent.setup>;

async function chooseKeyPair(user: User, keyName: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: /^Key pair name/ }));
  await user.click(await screen.findByRole('option', { name: new RegExp(`^${keyName}`) }));
}

async function launch(user: User): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Launch instance' }));
}

function templateLaunchRoutes(data: LaunchTemplateData) {
  return launchFormRoutes({
    [launchApiUrls.templates]: {
      body: { launchTemplates: [{ ...launchTemplate(data), versions: undefined }] },
    },
    [launchApiUrls.template(TEMPLATE_ID)]: { body: { launchTemplate: launchTemplate(data) } },
    [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT },
  });
}

async function waitForTemplateVersion() {
  await screen.findByText(AL2023_TITLE);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /^Source template version/ })).toHaveTextContent(
      '1 (Default)',
    ),
  );
}

/** A gzip header: user data that is not text. */
const BINARY_USER_DATA = 'H4sIAP/+';
const INSTANCE_DATA = emptyTemplateData({
  imageId: 'ami-0000000000000004c',
  instanceType: 't3.micro',
  keyName: 'deploy',
  subnetId: SUBNET_A,
  securityGroupIds: [DEFAULT_GROUP_ID],
  monitoring: false,
  autoRecovery: 'disabled',
  tagSpecifications: [{ resourceType: 'instance', tags: [{ key: 'Name', value: 'web' }] }],
  userData: BINARY_USER_DATA,
});

describe('LaunchInstancePage', () => {
  it('should launch the default AMI and type into a new launch-wizard group', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({ [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT } }),
    );
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await user.type(screen.getByPlaceholderText('e.g. My Web Server'), 'web');
    await chooseKeyPair(user, 'deploy');
    await user.click(screen.getByRole('checkbox', { name: /Allow HTTPS traffic/ }));

    // Act
    await launch(user);

    // Assert
    expect(
      await screen.findByText(/Successfully initiated launch of instance/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'i-0000000000000002b' })).toBeInTheDocument();
    expect(screen.getByText('Launch log')).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch) as Array<{
      createSecurityGroup: { description: string };
    }>;
    expect(body).toEqual({
      count: 1,
      settings: {
        imageId: 'ami-0000000000000004c',
        instanceType: 't3.micro',
        keyName: 'deploy',
        rootVolume: {
          deviceName: '/dev/xvda',
          sizeGiB: 8,
          volumeType: 'gp3',
          iops: 3000,
          throughput: 125,
          encrypted: false,
          deleteOnTermination: true,
        },
        tagSpecifications: [{ resourceType: 'instance', tags: [{ key: 'Name', value: 'web' }] }],
        shutdownBehavior: 'stop',
        metadataOptions: {
          httpEndpoint: 'enabled',
          httpTokens: 'required',
          httpPutResponseHopLimit: 2,
        },
      },
      pickSubnet: { vpcId: VPC_ID, instanceType: 't3.micro' },
      createSecurityGroup: {
        groupName: 'launch-wizard-2',
        description: body?.createSecurityGroup.description,
        vpcId: VPC_ID,
        ingress: [
          { port: 22, cidr: '0.0.0.0/0' },
          { port: 443, cidr: '0.0.0.0/0' },
        ],
      },
    });
    expect(body?.createSecurityGroup.description).toMatch(/^launch-wizard-2 created \d{4}-/);
  });

  it('should open the RDP port in the place of the SSH port for a Windows AMI', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({ [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT } }),
    );
    renderApp(ec2Paths.launchInstance({ imageId: windowsImage().imageId }));
    await chooseKeyPair(user, 'deploy');
    expect(
      await screen.findByRole('checkbox', { name: /Allow RDP traffic from/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Allow SSH/ })).not.toBeInTheDocument();

    // Act
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toMatchObject([
      { createSecurityGroup: { ingress: [{ port: 3389, cidr: '0.0.0.0/0' }] } },
    ]);
  });

  it('should launch with the volumes added to the root volume and without the removed one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({ [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT } }),
    );
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await chooseKeyPair(user, 'deploy');
    await user.click(screen.getByRole('button', { name: 'Add new volume' }));
    await user.click(screen.getByRole('button', { name: 'Add new volume' }));
    await user.click(screen.getByRole('button', { name: 'Remove /dev/sdf' }));
    const size = screen.getByRole('spinbutton', { name: 'Storage size for /dev/sdg' });
    await user.clear(size);
    await user.type(size, '20');
    expect(screen.getByText('2 volume(s) - 28 GiB')).toBeInTheDocument();

    // Act
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch) as Array<{
      settings: Record<string, unknown>;
    }>;
    expect(body?.settings.additionalVolumes).toEqual([
      {
        deviceName: '/dev/sdg',
        sizeGiB: 20,
        volumeType: 'gp3',
        iops: 3000,
        throughput: 125,
        encrypted: false,
        deleteOnTermination: true,
      },
    ]);
  });

  it('should give the size and the type of the root volume their own IDs', async () => {
    // Arrange
    mockApi(launchFormRoutes());

    // Act
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);

    // Assert
    const size = screen.getByRole('spinbutton', { name: 'Storage size for /dev/xvda' });
    const volumeType = screen.getByRole('button', { name: /^Volume type/ });
    expect(size.id).not.toBe('');
    expect(volumeType.id).not.toBe(size.id);
  });

  it('should keep a typed root size that is also the size of the AMI in between', async () => {
    // Arrange
    const user = userEvent.setup();
    const windows = windowsImage();
    const root = { ...windows.blockDevices[0]!, deviceName: '/dev/sda1', volumeSizeGiB: 30 };
    mockApi(
      launchFormRoutes({
        '/api/ec2/images?scope=public': {
          body: { images: [image(), { ...windows, blockDevices: [root] }] },
        },
      }),
    );
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    const size = () => screen.getByRole('spinbutton', { name: /^Storage size for/ });
    await user.clear(size());
    await user.type(size(), '30');

    // Act
    await user.click(screen.getByRole('radio', { name: 'Windows' }));
    await waitFor(() => expect(size()).toHaveAccessibleName('Storage size for /dev/sda1'));
    await user.click(screen.getByRole('radio', { name: 'Amazon Linux' }));

    // Assert
    await waitFor(() => expect(size()).toHaveAccessibleName('Storage size for /dev/xvda'));
    expect(size()).toHaveValue(30);
  });

  it('should separate "read more" from the AMI ID in the Summary', async () => {
    // Arrange
    mockApi(launchFormRoutes());

    // Act
    renderApp(ec2Paths.launchInstance());

    // Assert
    const readMore = await screen.findByRole('button', { name: 'read more' });
    expect(readMore.parentElement).toHaveTextContent(/read more ami-/);
  });

  it('should open the advanced view on a device name that is taken', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(launchFormRoutes());
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await user.click(screen.getByRole('button', { name: 'Advanced' }));
    await user.click(screen.getByRole('button', { name: 'Add new volume' }));
    const device = screen.getByRole('textbox', { name: 'Device name' });
    await user.clear(device);
    await user.type(device, '/dev/xvda');
    await user.click(screen.getByRole('button', { name: 'Simple' }));

    // Act
    await launch(user);

    // Assert
    expect(
      await screen.findByText('Another volume of this instance uses the device name.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([]);
  });

  it('should launch as a Spot Instance and forget the credits a new type does not have', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({ [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT } }),
    );
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await chooseKeyPair(user, 'deploy');
    await user.click(screen.getByText('Advanced details'));
    await user.click(screen.getByRole('button', { name: /^Credit specification/ }));
    await user.click(await screen.findByRole('option', { name: 'Unlimited' }));
    await user.click(screen.getByRole('button', { name: /^Instance type/ }));
    await user.click(await screen.findByRole('option', { name: /^m5\.large/ }));
    expect(
      screen.getByText('Credit specification is not supported with the selected instance type.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Stop protection/ }));
    await user.click(await screen.findByRole('option', { name: 'Enable' }));
    await user.click(screen.getByRole('radio', { name: /^Spot instances/ }));
    await user.click(screen.getByText('Customize Spot Instance options'));
    await user.type(
      screen.getByRole('textbox', { name: 'Maximum price (per instance/hour)' }),
      '0.05',
    );

    // Act
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch) as Array<{
      settings: Record<string, unknown>;
    }>;
    expect(body?.settings).toMatchObject({
      instanceType: 'm5.large',
      stopProtection: true,
      spot: { maxPrice: '0.05' },
    });
    expect(body?.settings).not.toHaveProperty('cpuCredits');
  });

  it('should launch into the interruptible Capacity Reservation that was chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const lentId = 'cr-0000000000000000b';
    const fetchMock = mockApi(
      launchFormRoutes({
        [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT },
        '/api/ec2/capacity-reservations': {
          body: {
            capacityReservations: [
              createReservation({ name: 'on demand' }),
              createReservation({
                capacityReservationId: lentId,
                name: 'lent',
                availabilityZone: 'us-east-1b',
                availableInstanceCount: 1,
                sourceCapacityReservationId: RESERVATION_ID,
              }),
            ],
          },
        },
      }),
    );
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await chooseKeyPair(user, 'deploy');
    await user.click(screen.getByText('Advanced details'));
    expect(screen.queryByRole('radio', { name: /^Capacity Blocks/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^Interruptible Capacity Reservations/ }));

    // Act
    await launch(user);
    expect(await screen.findByText('Select a Capacity Reservation.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Capacity Reservation ID/ }));
    expect(screen.queryByRole('option', { name: /on demand/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /lent/ }));
    const count = screen.getByRole('spinbutton', { name: /Number of instances/ });
    await user.clear(count);
    await user.type(count, '2');
    await launch(user);
    expect(
      await screen.findByText('The Capacity Reservation has room for 1 more instance.'),
    ).toBeInTheDocument();
    await user.clear(count);
    await user.type(count, '1');
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch) as Array<{
      settings: Record<string, unknown>;
      pickSubnet: unknown;
    }>;
    // The launch must land in the zone of the reservation
    expect(body?.pickSubnet).toMatchObject({ availabilityZone: 'us-east-1b' });
    expect(body?.settings).toMatchObject({
      reservedMarket: 'interruptible-capacity-reservation',
      capacityReservation: { capacityReservationId: lentId },
    });
  });

  it('should run fewer threads when CPU options are specified', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({ [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT } }),
    );
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await chooseKeyPair(user, 'deploy');
    await user.click(screen.getByText('Advanced details'));
    await user.click(screen.getByRole('radio', { name: 'Specify CPU options' }));
    await user.click(screen.getByRole('button', { name: /^Threads per core/ }));
    await user.click(await screen.findByRole('option', { name: '1' }));

    // Act
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch) as Array<{
      settings: Record<string, unknown>;
    }>;
    expect(body?.settings.cpuOptions).toEqual({ coreCount: 1, threadsPerCore: 1 });
  });

  it('should take a type of the instance type finder that runs the AMI', async () => {
    // Arrange
    const user = userEvent.setup();
    const searchUrl = '/api/ec2/instance-types/search';
    const fetchMock = mockApi(
      launchFormRoutes({ [`POST ${searchUrl}`]: { body: { instanceTypes: ['m5.large'] } } }),
    );
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await user.click(await screen.findByRole('button', { name: /^Get advice/ }));
    const name = 'Get advice on instance type selection';
    const fields = within(await screen.findByRole('dialog', { name }));

    // Act
    await user.click(fields.getByRole('button', { name: 'Get instance type advice' }));
    await user.click(await screen.findByRole('radio', { name: 'Select m5.large' }));
    await user.click(screen.getByRole('button', { name: 'Select instance type' }));

    // Assert
    expect(screen.queryByRole('dialog', { name })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Instance type/ })).toHaveTextContent('m5.large');
    expect(getRequestBodies(fetchMock, 'POST', searchUrl)).toEqual([{ architecture: 'x86_64' }]);
  });

  it('should ask for a key pair and launch without one when told to', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({ [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT } }),
    );
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await launch(user);
    const dialog = await screen.findByRole('dialog', {
      name: 'Select an existing key pair or create a key pair',
    });

    // Act
    await user.click(within(dialog).getByRole('radio', { name: 'Proceed without key pair' }));
    await user.click(within(dialog).getByRole('button', { name: 'Launch instance' }));

    // Assert
    expect(await screen.findByText(/Successfully initiated launch/)).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch) as Array<{
      settings: { keyName?: string };
    }>;
    expect(body?.settings.keyName).toBeUndefined();
  });

  it('should keep the form and show the emulator error when the launch fails', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      launchFormRoutes({
        [`POST ${launchApiUrls.launch}`]: {
          status: 400,
          body: errorBody('InstanceLimitExceeded', 'You have requested more instances.'),
        },
      }),
    );
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await chooseKeyPair(user, 'deploy');

    // Act
    await launch(user);

    // Assert
    const message = await screen.findByText('You have requested more instances.');
    // At the top, with the focus: the button is far below in the Summary
    expect(document.activeElement).toContainElement(message);
    const name = screen.getByRole('textbox', { name: 'Name' });
    expect(message.compareDocumentPosition(name)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole('button', { name: 'Launch instance' })).toBeInTheDocument();
  });

  it('should open a closed section with an error and focus the field while it is fixed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(launchFormRoutes());
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await chooseKeyPair(user, 'deploy');
    await user.click(screen.getByText('Advanced details'));
    await user.click(screen.getByRole('radio', { name: /^Spot instances/ }));
    const options = screen.getByRole('button', { name: 'Customize Spot Instance options' });
    await user.click(options);
    const price = screen.getByRole('textbox', { name: 'Maximum price (per instance/hour)' });
    await user.type(price, '0.05x');
    await user.click(options);
    await user.click(screen.getByRole('button', { name: 'Advanced details' }));

    // Act
    await launch(user);

    // Assert
    await waitFor(() => expect(price).toHaveFocus());
    expect(options).toHaveAttribute('aria-expanded', 'true');

    // Act: the section stays open once the error is gone
    await user.keyboard('{Backspace}');

    // Assert
    expect(price).toHaveValue('0.05');
    expect(options).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Advanced details' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('should refuse a subnet whose zone does not offer the instance type', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(launchFormRoutes());
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await chooseKeyPair(user, 'deploy');
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(await screen.findByRole('button', { name: /^Subnet/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_C) }));

    // Act
    await launch(user);

    // Assert
    expect(
      await screen.findByText(
        'The instance type t3.micro is not offered in us-east-1c, the zone of this subnet. Choose a subnet in us-east-1a, us-east-1b.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([]);
  });

  describe('onto a Dedicated Host', () => {
    const armHost = createHost({
      availabilityZone: 'us-east-1c',
      instanceFamily: 't4g',
      instanceType: null,
      capacity: [
        { instanceType: 't4g.nano', available: 0, total: 4 },
        { instanceType: 't4g.micro', available: 2, total: 4 },
      ],
    });
    const hostRoutes = {
      '/api/ec2/dedicated-hosts': { body: { dedicatedHosts: [armHost] } },
      [`/api/ec2/dedicated-hosts/${HOST_ID}`]: { body: { dedicatedHost: armHost } },
      [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT },
    };

    it('should start with the host, a type that fits on it and an AMI for the type', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(launchFormRoutes(hostRoutes));
      renderApp(ec2Paths.launchInstance({ hostId: HOST_ID }));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: /^Instance type/ })).toHaveTextContent(
          't4g.micro',
        ),
      );
      await screen.findByText(AL2023_TITLE);
      expect(screen.getByRole('button', { name: /^Tenancy host ID/ })).toHaveTextContent(HOST_ID);
      await chooseKeyPair(user, 'deploy');
      const count = screen.getByRole('spinbutton', { name: /Number of instances/ });

      // Act
      await user.clear(count);
      await user.type(count, '3');
      await launch(user);
      expect(
        await screen.findByText('The Dedicated Host has room for 2 more instances.'),
      ).toBeInTheDocument();
      await user.clear(count);
      await user.type(count, '2');
      await launch(user);

      // Assert
      await screen.findByText(/Successfully initiated launch/);
      const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch);
      expect(body).toMatchObject({
        count: 2,
        settings: {
          imageId: armImage().imageId,
          instanceType: 't4g.micro',
          tenancy: 'host',
          hostId: HOST_ID,
        },
        // The launch must land in the zone of the host
        pickSubnet: { availabilityZone: 'us-east-1c' },
      });
    });

    it('should start with the type of the Instance types list and an AMI for it', async () => {
      // Arrange
      mockApi(launchFormRoutes(hostRoutes));

      // Act
      renderApp(ec2Paths.launchInstance({ instanceType: 't4g.micro' }));

      // Assert
      await waitFor(() =>
        expect(screen.getByRole('button', { name: /^Instance type/ })).toHaveTextContent(
          't4g.micro',
        ),
      );
      expect(await screen.findByText(AL2023_TITLE)).toBeInTheDocument();
      expect(screen.getAllByText(armImage().imageId).length).toBeGreaterThan(0);
    });

    it('should ask for a host and refuse one that does not take the type', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(launchFormRoutes(hostRoutes));
      renderApp(ec2Paths.launchInstance({ hostId: HOST_ID }));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: /^Instance type/ })).toHaveTextContent(
          't4g.micro',
        ),
      );
      await chooseKeyPair(user, 'deploy');

      // Act
      await user.click(screen.getByRole('button', { name: /^Instance type/ }));
      await user.click(await screen.findByRole('option', { name: /^t4g\.small/ }));
      await launch(user);

      // Assert
      expect(
        await screen.findByText(
          'The Dedicated Host cannot hold this instance. Select another one.',
        ),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([]);
    });
  });

  it('should show and launch the tags that a template sets for each resource type', async () => {
    // Arrange
    const user = userEvent.setup();
    const data = emptyTemplateData({
      imageId: 'ami-0000000000000004c',
      instanceType: 't3.micro',
      keyName: 'deploy',
      tagSpecifications: [
        { resourceType: 'instance', tags: [{ key: 'Name', value: 'web' }] },
        { resourceType: 'volume', tags: [{ key: 'Name', value: 'web-vol' }] },
      ],
    });
    const fetchMock = mockApi(templateLaunchRoutes(data));
    renderApp(ec2Paths.launchInstance({ launchTemplateId: TEMPLATE_ID, version: '1' }));
    await waitForTemplateVersion();

    // Act
    expect(await screen.findByRole('textbox', { name: 'Tag 2 value' })).toHaveValue('web-vol');
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([
      expect.objectContaining({
        settings: expect.objectContaining({
          tagSpecifications: data.tagSpecifications,
        }) as unknown,
      }),
    ]);
  });

  it.each([
    {
      order: 'the volumes before the instances',
      tagSpecifications: [
        { resourceType: 'volume', tags: [{ key: 'Name', value: 'data' }] },
        { resourceType: 'instance', tags: [{ key: 'Name', value: 'web' }] },
      ],
    },
    {
      order: 'only the volumes',
      tagSpecifications: [{ resourceType: 'volume', tags: [{ key: 'Name', value: 'data' }] }],
    },
  ])(
    'should show the name in the tag rows when a template names $order',
    async ({ tagSpecifications }) => {
      // Arrange
      const data = emptyTemplateData({
        imageId: 'ami-0000000000000004c',
        instanceType: 't3.micro',
        tagSpecifications,
      });
      mockApi(templateLaunchRoutes(data));

      // Act
      renderApp(ec2Paths.launchInstance({ launchTemplateId: TEMPLATE_ID, version: '1' }));
      await waitForTemplateVersion();

      // Assert
      expect(await screen.findByRole('textbox', { name: 'Tag 1 value' })).toHaveValue('data');
      expect(screen.queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument();
    },
  );

  it('should create the security group in the VPC of the subnet of the template', async () => {
    // Arrange
    const user = userEvent.setup();
    const otherVpcId = 'vpc-0000000000000000b';
    const otherSubnet = { ...SUBNETS[0]!, subnetId: 'subnet-0000000000000000f', vpcId: otherVpcId };
    const data = emptyTemplateData({
      imageId: 'ami-0000000000000004c',
      instanceType: 't3.micro',
      keyName: 'deploy',
      subnetId: otherSubnet.subnetId,
      securityGroupIds: [DEFAULT_GROUP_ID],
    });
    const fetchMock = mockApi({
      ...templateLaunchRoutes(data),
      '/api/ec2/network/subnets': { body: { subnets: [...SUBNETS, otherSubnet] } },
      [`/api/ec2/network/subnets?vpcId=${otherVpcId}`]: { body: { subnets: [otherSubnet] } },
      [`/api/ec2/network/security-groups?vpcId=${otherVpcId}`]: { body: { securityGroups: [] } },
    });
    renderApp(ec2Paths.launchInstance({ launchTemplateId: TEMPLATE_ID, version: '1' }));
    await waitForTemplateVersion();

    // Act
    expect(await screen.findByText(otherVpcId)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Create security group' }));
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch) as Array<{
      settings: { subnetId: string };
      createSecurityGroup: { vpcId: string };
    }>;
    expect(body?.settings.subnetId).toBe(otherSubnet.subnetId);
    expect(body?.createSecurityGroup.vpcId).toBe(otherVpcId);
  });

  it('should encrypt the root volume of a template with hibernation', async () => {
    // Arrange
    const user = userEvent.setup();
    const data = emptyTemplateData({
      imageId: 'ami-0000000000000004c',
      instanceType: 't3.micro',
      keyName: 'deploy',
      hibernation: true,
    });
    const fetchMock = mockApi(templateLaunchRoutes(data));
    renderApp(ec2Paths.launchInstance({ launchTemplateId: TEMPLATE_ID, version: '1' }));
    await waitForTemplateVersion();

    // Act
    expect(await screen.findByText('Root volume, 3000 IOPS, Encrypted')).toBeInTheDocument();
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch) as Array<{
      settings: { rootVolume: { encrypted: boolean } };
      source: { settings: { rootVolume: { encrypted: boolean } } };
    }>;
    expect(body?.settings.rootVolume.encrypted).toBe(true);
    // The API sends what differs from the loaded settings
    expect(body?.source.settings.rootVolume.encrypted).toBe(false);
  });

  it('should launch a template that changes a data volume of its AMI', async () => {
    // Arrange
    const user = userEvent.setup();
    const [rootDevice] = image().blockDevices;
    const dataDevice = { ...rootDevice!, volumeSizeGiB: 5 };
    const data = emptyTemplateData({
      imageId: 'ami-0000000000000004c',
      instanceType: 't3.micro',
      keyName: 'deploy',
      blockDevices: [
        {
          deviceName: '/dev/sdf',
          snapshotId: null,
          isEbs: true,
          volumeSizeGiB: 12,
          volumeType: 'gp3',
          iops: null,
          throughput: null,
          encrypted: null,
          kmsKeyId: null,
          deleteOnTermination: null,
        },
      ],
    });
    const fetchMock = mockApi({
      ...templateLaunchRoutes(data),
      '/api/ec2/images?scope=public': {
        body: {
          images: [
            image({
              blockDevices: [
                rootDevice!,
                { ...dataDevice, deviceName: '/dev/sdf' },
                { ...dataDevice, deviceName: '/dev/sdg' },
              ],
            }),
          ],
        },
      },
    });
    renderApp(ec2Paths.launchInstance({ launchTemplateId: TEMPLATE_ID, version: '1' }));
    await waitForTemplateVersion();

    // Act
    expect(
      await screen.findByText(/^The AMI also has \/dev\/sdg \(5 GiB\)\. /),
    ).toBeInTheDocument();
    expect(screen.getByText('2 volume(s) - 20 GiB')).toBeInTheDocument();
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toHaveLength(1);
  });

  describe('with an AMI that is not public', () => {
    const OWN_IMAGE_ID = 'ami-0000000000000009a';
    const ownImage = image({
      imageId: OWN_IMAGE_ID,
      name: 'web-server-golden',
      description: null,
      ownerAlias: null,
      public: false,
      rootDeviceName: '/dev/sda1',
      blockDevices: [{ ...image().blockDevices[0]!, deviceName: '/dev/sda1', volumeSizeGiB: 20 }],
    });

    it('should launch the own AMI of the link and show its name', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        launchFormRoutes({
          [`/api/ec2/images/${OWN_IMAGE_ID}`]: { body: { image: ownImage } },
          [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT },
        }),
      );
      renderApp(ec2Paths.launchInstance({ imageId: OWN_IMAGE_ID }));

      // Act
      expect(await screen.findAllByText('web-server-golden')).not.toHaveLength(0);
      await chooseKeyPair(user, 'deploy');
      await launch(user);

      // Assert
      await screen.findByText(/Successfully initiated launch/);
      expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([
        expect.objectContaining({
          settings: expect.objectContaining({
            imageId: OWN_IMAGE_ID,
            rootVolume: expect.objectContaining({
              deviceName: '/dev/sda1',
              sizeGiB: 20,
            }) as unknown,
          }) as unknown,
        }),
      ]);
    });

    it('should say that the AMI of the link is missing and choose no other one', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        launchFormRoutes({
          [`/api/ec2/images/${OWN_IMAGE_ID}`]: {
            status: 404,
            body: errorBody('InvalidAMIID.NotFound', 'The image id does not exist'),
          },
        }),
      );
      renderApp(ec2Paths.launchInstance({ imageId: OWN_IMAGE_ID }));

      // Act
      expect(
        await screen.findByText(
          `The AMI ${OWN_IMAGE_ID} does not exist in this Region, or you have no permission to use it. Select another AMI.`,
        ),
      ).toBeInTheDocument();
      await chooseKeyPair(user, 'deploy');
      await launch(user);

      // Assert
      expect(screen.getByText('Select an AMI.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([]);
    });

    it('should not start with the AMI of the link when it is disabled', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        launchFormRoutes({
          [`/api/ec2/images/${OWN_IMAGE_ID}`]: {
            body: { image: { ...ownImage, state: 'disabled' } },
          },
        }),
      );
      renderApp(ec2Paths.launchInstance({ imageId: OWN_IMAGE_ID }));

      // Act
      expect(
        await screen.findByText(
          `The AMI ${OWN_IMAGE_ID} is disabled, so it can't launch instances. Enable it on the AMIs page or select another AMI.`,
        ),
      ).toBeInTheDocument();
      await chooseKeyPair(user, 'deploy');
      await launch(user);

      // Assert
      expect(screen.getByText('Select an AMI.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([]);
    });

    it('should say that the AMI of the link is missing when its ID is not one', async () => {
      // Arrange
      mockApi(launchFormRoutes());

      // Act
      renderApp(ec2Paths.launchInstance({ imageId: 'nonsense' }));

      // Assert
      expect(
        await screen.findByText(
          'The AMI nonsense does not exist in this Region, or you have no permission to use it. Select another AMI.',
        ),
      ).toBeInTheDocument();
    });

    it('should size the root volume of a copied instance after its own AMI', async () => {
      // Arrange
      mockApi(
        launchFormRoutes({
          [`/api/ec2/images/${OWN_IMAGE_ID}`]: { body: { image: ownImage } },
          [`/api/ec2/instances/${INSTANCE_ID}`]: {
            body: { instance: createInstanceDetail({ vpcId: VPC_ID }) },
          },
          [launchApiUrls.instanceData(INSTANCE_ID)]: {
            body: { data: { ...INSTANCE_DATA, imageId: OWN_IMAGE_ID } },
          },
        }),
      );

      // Act
      renderApp(ec2Paths.launchInstance({ fromInstanceId: INSTANCE_ID }));

      // Assert
      expect(await screen.findAllByText(/^web-server-golden/)).not.toHaveLength(0);
      expect(screen.getByText('1 volume(s) - 20 GiB')).toBeInTheDocument();
    });
  });

  it('should copy the instance settings for "Launch more like this"', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({
        [`/api/ec2/instances/${INSTANCE_ID}`]: {
          body: { instance: createInstanceDetail({ vpcId: VPC_ID }) },
        },
        [launchApiUrls.instanceData(INSTANCE_ID)]: { body: { data: INSTANCE_DATA } },
        [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT },
      }),
    );
    renderApp(ec2Paths.launchInstance({ fromInstanceId: INSTANCE_ID }));
    await screen.findByText(AL2023_TITLE);
    expect(
      screen.getByText(
        /Its storage, its additional network interfaces and its IPv6 addresses and prefixes are not copied/,
      ),
    ).toBeInTheDocument();

    // Act
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch) as Array<{
      settings: Record<string, unknown>;
      source: unknown;
      createSecurityGroup?: unknown;
      pickSubnet?: unknown;
    }>;
    expect(body?.settings).toMatchObject({
      imageId: 'ami-0000000000000004c',
      keyName: 'deploy',
      subnetId: SUBNET_A,
      securityGroupIds: [DEFAULT_GROUP_ID],
      tagSpecifications: [{ resourceType: 'instance', tags: [{ key: 'Name', value: 'web' }] }],
      userData: BINARY_USER_DATA,
      monitoring: false,
      autoRecovery: 'disabled',
    });
    // The source lets the API keep what the form has no field for
    expect(body?.source).toEqual({
      instanceId: INSTANCE_ID,
      settings: body?.settings,
      loaded: INSTANCE_DATA,
    });
    expect(body?.createSecurityGroup).toBeUndefined();
    expect(body?.pickSubnet).toBeUndefined();
  });

  it('should start from the current settings when a copy is opened again', async () => {
    // Arrange
    const user = userEvent.setup();
    let data = INSTANCE_DATA;
    const refusal = 'The instance changed since you opened this page.';
    mockApi(
      launchFormRoutes({
        '/api/ec2/instances': { body: { instances: [createInstanceSummary()] } },
        [`/api/ec2/instances/${INSTANCE_ID}`]: {
          body: { instance: createInstanceDetail({ vpcId: VPC_ID }) },
        },
        [launchApiUrls.instanceData(INSTANCE_ID)]: () => ({ body: { data } }),
        [`POST ${launchApiUrls.launch}`]: {
          status: 409,
          body: errorBody('ChangedSinceOpened', refusal),
        },
      }),
    );
    renderApp(ec2Paths.launchInstance({ fromInstanceId: INSTANCE_ID }));
    await screen.findByText(AL2023_TITLE);
    data = { ...INSTANCE_DATA, instanceType: 't3.small' };
    await launch(user);
    await screen.findByText(refusal);

    // Act
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(await screen.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.type(
      screen.getByRole('combobox', { name: 'Filter actions' }),
      'Launch more like this',
    );
    await user.click(await screen.findByRole('menuitem', { name: /Launch more like this/ }));

    // Assert
    await screen.findByText(AL2023_TITLE);
    expect(screen.getByRole('button', { name: /^Instance type/ })).toHaveTextContent('t3.small');
  });

  it('should refuse to launch with a key pair that no longer exists', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({
        [`/api/ec2/instances/${INSTANCE_ID}`]: {
          body: { instance: createInstanceDetail({ vpcId: VPC_ID }) },
        },
        [launchApiUrls.instanceData(INSTANCE_ID)]: {
          body: { data: { ...INSTANCE_DATA, keyName: 'deleted-key' } },
        },
      }),
    );
    renderApp(ec2Paths.launchInstance({ fromInstanceId: INSTANCE_ID }));
    await screen.findByText(AL2023_TITLE);

    // Act
    await launch(user);

    // Assert
    expect(
      await screen.findByText(
        'The key pair deleted-key does not exist. Select a key pair or create a new one.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([]);
  });

  it('should launch from a template with its settings and the changed ones', async () => {
    // Arrange
    const user = userEvent.setup();
    const data = emptyTemplateData({
      imageId: 'ami-0000000000000004c',
      instanceType: 't3.micro',
      keyName: 'deploy',
      securityGroupIds: [DEFAULT_GROUP_ID],
    });
    const fetchMock = mockApi(templateLaunchRoutes(data));
    renderApp(ec2Paths.launchInstance({ launchTemplateId: TEMPLATE_ID }));
    await waitForTemplateVersion();
    await user.click(screen.getByRole('button', { name: /^Instance type/ }));
    await user.click(await screen.findByRole('option', { name: /^t3\.small/ }));

    // Act
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    // The API compares the two and sends only the differences to EC2
    const settings = {
      imageId: 'ami-0000000000000004c',
      instanceType: 't3.micro',
      keyName: 'deploy',
      securityGroupIds: [DEFAULT_GROUP_ID],
      rootVolume: expect.objectContaining({ deviceName: '/dev/xvda', sizeGiB: 8 }) as object,
    };
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([
      {
        count: 1,
        settings: { ...settings, instanceType: 't3.small' },
        source: { launchTemplateId: TEMPLATE_ID, version: '1', settings },
        pickSubnet: { vpcId: VPC_ID, instanceType: 't3.small' },
      },
    ]);
  });

  it('should launch with a described interface and an existing one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({ [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT } }),
    );
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await chooseKeyPair(user, 'deploy');
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByText('Advanced network configuration'));
    const addButton = screen.getByRole('button', { name: 'Add network interface' });
    await user.click(addButton);
    await user.type(screen.getByRole('textbox', { name: 'Description' }), 'web');
    await user.click(addButton);
    const selects = screen
      .getAllByRole('button', { name: /^Network interface/ })
      .filter((button) => button.hasAttribute('aria-haspopup'));
    await user.click(selects[1]!);
    await user.click(await screen.findByRole('option', { name: /^eni-0000000000000000a/ }));

    // Act
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch) as Array<{
      settings: Record<string, unknown>;
    }>;
    expect(body?.settings.primaryInterface).toEqual({
      description: 'web',
      deleteOnTermination: true,
    });
    expect(body?.settings.additionalInterfaces).toEqual([
      { networkInterfaceId: 'eni-0000000000000000a' },
    ]);
  });

  it('should put a new interface into the subnet of an existing first one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({
        '/api/ec2/network-interfaces': {
          body: {
            networkInterfaces: [
              { ...AVAILABLE_INTERFACE, subnetId: SUBNET_C, availabilityZone: 'us-east-1c' },
            ],
          },
        },
        [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT },
      }),
    );
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await chooseKeyPair(user, 'deploy');
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByText('Advanced network configuration'));
    const addButton = screen.getByRole('button', { name: 'Add network interface' });
    await user.click(addButton);
    await user.click(addButton);
    const [firstSelect] = screen
      .getAllByRole('button', { name: /^Network interface/ })
      .filter((button) => button.hasAttribute('aria-haspopup'));
    await user.click(firstSelect!);
    await user.click(await screen.findByRole('option', { name: /^eni-0000000000000000a/ }));

    // Act
    await user.click(screen.getByRole('button', { name: /^Subnet/ }));
    const offered = (await screen.findAllByRole('option')).map((option) => option.textContent);
    await user.keyboard('{Escape}');
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    // The other subnet is in us-east-1a, where the existing interface is not
    expect(offered).toHaveLength(2);
    expect(offered[1]).toContain(SUBNET_C);
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch) as Array<{
      settings: Record<string, unknown>;
    }>;
    expect(body?.settings.primaryInterface).toEqual({
      networkInterfaceId: 'eni-0000000000000000a',
    });
    expect(body?.settings.additionalInterfaces).toEqual([
      { subnetId: SUBNET_C, deleteOnTermination: true },
    ]);
  });

  it('should show an error of a hidden network interface field', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(launchFormRoutes());
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await chooseKeyPair(user, 'deploy');
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByText('Advanced network configuration'));
    await user.click(screen.getByRole('button', { name: 'Add network interface' }));
    await user.type(screen.getByRole('textbox', { name: 'Primary IP' }), 'web');
    // The first Cancel closes the edit view, the second leaves the page
    await user.click(screen.getAllByRole('button', { name: 'Cancel' })[0]!);

    // Act
    await launch(user);

    // Assert
    expect(
      await screen.findByText('Enter an IPv4 address, such as 172.31.0.10.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([]);
  });

  it('should compare the rules of the chosen security groups', async () => {
    // Arrange
    const user = userEvent.setup();
    const group = createGroup({
      groupId: DEFAULT_GROUP_ID,
      groupName: 'default',
      inboundRules: [allTrafficFromDefault],
      outboundRules: [allTrafficOut],
    });
    mockApi(
      launchFormRoutes({
        [`/api/ec2/security-groups/${DEFAULT_GROUP_ID}`]: { body: { securityGroup: group } },
      }),
    );
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    await user.click(screen.getByRole('radio', { name: 'Select existing security group' }));
    expect(screen.getByRole('button', { name: 'Compare security group rules' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /^Common security groups/ }));
    await user.click(await screen.findByRole('option', { name: /^default/ }));
    await user.keyboard('{Escape}');

    // Act
    await user.click(screen.getByRole('button', { name: 'Compare security group rules' }));

    // Assert
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Compare security group rules' }),
    );
    expect(await dialog.findByText('Inbound')).toBeInTheDocument();
    expect(dialog.getAllByText(`default (${DEFAULT_GROUP_ID})`).length).toBeGreaterThan(0);
  });

  it('should put a new security group on the interface of the template', async () => {
    // Arrange
    const user = userEvent.setup();
    const data = emptyTemplateData({
      imageId: 'ami-0000000000000004c',
      instanceType: 't3.micro',
      keyName: 'deploy',
      associatePublicIpAddress: false,
      networkInterfaces: [
        emptyTemplateInterface({ associatePublicIpAddress: false, deleteOnTermination: true }),
      ],
    });
    const fetchMock = mockApi(templateLaunchRoutes(data));
    renderApp(ec2Paths.launchInstance({ launchTemplateId: TEMPLATE_ID }));
    await waitForTemplateVersion();
    await user.click(screen.getByRole('radio', { name: 'Create security group' }));

    // Act
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch) as Array<{
      settings: Record<string, unknown>;
      createSecurityGroup?: object;
    }>;
    expect(body?.settings).toMatchObject({
      associatePublicIpAddress: false,
      primaryInterface: { sourceIndex: 0, deleteOnTermination: true },
    });
    expect(body?.createSecurityGroup).toBeDefined();
  });

  it('should not offer interfaces for a template that sets groups on the instance', async () => {
    // Arrange
    const user = userEvent.setup();
    const data = emptyTemplateData({
      imageId: 'ami-0000000000000004c',
      instanceType: 't3.micro',
      securityGroupIds: [DEFAULT_GROUP_ID],
    });
    mockApi(templateLaunchRoutes(data));
    renderApp(ec2Paths.launchInstance({ launchTemplateId: TEMPLATE_ID }));
    await waitForTemplateVersion();

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByText('Advanced network configuration'));

    // Assert
    expect(screen.getByRole('button', { name: 'Add network interface' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Auto-assign public IP/ })).toBeDisabled();
    expect(
      screen.getByText(/The launch template sets security groups without a network interface/),
    ).toBeInTheDocument();
  });

  it('should ask for a template when launched from an empty template choice', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(launchFormRoutes());
    // B1's Actions menu links here with an empty ID: "choose a template"
    renderApp(`${ec2Paths.launchInstance()}?launchTemplateId=`);
    await screen.findByText('Source template');

    // Act
    await launch(user);

    // Assert
    expect(await screen.findByText('Select a launch template.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([]);
  });

  it('should not launch from a version of the link that does not exist', async () => {
    // Arrange
    const user = userEvent.setup();
    const data = emptyTemplateData({
      imageId: 'ami-0000000000000004c',
      instanceType: 't3.micro',
      keyName: 'deploy',
    });
    const fetchMock = mockApi(templateLaunchRoutes(data));
    renderApp(ec2Paths.launchInstance({ launchTemplateId: TEMPLATE_ID, version: '99' }));

    // Act
    const message = await screen.findByText(
      'Version 99 of the launch template does not exist. Select another one.',
    );
    await launch(user);

    // Assert
    expect(message).toBeInTheDocument();
    const version = screen.getByRole('button', { name: /^Source template version/ });
    await waitFor(() => expect(version).toHaveFocus());
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([]);
  });

  it('should name a launch template and an instance type of the link that do not exist', async () => {
    // Arrange
    mockApi(
      launchFormRoutes({
        [launchApiUrls.template(TEMPLATE_ID)]: {
          status: 404,
          body: errorBody('InvalidLaunchTemplateId.NotFound', 'Gone.'),
        },
      }),
    );

    // Act
    const { unmount } = renderApp(ec2Paths.launchInstance({ launchTemplateId: TEMPLATE_ID }));

    // Assert
    expect(
      await screen.findByText(
        `The launch template ${TEMPLATE_ID} does not exist in this Region. Select another one.`,
      ),
    ).toBeInTheDocument();
    unmount();

    // Act
    renderApp(ec2Paths.launchInstance({ instanceType: 'x9.large' }));

    // Assert
    expect(
      await screen.findByText(
        'The instance type x9.large does not exist in this Region. Select another one.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Instance type/ })).not.toHaveTextContent(
      't3.micro',
    );
  });

  it('should open Browse more AMIs with the typed search text and without launching', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(launchFormRoutes());
    renderApp(ec2Paths.launchInstance());
    await screen.findByText(AL2023_TITLE);
    // With a key pair chosen, a submitting Browse button would launch at once
    await chooseKeyPair(user, 'deploy');

    // Act
    await user.type(
      screen.getByPlaceholderText(
        'Search our full catalog including 1000s of application and OS images',
      ),
      'windows',
    );
    await user.click(screen.getByRole('button', { name: 'Browse more AMIs' }));

    // Assert
    expect(await screen.findByRole('searchbox', { name: 'Search for an AMI' })).toHaveValue(
      'windows',
    );
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([]);
  });
});
