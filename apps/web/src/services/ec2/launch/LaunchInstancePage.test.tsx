import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { createInstanceDetail, INSTANCE_ID } from '../instances/instances-test-data';
import { encodeBase64 } from './launch-draft';
import {
  AL2023_TITLE,
  DEFAULT_GROUP_ID,
  LAUNCH_RESULT,
  SUBNET_A,
  SUBNET_C,
  TEMPLATE_ID,
  VPC_ID,
  emptyTemplateData,
  launchApiUrls,
  launchFormRoutes,
  launchTemplate,
} from './launch-test-data';

type User = ReturnType<typeof userEvent.setup>;

async function chooseKeyPair(user: User, keyName: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: /^Key pair name/ }));
  await user.click(await screen.findByRole('option', { name: new RegExp(`^${keyName}`) }));
}

async function launch(user: User): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Launch instance' }));
}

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
    expect(await screen.findByText('You have requested more instances.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Launch instance' })).toBeInTheDocument();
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

  it('should copy the instance settings for "Launch more like this"', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({
        [`/api/ec2/instances/${INSTANCE_ID}`]: {
          body: { instance: createInstanceDetail({ imageId: 'ami-0000000000000004c' }) },
        },
        [`/api/ec2/instances/${INSTANCE_ID}/user-data`]: { body: { userData: 'echo hi' } },
        [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT },
      }),
    );
    renderApp(ec2Paths.launchInstance({ fromInstanceId: INSTANCE_ID }));
    await screen.findByText(AL2023_TITLE);

    // Act
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.launch) as Array<{
      settings: Record<string, unknown>;
      createSecurityGroup?: unknown;
      pickSubnet?: unknown;
    }>;
    expect(body?.settings).toMatchObject({
      imageId: 'ami-0000000000000004c',
      keyName: 'my-key',
      subnetId: SUBNET_A,
      securityGroupIds: [DEFAULT_GROUP_ID],
      tagSpecifications: [{ resourceType: 'instance', tags: [{ key: 'Name', value: 'web' }] }],
      userData: encodeBase64('echo hi'),
      monitoring: false,
    });
    expect(body?.createSecurityGroup).toBeUndefined();
    expect(body?.pickSubnet).toBeUndefined();
  });

  it('should refuse to launch with a key pair that no longer exists', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({
        [`/api/ec2/instances/${INSTANCE_ID}`]: {
          body: {
            instance: createInstanceDetail({
              imageId: 'ami-0000000000000004c',
              keyName: 'deleted-key',
            }),
          },
        },
        [`/api/ec2/instances/${INSTANCE_ID}/user-data`]: { body: { userData: '' } },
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

  it('should launch from a template with only the changed fields as overrides', async () => {
    // Arrange
    const user = userEvent.setup();
    const data = emptyTemplateData({
      imageId: 'ami-0000000000000004c',
      instanceType: 't3.micro',
      keyName: 'deploy',
      securityGroupIds: [DEFAULT_GROUP_ID],
    });
    const fetchMock = mockApi(
      launchFormRoutes({
        [launchApiUrls.templates]: {
          body: { launchTemplates: [{ ...launchTemplate(data), versions: undefined }] },
        },
        [launchApiUrls.template(TEMPLATE_ID)]: { body: { launchTemplate: launchTemplate(data) } },
        [`POST ${launchApiUrls.launch}`]: { status: 201, body: LAUNCH_RESULT },
      }),
    );
    renderApp(ec2Paths.launchInstance({ launchTemplateId: TEMPLATE_ID }));
    await screen.findByText(AL2023_TITLE);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Source template version/ })).toHaveTextContent(
        '1 (Default)',
      ),
    );
    await user.click(screen.getByRole('button', { name: /^Instance type/ }));
    await user.click(await screen.findByRole('option', { name: /^t3\.small/ }));

    // Act
    await launch(user);

    // Assert
    await screen.findByText(/Successfully initiated launch/);
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.launch)).toEqual([
      {
        count: 1,
        settings: { instanceType: 't3.small' },
        launchTemplate: { launchTemplateId: TEMPLATE_ID, version: '1' },
        pickSubnet: { vpcId: VPC_ID, instanceType: 't3.small' },
      },
    ]);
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
